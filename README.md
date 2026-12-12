# TourScope / FlowTrip — verified regional accommodation analytics

NestJS + PostgreSQL + FastAPI + React. Production data comes from traceable official Derzhstat releases and publicly rendered State Tax Service quarterly declarations, with older DART republications preserved separately. No synthetic fallback, monthly disaggregation, war multipliers, frontend forecast scaling, or mixed arrivals/nights.

**TourScope V2:** interactive Ukraine map with all 27 ADM1 entities, compact Ukrainian dashboard, authoritative KPI/seasonality/rankings, regional comparisons and reconciled CSV/PDF reports. Current active release has **1920 records**, including 250 direct DPS quarterly observations (25 regions, 2024Q1–2026Q2) separate annual/monthly Derzhstat series, and 68 explicitly scoped historical hotel observations from 2000–2010. Taxable days are not unique tourists. The standard engine retains its strict freshness gates. A separate, explicitly experimental multifactor panel now compares pooled ridge with baselines and displays a completed-quarter estimate and the next full future quarter, with empirical ranges and revised-data limitations.

See [implementation report](IMPLEMENTATION_REPORT.md), [source registry](docs/SOURCE_REGISTRY.md), [architecture](docs/ARCHITECTURE.md), [methodology](docs/METHODOLOGY.md), [data coverage](docs/data-coverage.csv), [model evaluations](docs/model-evaluations.csv), and [regional results](docs/regional-results.json).

V2 documentation: [tasks](TASKS.md), [sources](DATA_SOURCES.md), [coverage](DATA_COVERAGE.md), [forecasting](FORECAST_METHODOLOGY.md), [screenshots](docs/v2/screenshots/), [regional results](docs/v2/regional-results/). The complete original request and 67 independent task prompts are retained under `task/`.

## Local setup

Requires Node 24, Python >=3.12, PostgreSQL 16. Dependencies are locked. No Redis or Prisma service is required. Keep existing databases backed up and use a separate database for validation.

```bash
npm ci --ignore-scripts
python3 -m venv .venv
.venv/bin/pip install -r ml-service/requirements.lock.txt
npm run build
```

Set environment variables in the shell or use a private local configuration. Replace secrets with locally generated random values of at least 32 characters:

```bash
export DATABASE_URL='postgresql://flowtrip:YOUR_PASSWORD@127.0.0.1:5432/flowtrip'
export JWT_ACCESS_SECRET='YOUR_RANDOM_ACCESS_SECRET_AT_LEAST_32_CHARACTERS'
export JWT_REFRESH_SECRET='YOUR_RANDOM_REFRESH_SECRET_AT_LEAST_32_CHARACTERS'
export ML_SERVICE_URL='http://127.0.0.1:8001'
```

Start each command in a separate terminal from the repository root:

```bash
.venv/bin/python -m uvicorn main:app --app-dir ml-service --host 127.0.0.1 --port 8001
npm run dev
```

Frontend: http://localhost:5173. NestJS: http://localhost:3001; Swagger: `/api/docs`. Register a new account; no preconfigured/demo admin credentials are created. Backend applies additive migrations and idempotently imports the verified bundled release at startup. `TYPEORM_SYNCHRONIZE` is not used. Old seed tables and unverified saved reports are never read by analytics.

For Docker, set `POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` in a private root `.env`, then `docker compose -p tourscope-verified up --build`. It uses a **new** `verified_postgres_data` volume. Frontend: http://localhost:5174. Do not point this project at the old demo volume. Never run `down -v` on existing data.

## Source acquisition and import

Bundled official raw files and checksums allow offline reproduction without fabricating values. To acquire a newer release explicitly:

```bash
npm run data:refresh
# Review official notes, raw hashes and coverage changes before using the new release.
# Restart backend to atomically import the reviewed release as a new immutable version.
```

Source request failure exits nonzero and does not replace snapshots. Identical source bytes yield the same dataset version. Original retrieval and publication dates remain visible. `npm run data:prepare` re-normalizes the bundled raw CSV without a network request. `scripts/import_table.py` supports **explicitly mapped** official CSV/XLS/XLSX tables and a required provenance sidecar; it does not guess workbook layouts or accept unrelated sources. See methodology/import section.

## Verification and experiment reproduction

```bash
npm test
npm run lint
npm run typecheck
npm run build
```

`npm test` runs backend, frontend and Python tests. In restricted execution environments Python TestClient needs local socket/thread capabilities. Tests use clearly isolated fixtures; production imports verify raw official bytes.

Against a separate local validation deployment (defaults API 13001; Python 18001):

```bash
FLOWTRIP_API=http://127.0.0.1:13001 .venv/bin/python scripts/verify_runtime.py
DATABASE_URL='postgresql://USER:PASSWORD@127.0.0.1:PORT/flowtrip' node scripts/verify_database.cjs
python3 scripts/summarize_experiment.py
```

Runtime verification creates validation accounts and immutable runs **only in the configured test deployment**; writes the six real-data CSV/PDF reports and JSON results under `docs/evidence/runtime/`. DB tests create/use a separate `flowtrip_analytics_tests` database, leaving the application database untouched. They test repeat imports, revisions, concurrency, constraints and transaction rollback. Published CI configuration is provided but remote CI execution is not claimed.

## API

All analytics routes require authentication. `/analytics/registry`, `/map`, `/coverage`, `/health`, `/analysis`, `/compare`; `/runs/:id`, `/runs/:id/csv`, `/runs/:id/pdf`; `/reports` GET/POST and `/reports/:id` DELETE. Run/report ownership is enforced. Query: `regionId`, `metric`, `granularity`, `mode`, `horizon`, optional `from`, `to`, `scenario`. Models use the complete available series; visible date filters do not alter forecasts. Exports reference the same persisted run as the dashboard.

Old `/regions`, `/forecasts` and client-authored report snapshots are retired. Archived demonstration code is under `legacy/`, excluded from builds and containers. Git history, original stashes and original checkouts remain preserved.

## Reproducing V2

```bash
python3 scripts/prepare_additional_sources.py   # archived DART publications
python3 scripts/prepare_tax_dashboard.py        # reviewed exact public DPS snapshots
npm run build
.venv/bin/python -m unittest discover -s scripts -p 'test_*.py' -v
.venv/bin/python scripts/verify_v2_runtime.py    # isolated API on 13001
python3 scripts/summarize_v2.py
```

A new public DPS acquisition uses `scripts/capture_tax_dashboard_zen.py` and **Zen only**. It writes a new dated folder and does not automatically replace the reviewed `current.json` source selection. Review all quarter labels, 25-region completeness, checksums, schema and revision differences before choosing the new folder and normalizing it. No private Power BI endpoints or restricted exports are called. Updated source content enters PostgreSQL as a new dataset version on backend restart; prior versions stay intact.

Optional UI verification: install `scripts/requirements-ui.txt` into the development venv, provide an official Mozilla GeckoDriver executable via `GECKODRIVER` and installed Zen via `ZEN_BINARY`, then run `.venv/bin/python scripts/verify_zen.py`. This opens Zen with a fresh temporary profile and creates genuine validation accounts in the isolated local deployment. It never launches Chrome, Chromium or a separate Firefox browser. Screenshots/checks are saved under `docs/v2/screenshots`.

The existing native validation deployment uses frontend **http://127.0.0.1:15174**, backend 13002, Python 18002 and isolated PostgreSQL 55483. Register through the application or use an existing account in this database. For another deployment, use your own private environment values and the local setup above; do not reuse validation secrets as production configuration. Set `ML_MODEL_VERSION=3.3.0` and restart NestJS when deploying a changed numerical engine so cache versions match.

Known engineering limits include the bundled map geometry's large frontend chunk (Vite warning), no automatic source scheduler, and no completed external-factor/pooled-boosting/visitor-conversion validation. See task statuses and implementation report rather than interpreting UI mode availability as proof of numerical model support.


### Multifactor graph and experiment

Open `http://127.0.0.1:15174/dashboard?region=lviv&metric=taxable_accommodation_nights&resolution=quarterly&mode=historical&horizon=1`. Select an oblast or another explanatory indicator. Arrivals remain a separate annual metric. The experiment supports one future quarter; its CSV is separate from standard historical CSV/PDF and reconciles with the persisted experimental run.

```bash
# Immutable reviewed factor acquisition/normalization; refresh creates a new raw folder.
.venv/bin/python scripts/prepare_factors.py --manifest data/raw/factors/20261212T012500Z/manifest.json
.venv/bin/python scripts/evaluate_multifactor.py --as-of 2026-12-12
.venv/bin/python -m unittest discover -s scripts -p 'test_*.py' -v
TOURSCOPE_API=http://127.0.0.1:13002 .venv/bin/python scripts/verify_multifactor_runtime.py
TOURSCOPE_API=http://127.0.0.1:13002 TOURSCOPE_UI=http://127.0.0.1:15174 .venv/bin/python scripts/verify_multifactor_zen.py
```

Versioned factor provenance is imported into `regional_factors`; additive migrations 0002/0003 preserve existing records. `multifactor_runs` persists target/factor versions, configuration, inputs and results. See [multifactor methodology](docs/MULTIFACTOR_DESIGN.md). On current short histories, validated comparison selects baselines rather than forcing ridge usage. Unknown publication vintages and assumed release lags mean these are exploratory revised-data experiments, not established prospective accuracy. Commercial sources, visitor-count conversion and military predictions are not included.


### Practical forecasts for every menu metric

Open `http://127.0.0.1:15174/dashboard?region=lviv&metric=arrivals&resolution=annual&mode=projection&horizon=2`, or choose **Орієнтовний прогноз** above the chart. Arrivals, overnight stays, taxable days, establishments, bed places and rooms each retain their own target units. This explicit mode can produce a simple point projection without claiming an 80% interval when calibration evidence is too short. The stricter forecast mode remains separate. Stock indicators show the final forecast level, not a sum across years.

An optional annual cross-metric candidate combines five accommodation metrics and available lagged economic/weather factors. It is disclosed in the methodology panel as unvalidated and does not silently replace the baseline chosen through common-window checks. No annual totals are spread into fictional months. Annual Donetsk projections remain unavailable because recent verified observations are missing; recent taxable days remain separately usable.

Historical expansion: 44 Dnipropetrovsk hotel values for 2000–2010 and 24 Lviv hotel values for 2000, 2005, 2007–2010. Narrow historical hotel coverage remains distinct from modern collective accommodation; chart gaps and comparison restrictions are preserved.

```bash
.venv/bin/python scripts/prepare_historical_archive.py
TOURSCOPE_API=http://127.0.0.1:13002 .venv/bin/python scripts/verify_all_metrics.py
.venv/bin/python scripts/verify_all_metrics_zen.py
```

See [all-metric delivery evidence](docs/all-metrics/REPORT.md). Historical discovery refreshes create new timestamped folders; they never overwrite the reviewed raw release automatically.


### Chart and rough-forecast refinement (3.3.0)

The default **Прогноз** action uses explicit approximate projection. The previous large blocking banner is replaced by compact reliability/model metadata. Short annual series can select a recent trend on common one-step validation windows when longer-lead checks are too sparse; direct-lead uncertainty is still evaluated separately. One current observation supports a low-reliability level projection without an invented interval. Missing/prewar-only current regional targets remain undiscovered values, not zero or fabricated forecasts.

Added 16 official Lviv observations for 2011–2014 (including overnight stays); these include FOP and remain separate from modern legal-only coverage. The active dataset has 1920 records. See [refinement evidence](docs/forecast-refinement/REPORT.md). Reproduce the import with `.venv/bin/python scripts/prepare_collective_archive.py`.
