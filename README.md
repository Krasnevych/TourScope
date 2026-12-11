# TourScope / FlowTrip — verified regional accommodation analytics

NestJS + PostgreSQL + FastAPI + React. Production data comes exclusively from a traceable official SDMX release. No synthetic fallback, monthly disaggregation, war multipliers, frontend forecast scaling, or mixed arrivals/nights.

**Current data:** annual 2015–2025 legal-entity accommodation indicators for Ukraine/regions, preserving suppression and missing records; national-only monthly Jan–Sep 2026. This release does **not** support reliable current numerical forecasts for the six audited regions: post-2022 comparable histories are too short (Donetsk has no published 2022–2025 counts). Historical analysis remains available. Nowcast/scenario modes explain missing validated inputs instead of inventing estimates.

See [implementation report](IMPLEMENTATION_REPORT.md), [source registry](docs/SOURCE_REGISTRY.md), [architecture](docs/ARCHITECTURE.md), [methodology](docs/METHODOLOGY.md), [data coverage](docs/data-coverage.csv), [model evaluations](docs/model-evaluations.csv), and [regional results](docs/regional-results.json).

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

All analytics routes require authentication. `/analytics/registry`, `/coverage`, `/health`, `/analysis`, `/compare`; `/runs/:id`, `/runs/:id/csv`, `/runs/:id/pdf`; `/reports` GET/POST and `/reports/:id` DELETE. Run/report ownership is enforced. Query: `regionId`, `metric`, `granularity`, `mode`, `horizon`, optional `from`, `to`, `scenario`. Models use the complete available series; visible date filters do not alter forecasts. Exports reference the same persisted run as the dashboard.

Old `/regions`, `/forecasts` and client-authored report snapshots are retired. Archived demonstration code is under `legacy/`, excluded from builds and containers. Git history, original stashes and original checkouts remain preserved.
