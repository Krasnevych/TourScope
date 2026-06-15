"""
FlowTrip Prophet-XGBoost Forecasting Microservice
==================================================

Port  : 8001  (configurable via PORT env var)
Server: Uvicorn + FastAPI

Endpoints
---------
POST /forecast          — main forecast endpoint (called by NestJS)
POST /train             — administrative retrain (called by NestJS)
GET  /health            — health probe (called by NestJS)
POST /ml/train          — alias for /train  (per project spec)
GET  /ml/health         — alias for /health (per project spec)

Startup behaviour
-----------------
All supported regions are trained in background threads immediately on startup.
Forecast requests that arrive before training is complete will trigger a
synchronous (blocking) lazy-train for the requested region.
"""

import asyncio
import logging
import os
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from app.config import REGION_PROFILES
from app.data import build_training_dataframe
from app.store import ModelStore

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s %(levelname)s %(name)s: %(message)s',
    datefmt='%Y-%m-%dT%H:%M:%S',
)
log = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Shared state
# ---------------------------------------------------------------------------

store = ModelStore()

# One thread per supported region for parallel warm-up; bounded to 4 to avoid
# exhausting RAM on machines with many cores.
_executor = ThreadPoolExecutor(max_workers=min(4, len(REGION_PROFILES)))

# Mutex that serialises concurrent /train requests so models aren't cleared
# while another caller is mid-retrain.
_train_lock = asyncio.Lock()


# ---------------------------------------------------------------------------
# Background helpers
# ---------------------------------------------------------------------------

def _train_region(region_name: str) -> tuple[str, str]:
    """Fit one region model; return (region_name, 'ok' | error message)."""
    try:
        df = build_training_dataframe(REGION_PROFILES[region_name])
        store.train(region_name, df)
        return region_name, 'ok'
    except Exception as exc:
        log.error('Training failed for "%s": %s', region_name, exc, exc_info=True)
        return region_name, f'error: {exc}'


def _train_all_regions() -> dict[str, str]:
    """
    Train all supported regions sequentially inside a thread-pool worker.
    Called via run_in_executor so the async loop is not blocked.
    """
    results: dict[str, str] = {}
    for region_name in REGION_PROFILES:
        _, status = _train_region(region_name)
        results[region_name] = status
    return results


# ---------------------------------------------------------------------------
# Application lifespan
# ---------------------------------------------------------------------------

@asynccontextmanager
async def lifespan(application: FastAPI):
    log.info('FlowTrip ML service starting up — launching background training for %d regions',
             len(REGION_PROFILES))
    loop = asyncio.get_running_loop()
    # Fire-and-forget: training runs in the thread pool; the server is ready
    # to accept requests immediately, handling lazy-train on demand if needed.
    loop.run_in_executor(_executor, _train_all_regions)
    yield
    log.info('FlowTrip ML service shutting down')
    _executor.shutdown(wait=False)


# ---------------------------------------------------------------------------
# FastAPI application
# ---------------------------------------------------------------------------

app = FastAPI(
    title='FlowTrip Prophet-XGBoost Forecasting Service',
    version='1.0.0',
    lifespan=lifespan,
)


# ---------------------------------------------------------------------------
# Request / response schemas
# ---------------------------------------------------------------------------

class ForecastRequest(BaseModel):
    region: str = Field(..., description='Ukrainian region name, e.g. "Львівська"')
    horizon_months: int = Field(
        default=6, ge=1, le=60,
        description='Number of months to forecast (1–60)',
    )


class TrainResponse(BaseModel):
    status: str
    regions: dict[str, str]
    duration_s: float


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@app.get('/health')
@app.get('/ml/health')
async def health() -> dict[str, Any]:
    """
    Lightweight health probe.  Always returns 200 while the process is alive.
    Reports which regions currently have a trained model available.
    """
    return {
        'status': 'ok',
        'trained_regions': store.all_trained_regions(),
        'supported_regions': list(REGION_PROFILES.keys()),
    }


@app.post('/forecast')
async def forecast(request: ForecastRequest) -> dict[str, Any]:
    """
    Return a `horizon_months`-step-ahead ensemble forecast for `region`.

    Response shape (compatible with the NestJS `MlForecastResponse` interface):

        {
          "region": "Львівська",
          "history": [{"ds": "2015-01-01", "y": 12345}, ...],
          "forecast": [
            {"ds": "2025-01-01", "yhat": 15000,
             "yhat_lower": 12000, "yhat_upper": 18000,
             "ci95_lo": 10000, "ci95_hi": 20000},
            ...
          ],
          "insights": [],
          "metrics": {"cv_mae": ..., "cv_rmse": ..., "cv_n": ...}
        }

    `yhat_lower` / `yhat_upper` are the 80 % empirical CI bounds; the NestJS
    client uses these to compute ci80* and derives ci95* independently via a
    1.531 multiplier.  The Python service also returns `ci95_lo` / `ci95_hi`
    directly from the empirical 2.5th / 97.5th percentile distribution.
    """
    region = request.region.strip()

    if region not in REGION_PROFILES:
        raise HTTPException(
            status_code=404,
            detail=f"Region '{region}' is not supported by the ML service. "
                   f"Supported: {sorted(REGION_PROFILES.keys())}",
        )

    # Lazy-train if the warm-up thread hasn't finished for this region yet.
    if not store.is_trained(region):
        log.info('Lazy-training "%s" on forecast request', region)
        loop = asyncio.get_running_loop()
        _, status = await loop.run_in_executor(_executor, _train_region, region)
        if status != 'ok':
            raise HTTPException(
                status_code=503,
                detail=f"Failed to train model for '{region}': {status}",
            )

    model = store.get(region)
    if model is None or model.trained is None:
        raise HTTPException(
            status_code=503,
            detail=f"Model for '{region}' is unexpectedly unavailable.",
        )

    profile = REGION_PROFILES[region]
    df = build_training_dataframe(profile)

    try:
        forecast_df = model.predict(df, request.horizon_months)
    except Exception as exc:
        log.error('Forecast failed for "%s": %s', region, exc, exc_info=True)
        raise HTTPException(status_code=500, detail=f'Forecast computation failed: {exc}')

    # Historical series (non-null rows only)
    history = [
        {'ds': row['ds'].strftime('%Y-%m-%d'), 'y': int(row['y'])}
        for _, row in df.iterrows()
        if row['y'] is not None and str(row['y']) != 'nan'
    ]

    return {
        'region': region,
        'history': history,
        'forecast': forecast_df.to_dict(orient='records'),
        'insights': [],
        'metrics': model.trained.metrics,
    }


@app.post('/train')
@app.post('/ml/train')
async def train() -> TrainResponse:
    """
    Administrative endpoint: drop all cached models and retrain every supported
    region from scratch.  Returns when all regions have been trained.

    This call is blocking (on the event loop it awaits a thread-pool future).
    For very large region sets the NestJS `ML_SERVICE_TIMEOUT_MS` should be
    set high enough (recommend ≥ 10 min for a full retrain).
    """
    async with _train_lock:
        store.clear()
        t0 = time.monotonic()
        loop = asyncio.get_running_loop()
        results = await loop.run_in_executor(_executor, _train_all_regions)
        duration = time.monotonic() - t0

    log.info('Retrain complete in %.1f s | %s', duration, results)
    return TrainResponse(status='ok', regions=results, duration_s=round(duration, 1))


# ---------------------------------------------------------------------------
# Entry point (for local development)
# ---------------------------------------------------------------------------

if __name__ == '__main__':
    import uvicorn

    port = int(os.environ.get('PORT', '8001'))
    uvicorn.run('main:app', host='0.0.0.0', port=port, workers=1, log_level='info')
