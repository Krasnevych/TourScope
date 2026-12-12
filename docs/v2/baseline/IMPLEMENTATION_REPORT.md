# TourScope / FlowTrip — Implementation report

Date: 2026-12-11. Branch: `modernization/data-integrity`. Worktree: `/home/user/Projects/flowtrip-modernization`. Canonical Git repository: `/home/user/Projects/Sofia'sDiploma/FlowTrip`. Base: `aa352cb`.

## 1. Executive summary

Implemented a verified-data analytics path across ingestion, PostgreSQL, NestJS, the existing Python service, React, comparisons and CSV/PDF reports. Removed the original synthetic generator, gap interpolation, arbitrary wartime coefficients and browser forecast scaling from the active application. They remain audit-only archives in `legacy/` and the unchanged original Git history.

Acquired current official State Statistics Service data directly from the documented SDMX API: annual 2015–2025 and national monthly Jan–Sep 2026. Imported 1,585 provenance-bearing legal-entity records with explicit missing/confidential statuses. The six requested regions now show real annual observations and **no fabricated numerical forecasts**. Recent comparable annual histories are too short to meet model/interval eligibility; Donetsk's 2022–2025 values are confidential or unavailable. Forecast/nowcast/scenario insufficiency is an expected scientific result, not a bypassed test.

**The original data-integrity defects have been addressed and the verified-data application runs. This is not a claim that all requested advanced capabilities are available:** no validated external-factor panel, numerical nowcasts, numerical conditional scenarios, pooled/boosted ML or prospective accuracy result has been established from the acquired data. Their prerequisites and explicit limitations remain documented.

## 2. Original problems and verified root causes

The existing audit and artifacts were read before changes. Original diagnostic code was rerun against the unchanged demo source: 576/576 non-missing historical values and 210/210 forecast values matched. Original reports were therefore demonstrations of generator formulas, not regional measurements. Historical nights were mixed with predicted arrivals, scaled by 2.415–2.654 in React. Shared seasonal templates and arbitrary wartime recovery settings explained high forecast correlations. A blanket 2021–2022 mask and interpolation hid structural changes. The UI displayed inaccurate attribution and old training data behind a fresh generation timestamp.

Evidence: `docs/evidence/original-reproduction.json`, original audit `/home/user/Downloads/TourScope-audit-2026-12-11/REPORT.md`, original CSV hashes in `docs/evidence/original-input-sha256.txt`. Base commit `7365869` introduced frontend scaling; `161cb20` added Trends ingestion; `aa352cb` added the disconnected synthetic Python service. Alternative official annual ingestion was inspected in `backup/stash-0^3` without applying/pop/dropping the stash.

## 3. Implemented architectural changes

See `docs/ARCHITECTURE.md` for diagram and ADRs. NestJS imports only auth/users and the new analytics module; no legacy synthetic or alternative forecast endpoints remain active. Python receives the exact verified observation series from NestJS, rather than generating data or mapping cities to the same regional profile. React displays backend values and backend summaries; no scaling/anchoring/metric conversion occurs. Historical range selection changes only visible history, not model inputs or forecast levels.

PostgreSQL stores immutable releases, observations, forecast runs, forecast points, evaluations and owner-scoped saved reports. Forecast service timeouts/errors are explicit; history works independently. Bounded numerical-result caching includes dataset version, region, metric, resolution, mode, horizon and current as-of date. Source refresh is explicit and failures are reported; there is no synthetic fallback. Old databases/checkouts/stashes are preserved. Existing authentication, settings, themes and report-saving workflows remain, using authoritative new reports. Default/demo account creation and embedded JWT fallback secrets were removed.

## 4. Integrated sources and verified coverage

The [official catalogue](https://stat.gov.ua/uk/datasets/kolektyvni-zasoby-rozmishchennya) and [SDMX API instructions](https://stat.gov.ua/uk/development-api/) were checked online. Exact successful requests, HTTP statuses, retrieval times and SHA256 hashes are in `data/raw/*.metadata.json`.

Selected source: `SSSU:DF_COLLECTIVE_ACCOM_FACILITIES(8.0.0)`, `_LEGAL` indicators, total `_T/_T` breakdown, numeric unit 1750. Metrics: overnight stays, guest arrival events, establishments, bed places and rooms. All are distinct count series; none is labelled unique tourists. No tourism-tax-to-tourist conversion.

- Annual: 2015–2025, 28 geographic entries (Ukraine total plus 27 administrative regions), 5 metrics, 1,540 rows including unavailable/confidential cells.
- Monthly: 2026 Jan–Sep, national total only, 5 metrics, 45 rows.
- Quarterly: no observations retrieved; no annual-to-quarterly/monthly manufacturing.
- Dataset update date: 2026-11-25. Retrieval: 2026-12-11. These are different from observation periods.

Evidence: `data/verified-dataset.json`, `docs/data-coverage.csv`, `docs/SOURCE_REGISTRY.md`. The raw structure response is preserved as `data/raw/flow.xml.gz`; its metadata checksum refers to the decompressed original bytes. An older official quality DOCX is retained and its former publication-suspension statement is distinguished from the newer available release. Dataset-specific redistribution licensing has not been independently confirmed; attribution is retained.

DART survey/tax publications, State Tax Service regional material, NBU documentation, archives and potential commercial/search/transport/environmental factors were investigated. They were not misrepresented as continuous regional tourist-count datasets. Availability, units, limitations and integration decisions are in the source registry.

## 5. Data quality findings

2021 and 2022 are no longer automatically missing. Source values remain intact. Suppression flag `c` becomes `SUPPRESSED`/null; unavailable cells remain `MISSING`/null; explicit zero remains observed zero. Unknown flags/regions/units, duplicate identities, invalid counts and mismatches against raw files fail validation. Territorial coverage and the 2018 methodology change are recorded. From 2022 the source excludes occupied territories and some combat-affected areas; absence of measurement does not mean no accommodation activity.

Legal-entity regional totals are not mixed with national sole-proprietor/overall totals. Overnight stays include purposes other than recreation and do not measure unique tourists. Raw-source publication vintages are unavailable, so retrospective experiments are explicitly revised-data hindcasts. Mapped official CSV/XLS/XLSX adapter and provenance sidecars are provided; unstructured publication layouts and unrelated sources require a reviewed mapping/adapter, not automatic guessing.

## 6. Forecasting methodology

Implemented interchangeable last-value/naive, historical mean, drift, damped trend, seasonal naive, ETS/Holt-Winters, SARIMA and regularized lag regression candidates, with explicit minimum samples. No LSTM/Transformer/boosting added merely to claim AI. Every rolling-origin fit reconstructs its comparable contiguous training tail independently. No interpolation, global preprocessing, future realized factors or random splits.

Production eligibility requires sufficient latest-regime history, at least six common chronological validation origins for model comparison, horizon-specific recent calibration residuals, supported dates/horizon and valid nonnegative outputs. Models must beat the last-value baseline on identical windows or the baseline is retained. Current data do not satisfy the full conditions for the six regions. Requirements are conservative engineering rules, not a proof of universal forecast reliability.

Nominal 80% prediction intervals use a finite-sample absolute residual quantile from earlier comparable-regime hindcasts. Sequential evaluation does not calibrate on its own future error. Coverage under structural change is not guaranteed. No numeric interval is issued without sufficient calibration. See `docs/METHODOLOGY.md` and `ml-service/engine.py`.

## 7. Evaluation and baseline comparisons

`docs/model-evaluations.csv` and each saved regional API JSON contain exact test periods, MAE, RMSE, training-window MASE, WAPE, sMAPE, bias and per-disruption results. Undefined zero-denominator metrics remain null. Interval coverage/width are null where no defensible calibration exists. Zero-fold candidates are not shown as perfect models.

Illustrative one-year-ahead revised-data hindcasts (overnight-stay units):

| Region | Origins | Last-value MAE | Lowest candidate MAE | Candidate |
|---|---:|---:|---:|---|
| Dnipropetrovsk | 6 | 205,709.33 | 189,066.67 | damped_trend |
| Donetsk | 3 | 201,813.33 | 181,483.83 | historical_mean |
| Lviv | 6 | 559,641.00 | 522,992.33 | damped_trend |
| Odesa | 6 | 504,379.33 | 500,404.53 | historical_mean |
| Vinnytsia | 6 | 179,085.17 | 172,630.92 | historical_mean |
| Volyn | 6 | 66,775.17 | 59,562.83 | drift |

These sparse windows include disruptions and methodology changes. A lowest retrospective MAE is **not** a selected deployable model or a current accuracy claim. Recent-regime eligibility fails for every listed region. ETS/SARIMA/ridge have insufficient comparable training windows in these annual series; their lack of valid fits is recorded, not replaced with invented experiments. No independent prospective test or validated gain from external regressors is claimed.

## 8. Regional analysis

All six share the same official legal-entity source and annual metric coverage for five distinct metrics. Their values and availability differ naturally.

| Region | Verified numeric annual periods | Missing/suppressed overnight stays | Latest observed overnight stays | Current numerical forecast |
|---|---|---|---:|---|
| Lviv | 2015–2025 | none in this series | 1,408,108 (2025) | Insufficient comparable recent history/calibration |
| Odesa | 2015–2025 | none in this series | 201,211 (2025) | Insufficient comparable recent history/calibration |
| Donetsk | 2015–2021 | 2022–2023 suppressed; 2024–2025 missing | 306,081 (2021) | Withheld; no published current targets |
| Dnipropetrovsk | 2015–2025 | none in this series | 311,829 (2025) | Insufficient comparable recent history/calibration |
| Vinnytsia | 2015–2025 | none in this series | 69,114 (2025) | Insufficient comparable recent history/calibration |
| Volyn | 2015–2025 | none in this series | 134,847 (2025) | Insufficient comparable recent history/calibration |

No regional monthly observations were available in the acquired release. COVID, methodology and territorial exclusions affect comparability, particularly before/after 2018 and 2022. No scenario assumes eastern regions share identical conditions. Detailed source statuses for all metrics/regions are in the coverage CSV; regional summaries/evaluations are in `docs/regional-results.json`.

## 9. Structural changes and wartime methodology

Preserved real observations, source coverage, known dated context and regime-specific training, without arbitrary regional coefficients or assumptions about the end of war/recovery. Donetsk confidential/missing records block a forecast rather than imitating a normal seasonal year. Models do not predict military developments. Regional occupation/accessibility/displacement/transport/air-raid panels were not acquired with adequate validated timing/coverage and are not silently inserted as factors.

Nowcast and baseline/optimistic/pessimistic scenario modes return explicit limitations until validated timely inputs/sensitivity exist. Assumptions and observed data are separate; no scenario probabilities or output multipliers are used. A numeric nowcast or causal wartime model is **not implemented/validated** by those states.

## 10. Dashboard and reporting changes

Four analysis modes, separate metric/resolution selectors, actual latest observation and source-update dates, source panel and limitations, solid observed lines, gaps, distinct estimate/forecast styles and interval fields. No connection to fictional forecast anchors. Top summary explicitly carries the observation period so a 2021 number cannot look like current 2026 demand.

Regional comparisons support 2–6 regions, common target/resolution, absolute values, observed comparable activity indices (2019=100), historical/forecast/scenario modes and availability warnings. Indexes are null across incompatible territorial/methodological universes or zero/missing baselines. No forced difference between curves.

CSV exports unrounded authoritative values, status, units, dates, source/provenance, model version, run ID, interval level, limitations and a separate report-metadata row with backend summaries/evaluations. Real PDF embeds a Unicode font and contains the same persisted result. Old fake TXT-as-PDF and CSV-as-XLSX workflows are retired. Saved reports reference immutable server runs with owner checks. Existing unverified report rows are retained but not relabelled verified.

## 11. Database migrations

`backend/src/database/migrations/1700000000000-VerifiedAnalytics.ts` is additive. Creates sources, immutable dataset versions/observations, regional factor storage, runs, points, evaluations and new saved-report references; bootstraps auth tables if absent. Existing tourism seed tables and old reports are not deleted. Indexes support series and owner/time lookups. Constraints enforce dates, statuses, nonnegative finite counts and valid intervals. Automatic TypeORM synchronize is disabled. Destructive automatic rollback is intentionally refused. Source revisions never overwrite historic releases/runs.

Actual PostgreSQL migration/import executed against a newly created isolated `flowtrip-modernization-postgres` container (local port 55483), not unrelated databases. Six database integration checks passed in separate database `flowtrip_analytics_tests`: idempotent reimport, immutable revisions, concurrent serialization, invalid count rejection, atomic rollback and repeat migration no-op. Evidence: `docs/evidence/database-tests.json`.

## 12. Automated test results

- Backend: 17 tests passed, including official raw verification, preservation of 2021/2022 and suppression, no monthly invention, invalid imports, metric/index consistency, exact unscaled export, real PDF, DTO validation, service failure behavior and range-independent model inputs/cache.
- Frontend: 5 tests passed, including exact raw forecast/bounds projection, missing gaps, index/comparison values, source/date display and region/metric/mode switching.
- Python: 27 tests passed, covering baselines, date boundaries, zeros, regimes/gaps, chronological training prefixes, leakage prevention, reproducibility, intervals, adequate-fixture forecasting, real-data insufficiency, modes, API validation, strict source parsing and mapped XLSX.
- Actual HTTP runtime verification passed for all six regions, authenticated ownership, invalid requests, retired endpoints, missing monthly regional data, national monthly observations, saved reports, real PDF and CSV numeric roundtrips.

Logs: `docs/evidence/backend-tests.log`, `frontend-tests.log`, `python-tests.log`, `runtime-verification.log`; original baseline logs are in `docs/evidence/baseline/`. Original 47 backend/3 frontend tests passed after dependency installation; the old suites are archived with the retired implementations rather than used to enforce broken behavior.

## 13. Build and runtime verification

Type checking, lint and shared/backend/frontend production builds were run. A repeated clean backend build exposed the prior tracked incremental build-cache issue; backend incremental compilation was disabled so Nest's clean output directory reliably receives executable JavaScript. Native PostgreSQL/Nest/Python/Vite application ran; migrations and raw import completed, with repeated startup reporting `imported=false`. Python API health and actual forecasting requests worked. `pdftotext` successfully extracted Ukrainian text and metadata from the Donetsk PDF.

Zen Browser only was used for manual UI verification in an isolated profile/desktop: login, real historical graph, missing Donetsk tail and forecast insufficiency inspected. No Chrome/Chromium launched. UI screenshots are under `docs/evidence/ui/`. Remote CI configuration was updated but not executed remotely. Full Docker image builds/production deployment and automated browser-wide end-to-end coverage are not claimed. Vite reports a bundle-size advisory; existing dependency security findings remain documented separately.

## 14. Before/after six reports

Original reports showed 35 fabricated monthly forecast points through November 2027 and misleading tourism counts. New reports use actual annual 2015–2025 source periods with 11 rows per region, preserve suppressed/missing cells, and include explicit forecast refusal. Files: `docs/evidence/runtime/tourscope-{region}-overnight_stays-annual.csv` and `.pdf`, plus exact JSON responses.

| Region | Original advertised monthly average | New current output |
|---|---:|---|
| Lviv | 92,780 «tourists» | Real annual observations; latest 1,408,108 overnight stays (2025); no defensible current forecast |
| Odesa | 55,222 «tourists» | Real annual observations; latest 201,211 overnight stays (2025); no defensible current forecast |
| Donetsk | 25,008 «tourists» | Last published count 306,081 overnight stays (2021); 2022–2025 withheld/missing; no fabricated recent history |
| Dnipropetrovsk | 31,010 «tourists» | Real annual observations; latest 311,829 overnight stays (2025); no defensible current forecast |
| Vinnytsia | 25,200 «tourists» | Real annual observations; latest 69,114 overnight stays (2025); no defensible current forecast |
| Volyn | 34,653 «tourists» | Real annual observations; latest 134,847 overnight stays (2025); no defensible current forecast |

The columns are different periods/definitions and must not be compared as percentage forecast corrections. The difference is traceable to official rows, removal of synthetic seeds, removal of metric mixing and browser scaling, and explicit forecast eligibility. No new forecast correlations can be reported because forecasts are withheld. Exploratory correlations on the four shared comparable observed annual years 2018–2021 are in `docs/evidence/historical-correlations.json`; common COVID disruption and tiny samples preclude interpreting similarity as a bug or stable predictive relationship.

## 15. Remaining limitations and blockers

- Monthly regional demand, validated timely factor panels, stable comparable recent histories and historical publication vintages are unavailable in this implementation. No fake values substitute for them.
- Numerical nowcasts/scenarios, causal war sensitivities, boosting/pooled models, calibrated current regional forecasts and prospective accuracy are not claimed. Their interfaces/limitations exist; substantive models await evidence.
- Manual XLS/XLSX mapping is supported; arbitrary document extraction and sources beyond the registered official adapter require review. Automated source scheduling/admin ingestion UI are not implemented.
- Current-source licensing and prospective performance need further verification before redistribution/deployment claims.
- Dependency audit findings are in `docs/evidence/npm-audit.json`. Existing stack/toolchain vulnerabilities were not resolved via unreviewed breaking upgrades; this work is not a production security certification. Only local validation endpoints were exposed.
- Some technical methodology/reason strings remain English in the otherwise Ukrainian interface. Complete localization and broad browser/mobile automation remain further product work.
- Existing main/demo working trees were deliberately not replaced, merged or deployed. Run the isolated modernization worktree to see the new application.

## 16. Changed files and Git history

Major additions: `backend/src/analytics/`, additive migration, `shared/src/analytics.ts`, rewritten `ml-service/engine.py`/`main.py`, verified data/raw metadata, source/import/verification scripts, new analytics/comparison/source/report UI, source/methodology/architecture docs and evidence. Original synthetic modules, obsolete shared contracts, Prisma seed/schema, old chart and report code are quarantined in `legacy/`. Original branches/stashes remain intact. The demo's pre-existing auth/Compose edits remain untouched; audit-generated TypeScript build metadata was restored.

Implementation commit: `41b142d` (verified-data pipeline, tests, reports and evidence). A follow-up documentation/CSV-attributes commit records final delivery metadata. The branch is based on `aa352cb`; final local commits and complete changed-file inventory can be reproduced with `git log --oneline aa352cb..HEAD` and `git diff --stat aa352cb..HEAD`. Nothing was pushed or merged into main. This report is committed with the implementation/evidence; its own commit ID is available from Git rather than embedded recursively.

## 17. Running and reproducing

See README for locked dependency installation, environment variables, separate Python/Nest/Vite processes and Docker Compose instructions. Register a new account; no demo admin seeding. For a reviewed new source release: `npm run data:refresh`, inspect coverage/source-method changes, restart backend for immutable idempotent import. For offline normalization: `npm run data:prepare`.

Verification: `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`. For live verification against the isolated deployment: `.venv/bin/python scripts/verify_runtime.py`; database integration: `DATABASE_URL=... node scripts/verify_database.cjs`; experiment tables: `python3 scripts/summarize_experiment.py`. Do not point validation scripts at an unrelated or production database.
