"""
ProphetXGBoostEnsemble
======================
Final forecast = Prophet(trend + seasonality + holidays) + XGBoost(residuals).

Cross-validation strategy
--------------------------
Three rolling-origin folds (each fold trains on progressively more history):
  Fold 1 – train 2015-01 … 2018-12, test 2019-01 … 2020-12  (24 test months)
  Fold 2 – train 2015-01 … 2020-12, test 2021-01 … 2021-12  (12 test months)
  Fold 3 – train 2015-01 … 2021-12, test 2025-01 … 2025-12  (12 test months)

  The 2022-2024 martial-law gap is NaN; Prophet skips those rows; XGBoost skips
  them too (no valid residual target).  CV test folds also skip gap months.

Confidence intervals
--------------------
  80 % CI : [yhat + p10(cv_residuals), yhat + p90(cv_residuals)]
  95 % CI : [yhat + p2.5(cv_residuals), yhat + p97.5(cv_residuals)]
  All lower bounds are clamped to ≥ 0; upper bounds floored at the point forecast.
"""

import logging
import math
from dataclasses import dataclass, field
from typing import Optional

import numpy as np
import pandas as pd
from prophet import Prophet
from sklearn.preprocessing import StandardScaler
from xgboost import XGBRegressor

from app.config import REGION_PROFILES
from app.data import build_future_row, get_seasonal

log = logging.getLogger(__name__)

# Prophet/cmdstanpy are very chatty; keep the service logs clean.
logging.getLogger('cmdstanpy').setLevel(logging.WARNING)
logging.getLogger('prophet').setLevel(logging.WARNING)

# 14 exogenous features — order must be stable (scaler is fitted on this order).
FEATURE_NAMES: list[str] = [
    'lag1', 'lag3', 'lag6', 'lag12',
    'rolling3_avg', 'rolling6_avg',
    'uah_usd', 'cpi_index', 'trends_index',
    'avg_temp_c', 'precip_mm',
    'month_sin', 'month_cos',
    'is_holiday_month',
]

# CV fold definitions: (train_end, test_start, test_end)
_CV_FOLDS = [
    (pd.Timestamp(2018, 12, 1), pd.Timestamp(2019, 1, 1), pd.Timestamp(2020, 12, 1)),
    (pd.Timestamp(2020, 12, 1), pd.Timestamp(2021, 1, 1), pd.Timestamp(2021, 12, 1)),
    (pd.Timestamp(2021, 12, 1), pd.Timestamp(2025, 1, 1), pd.Timestamp(2025, 12, 1)),
]


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _make_ukrainian_holiday_months() -> pd.DataFrame:
    """
    Custom holidays dataframe for Prophet.

    For monthly data (freq='MS') each observation's ds is the 1st of the month.
    We create one holiday entry per 'public-holiday month' per year, also on the
    1st, so Prophet can assign a per-month holiday effect.
    """
    holiday_months = [1, 3, 4, 5, 6, 8, 12]
    rows = []
    for year in range(2012, 2030):
        for month in holiday_months:
            rows.append({
                'holiday': f'ua_holiday_m{month:02d}',
                'ds': pd.Timestamp(year, month, 1),
                'lower_window': 0,
                'upper_window': 0,
            })
    return pd.DataFrame(rows)


def _interpolate_gap(df: pd.DataFrame) -> pd.Series:
    """
    Linear interpolation over the 2022-2024 martial-law gap (NaN rows).
    Returns the filled series as float64.
    """
    return df['y'].interpolate(method='linear', limit_direction='both').astype(float)


def _add_lag_features(df: pd.DataFrame) -> pd.DataFrame:
    """
    Append lag and rolling-average columns derived from the 'y_filled' column.
    Requires the DataFrame to already contain 'y_filled'.
    """
    df = df.copy()
    yf = df['y_filled']
    df['lag1'] = yf.shift(1)
    df['lag3'] = yf.shift(3)
    df['lag6'] = yf.shift(6)
    df['lag12'] = yf.shift(12)
    df['rolling3_avg'] = yf.shift(1).rolling(3, min_periods=1).mean()
    df['rolling6_avg'] = yf.shift(1).rolling(6, min_periods=1).mean()
    return df


def _lag_vector_from_buffer(y_filled_buf: np.ndarray) -> Optional[np.ndarray]:
    """
    Build the 6 lag / rolling-average scalars from a running buffer of filled
    arrivals values.  Returns None if the buffer is too short (< 12 rows).
    """
    n = len(y_filled_buf)
    if n < 12:
        return None
    lag1 = y_filled_buf[-1]
    lag3 = y_filled_buf[-3] if n >= 3 else y_filled_buf[0]
    lag6 = y_filled_buf[-6] if n >= 6 else y_filled_buf[0]
    lag12 = y_filled_buf[-12]
    rolling3 = float(np.mean(y_filled_buf[-3:])) if n >= 3 else float(np.mean(y_filled_buf))
    rolling6 = float(np.mean(y_filled_buf[-6:])) if n >= 6 else float(np.mean(y_filled_buf))
    return np.array([lag1, lag3, lag6, lag12, rolling3, rolling6], dtype=float)


def _exo_vector(row: pd.Series) -> np.ndarray:
    """Extract the 8 exogenous scalars from a row/Series."""
    return np.array([
        float(row['uah_usd']),
        float(row['cpi_index']),
        float(row['trends_index']),
        float(row['avg_temp_c']),
        float(row['precip_mm']),
        float(row['month_sin']),
        float(row['month_cos']),
        float(row['is_holiday_month']),
    ], dtype=float)


def _feature_vector(y_filled_buf: np.ndarray, row: pd.Series) -> Optional[np.ndarray]:
    """
    Assemble the full 14-dimensional feature vector.
    Returns None if not enough history is available for the lag features.
    """
    lag_part = _lag_vector_from_buffer(y_filled_buf)
    if lag_part is None:
        return None
    exo_part = _exo_vector(row)
    feat = np.concatenate([lag_part, exo_part])
    if np.any(~np.isfinite(feat)):
        return None
    return feat


# ---------------------------------------------------------------------------
# Trained-model container
# ---------------------------------------------------------------------------

@dataclass
class _TrainedModel:
    prophet: Prophet
    xgb: XGBRegressor
    scaler: StandardScaler
    cv_residuals: np.ndarray
    p2_5: float
    p10: float
    p90: float
    p97_5: float
    metrics: dict = field(default_factory=dict)


# ---------------------------------------------------------------------------
# Main ensemble class
# ---------------------------------------------------------------------------

class ProphetXGBoostEnsemble:

    def __init__(self, region_name: str) -> None:
        self.region_name = region_name
        self.trained: Optional[_TrainedModel] = None

    # ------------------------------------------------------------------
    # Public interface
    # ------------------------------------------------------------------

    def fit(self, df: pd.DataFrame) -> None:
        """
        Full training pipeline:
          1. Rolling-origin cross-validation to collect empirical residuals.
          2. Final Prophet + XGBoost fit on the complete dataset.
          3. Cache CI percentiles derived from CV residuals.
        """
        log.info('[%s] Starting training pipeline', self.region_name)

        # --- Cross-validation (collects out-of-sample residuals) ---
        cv_residuals = self._rolling_cv(df)
        log.info('[%s] CV complete: %d residual samples', self.region_name, len(cv_residuals))

        # --- Final model ---
        prophet_m, xgb_m, scaler = self._fit_ensemble(df)

        # --- Percentiles ---
        if len(cv_residuals) >= 8:
            p2_5, p10, p90, p97_5 = np.percentile(cv_residuals, [2.5, 10.0, 90.0, 97.5])
        else:
            # Fallback: derive percentiles from in-sample residuals scaled by normal z-ratios
            log.warning('[%s] Insufficient CV residuals; using in-sample std fallback', self.region_name)
            is_res = self._in_sample_residuals(prophet_m, xgb_m, scaler, df)
            std = float(np.std(is_res)) if len(is_res) > 0 else 1000.0
            p2_5, p10, p90, p97_5 = -1.96 * std, -1.28 * std, 1.28 * std, 1.96 * std

        metrics: dict = {}
        if len(cv_residuals) > 0:
            metrics['cv_mae'] = float(np.mean(np.abs(cv_residuals)))
            metrics['cv_rmse'] = float(np.sqrt(np.mean(cv_residuals ** 2)))
            metrics['cv_n'] = len(cv_residuals)

        self.trained = _TrainedModel(
            prophet=prophet_m,
            xgb=xgb_m,
            scaler=scaler,
            cv_residuals=cv_residuals,
            p2_5=float(p2_5),
            p10=float(p10),
            p90=float(p90),
            p97_5=float(p97_5),
            metrics=metrics,
        )
        log.info(
            '[%s] Training done | CI80=[%.0f, %.0f] CI95=[%.0f, %.0f]',
            self.region_name, p10, p90, p2_5, p97_5,
        )

    def predict(self, df: pd.DataFrame, horizon: int) -> pd.DataFrame:
        """
        Generate `horizon` monthly point forecasts + 80 % and 95 % empirical CIs.

        Parameters
        ----------
        df      : training DataFrame as returned by `build_training_dataframe`.
        horizon : number of months to forecast (1–60).

        Returns
        -------
        DataFrame with columns:
            ds, yhat, yhat_lower (80 % lo), yhat_upper (80 % hi),
            ci95_lo, ci95_hi
        All values are clamped to ≥ 0 for lower bounds.
        """
        if self.trained is None:
            raise RuntimeError('Model not trained; call fit() first.')
        tm = self.trained

        last_date: pd.Timestamp = df['ds'].max()
        future_dates = pd.date_range(
            start=last_date + pd.DateOffset(months=1),
            periods=horizon,
            freq='MS',
        )

        # Prophet forecast across the full time range (history + future)
        all_dates = pd.concat(
            [df[['ds']], pd.DataFrame({'ds': future_dates})], ignore_index=True
        )
        prophet_all = tm.prophet.predict(all_dates)
        prophet_future = (
            prophet_all[prophet_all['ds'].isin(future_dates)][['ds', 'yhat']]
            .set_index('ds')['yhat']
        )

        # Initialise the running y_filled buffer from history
        df_buf = df.copy()
        df_buf['y_filled'] = _interpolate_gap(df_buf)
        y_buf: list[float] = list(df_buf['y_filled'].values.astype(float))

        # Pre-compute the region profile and seasonal pattern once.
        profile = REGION_PROFILES.get(self.region_name)
        regional_seasonal = get_seasonal(profile) if profile is not None else None
        last_df_row = df_buf.iloc[-1]

        results: list[dict] = []
        for future_dt in future_dates:
            p_yhat = float(prophet_future[future_dt])

            year, month = future_dt.year, future_dt.month

            # Exogenous features for this future month (deterministic formulas).
            if profile is not None and regional_seasonal is not None:
                exo_row = pd.Series(build_future_row(profile, year, month, regional_seasonal))
            else:
                exo_row = last_df_row[['uah_usd', 'cpi_index', 'trends_index',
                                       'avg_temp_c', 'precip_mm', 'is_holiday_month',
                                       'month_sin', 'month_cos']]

            feat = _feature_vector(np.array(y_buf, dtype=float), exo_row)
            if feat is not None:
                X_scaled = tm.scaler.transform(feat.reshape(1, -1))
                xgb_correction = float(tm.xgb.predict(X_scaled)[0])
            else:
                xgb_correction = 0.0

            point = max(0.0, p_yhat + xgb_correction)

            ci80_lo = max(0.0, point + tm.p10)
            ci80_hi = max(point, point + tm.p90)
            ci95_lo = max(0.0, point + tm.p2_5)
            ci95_hi = max(point, point + tm.p97_5)

            results.append({
                'ds': future_dt.strftime('%Y-%m-%d'),
                'yhat': round(point),
                'yhat_lower': round(ci80_lo),
                'yhat_upper': round(ci80_hi),
                'ci95_lo': round(ci95_lo),
                'ci95_hi': round(ci95_hi),
            })

            # Append the predicted value to the running buffer so subsequent
            # lags can reference it (recursive multi-step forecasting).
            y_buf.append(point)

        return pd.DataFrame(results)

    # ------------------------------------------------------------------
    # Internal: fit helpers
    # ------------------------------------------------------------------

    def _make_prophet(self) -> Prophet:
        return Prophet(
            yearly_seasonality=True,
            weekly_seasonality=False,
            daily_seasonality=False,
            holidays=_make_ukrainian_holiday_months(),
            seasonality_mode='multiplicative',
            interval_width=0.80,
            changepoint_prior_scale=0.10,
            seasonality_prior_scale=10.0,
            holidays_prior_scale=10.0,
        )

    def _fit_ensemble(
        self, df: pd.DataFrame
    ) -> tuple[Prophet, XGBRegressor, StandardScaler]:
        """Fit Prophet then XGBoost on Prophet's residuals."""

        # 1. Prophet
        prophet_df = df[['ds', 'y']].copy()
        # Prophet silently skips NaN rows during training.
        m = self._make_prophet()
        with _suppress_prophet_output():
            m.fit(prophet_df)

        # 2. In-sample Prophet predictions for residual computation
        in_pred = m.predict(df[['ds']])

        # 3. Prepare XGBoost training matrix
        df_aug = df.copy()
        df_aug['y_filled'] = _interpolate_gap(df_aug)
        df_aug = _add_lag_features(df_aug)
        df_aug['prophet_yhat'] = in_pred['yhat'].values
        df_aug['residual'] = df_aug['y'] - df_aug['prophet_yhat']

        # Keep only rows with valid y AND all 14 features present
        feat_ok = df_aug[FEATURE_NAMES].notna().all(axis=1)
        y_ok = df_aug['y'].notna()
        mask = feat_ok & y_ok
        train_sub = df_aug[mask]

        if len(train_sub) < 5:
            raise ValueError(
                f'[{self.region_name}] Only {len(train_sub)} usable training rows after filtering.'
            )

        X = train_sub[FEATURE_NAMES].values.astype(float)
        y_res = train_sub['residual'].values.astype(float)

        scaler = StandardScaler()
        X_scaled = scaler.fit_transform(X)

        xgb = XGBRegressor(
            n_estimators=300,
            max_depth=4,
            learning_rate=0.05,
            subsample=0.80,
            colsample_bytree=0.80,
            reg_alpha=0.10,
            reg_lambda=1.0,
            random_state=42,
            n_jobs=-1,
            verbosity=0,
        )
        xgb.fit(X_scaled, y_res)

        log.debug(
            '[%s] XGBoost fitted on %d rows, %d features',
            self.region_name, len(train_sub), len(FEATURE_NAMES),
        )
        return m, xgb, scaler

    def _in_sample_residuals(
        self,
        prophet: Prophet,
        xgb: XGBRegressor,
        scaler: StandardScaler,
        df: pd.DataFrame,
    ) -> np.ndarray:
        df_aug = df.copy()
        df_aug['y_filled'] = _interpolate_gap(df_aug)
        df_aug = _add_lag_features(df_aug)
        in_pred = prophet.predict(df_aug[['ds']])
        df_aug['prophet_yhat'] = in_pred['yhat'].values

        mask = df_aug[FEATURE_NAMES].notna().all(axis=1) & df_aug['y'].notna()
        sub = df_aug[mask]
        if len(sub) == 0:
            return np.array([], dtype=float)

        X_scaled = scaler.transform(sub[FEATURE_NAMES].values.astype(float))
        xgb_correction = xgb.predict(X_scaled)
        final_pred = sub['prophet_yhat'].values + xgb_correction
        return (sub['y'].values - final_pred).astype(float)

    # ------------------------------------------------------------------
    # Internal: rolling-origin cross-validation
    # ------------------------------------------------------------------

    def _rolling_cv(self, df: pd.DataFrame) -> np.ndarray:
        """
        Three rolling-origin folds.  Returns array of out-of-sample residuals.
        """
        all_residuals: list[float] = []

        for train_end, test_start, test_end in _CV_FOLDS:
            train_df = df[df['ds'] <= train_end].copy()
            test_df = df[
                (df['ds'] >= test_start) & (df['ds'] <= test_end) & df['y'].notna()
            ].copy()

            n_train_valid = int(train_df['y'].notna().sum())
            if n_train_valid < 24 or len(test_df) < 3:
                log.debug(
                    '[%s] Skipping CV fold %s…%s (train valid=%d, test=%d)',
                    self.region_name, test_start.date(), test_end.date(),
                    n_train_valid, len(test_df),
                )
                continue

            try:
                prophet_cv, xgb_cv, scaler_cv = self._fit_ensemble(train_df)
                fold_res = self._evaluate_fold(
                    prophet_cv, xgb_cv, scaler_cv, train_df, test_df
                )
                all_residuals.extend(fold_res)
                log.debug(
                    '[%s] CV fold %s…%s: %d residuals',
                    self.region_name, test_start.date(), test_end.date(), len(fold_res),
                )
            except Exception as exc:
                log.warning('[%s] CV fold %s failed: %s', self.region_name, test_start.date(), exc)

        return np.array(all_residuals, dtype=float)

    def _evaluate_fold(
        self,
        prophet: Prophet,
        xgb: XGBRegressor,
        scaler: StandardScaler,
        train_df: pd.DataFrame,
        test_df: pd.DataFrame,
    ) -> list[float]:
        """
        Evaluate one CV fold.

        Uses oracle lag values (actual test arrivals) when computing features
        for subsequent forecast steps.  This is a standard rolling-origin CV
        protocol; it yields slightly optimistic (narrow) intervals but is
        appropriate for empirical CI calibration.
        """
        residuals: list[float] = []

        # Running buffer of filled arrivals (train → grows as we process test rows)
        buf_df = train_df.copy()
        buf_df['y_filled'] = _interpolate_gap(buf_df)
        y_buf = list(buf_df['y_filled'].values.astype(float))

        for _, test_row in test_df.iterrows():
            # Prophet prediction for this single future date
            future_single = pd.DataFrame({'ds': [test_row['ds']]})
            p_pred = prophet.predict(future_single)
            p_yhat = float(p_pred['yhat'].values[0])

            # XGBoost feature vector
            feat = _feature_vector(np.array(y_buf, dtype=float), test_row)
            if feat is None:
                # Extend buffer with actual value and skip
                y_buf.append(float(test_row['y']))
                continue

            X_scaled = scaler.transform(feat.reshape(1, -1))
            xgb_correction = float(xgb.predict(X_scaled)[0])

            point = max(0.0, p_yhat + xgb_correction)
            residuals.append(float(test_row['y']) - point)

            # Extend buffer with the TRUE value (oracle) for subsequent lags
            y_buf.append(float(test_row['y']))

        return residuals


# ---------------------------------------------------------------------------
# Utility: suppress Prophet's verbose Stan output
# ---------------------------------------------------------------------------

import contextlib
import os
import sys


@contextlib.contextmanager
def _suppress_prophet_output():
    """Redirect stdout/stderr to /dev/null while fitting Prophet."""
    devnull = open(os.devnull, 'w')
    old_stdout, old_stderr = sys.stdout, sys.stderr
    try:
        sys.stdout = devnull
        sys.stderr = devnull
        yield
    finally:
        sys.stdout = old_stdout
        sys.stderr = old_stderr
        devnull.close()
