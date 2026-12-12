# Scientific methodology and reproducibility

## Target definition

Absolute metrics remain distinct: overnight stays (not unique persons), arrival events, number of establishments, bed places and rooms. For the Derzhstat source, only the legal-entity/branch universe is selected to avoid summing national entrepreneur totals into incompatible regional legal-entity data. Capacity/stock metrics must not be summed over periods as flow totals. Tourism tax has a distinct typed metric but no verified continuous dataset is integrated; requests return no observations, never inferred tourist counts.

Quarterly taxable accommodation days from direct DPS declarations are a separate population (legal entities and entrepreneurs), not arrivals or recreational tourists. See [current forecasting methodology](../FORECAST_METHODOLOGY.md) and [source catalog](../DATA_SOURCES.md) for the V2 source-selection and revision policy.

## Provenance and import

Official raw SDMX CSV responses and metadata are retained. Every normalized record includes region/KATOTTG mapping, metric, unit, start/end, annual/monthly resolution, source link, dataset update date, retrieval date, source row, coverage, method version and quality status. Native regional names are not confused with capital cities. Crimea/Sevastopol remain explicit administrative regions even where observations are missing.

`prepare_data.py` accepts registered `_LEGAL` indicators and `_T/_T` totals, verified numeric unit 1750, explicit scales, valid dates and nonnegative integer counts. Unknown regions/flags/units, duplicates and invalid values fail the import. Missing and confidential records retain null values; numeric zero is not a substitute. NestJS independently rechecks each normalized value, status and date against the raw file/row and checks its SHA256. No workbook/API failure triggers a synthetic fallback.

For mapped CSV/XLS/XLSX manual imports, preserve the official original file under `data/raw`, prepare a mapping to SDMX field names, and supply `.metadata.json` with `url`, `retrievedAt`, `sha256`. `import_table.py` validates the table and creates a canonical CSV; the original is retained with its hash in metadata. A different source or methodology requires a reviewed adapter and source registry entry; arbitrary uploads cannot enter production by claiming to be official. Original source revisions and normalized dataset versions are immutable. Repeat identical files are a no-op in PostgreSQL. No automatic schedule or arbitrary PDF table extraction is implemented.

## Missingness and structural changes

Missing, confidential, not-applicable and explicit zero are different states. No linear/seasonal gap fill occurs. Counts outside covered territory are unknown, not assumed zero. Regime boundaries are contextual/source changes: pre-existing 2014 conflict/coverage exclusions, 2018 methodology, COVID-19 from 2020, full-scale invasion from 2022. Annual 2022 includes the February 24 event; no claim that invasion began January 1. Exact event date is shown in the UI.

At every rolling origin, the training subset is restricted to its latest contiguous observed regime with consistent coverage/methodology. This uses only the training prefix; it does not interpolate from later observations. Disruption targets remain in held-out evaluation to measure failures across shocks. These event boundaries are not estimated military outcomes, regional risk weights or a causal estimate of war damage. Source territorial coverage itself differs across regions and years. Future structural breaks remain unpredictable.

## Candidate models and selection

Deterministic last-value/naive, historical mean, drift and damped trend baselines; seasonal naive for non-annual data with an observed full seasonal cycle. Fixed-structure damped additive ETS/Holt-Winters and SARIMA are evaluated only when their training windows meet minimum sample sizes. Ridge regression uses past lag features, with training-only scaling and recursive forecasts, and uses a model-specific lag/coefficient eligibility requirement. No future realized weather/economic/search values are used. Complex boosting/deep or pooled hierarchical models were not introduced because the acquired regional recent-regime panel is too sparse to justify them.

No annual seasonality is invented. Annual/monthly/quarterly analyses are separate. Forecast horizon is 1–2 annual, 1–4 quarterly or 1–12 monthly periods. The origin is the last true observation, never the current UI date. Completed unpublished periods require a validated nowcast before relabeling any extrapolation as a current forecast. Count results are clipped at zero; intervals must be ordered, finite and nonnegative. Capacity constraints are not imposed using unobserved future capacity.

Model selection uses identical chronological target periods among eligible recent-regime candidates. Finite empirical 80% calibration requires four earlier errors; 95% requires nineteen. These follow the quantile rank, not a universal six-origin history threshold. Candidate training requirements are model-specific and documented in `FORECAST_METHODOLOGY.md`. Current quarterly histories provide retrospective regional evaluation, but the completed unpublished Q3 2026 prevents a current future forecast without a validated nowcast.

## Evaluation

Rolling-origin chronological folds, no random split. Each forecast uses only the training prefix. Horizon-specific comparisons use the same target periods for model selection; models with fewer valid common windows are ineligible. Fixed model configurations avoid tuning on the final target. Experiments use the latest revised data because original publication vintages are unavailable. They must be called revised-data hindcasts, not real-time prospective performance. There is no independent prospective accuracy claim or causal effectiveness claim. Selection on these folds is not an independent final-test estimate.

MAE/RMSE retain target units. Bias is prediction minus actual. WAPE is undefined/null when sum absolute actuals is zero. sMAPE defines both-zero terms as zero. MASE uses the training-window seasonal-naive mean absolute difference (lag 1 for annual); if any evaluated seasonal scale is unavailable or zero, aggregate MASE is null rather than dropping unfavorable folds. Near-zero denominators require cautious interpretation. Null/zero-fold evaluation is marked insufficient, never displayed as perfect accuracy. Per-disruption metrics and exact test periods are in the JSON results.

Prediction intervals use a horizon-specific finite-sample absolute residual quantile at nominal 80%, calibrated on earlier comparable-regime errors; sequential backtest coverage uses only earlier errors, not the target's error. Width and coverage are null when there is no valid calibration. Exchangeability is not guaranteed during war or future structural change, so coverage is explicitly not guaranteed. No intervals are fabricated when calibration is insufficient. Model selection and calibration are not a substitute for prospective validation.

## Nowcasting, scenarios and factors

API/UI expose historical, nowcast, forecast and scenario modes separately. Current nowcast mode produces no numerical estimates because no validated model with timely release-aligned external observations has been established. Official observations in future releases supersede availability gaps; historic immutable runs remain auditable.

Baseline/optimistic/pessimistic scenario types record assumptions. There is no validated factor sensitivity, so they produce explicit insufficiency states, without output multipliers or probabilities. Regional economic, transport, weather, displacement and Google Trends regressors were investigated but not integrated without adequate aligned series and a demonstrated baseline improvement. Google Trends is a relative independently normalized search indicator, never tourist counts. `regional_factors` provides a future storage contract with source and availability timestamps; it is currently empty.

## Activity index and comparisons

Single-metric index = observed value / comparable nonzero observed annual 2019 baseline × 100. The calculation is performed in NestJS. A missing/zero baseline, missing observation or different coverage/method version yields null and an explicit reason. Cross-region comparisons use the same metric and resolution and display source-universe warnings. Nominal revenue, search interest and accommodation counts are never put on a common absolute scale. Historical correlations from four common comparable years are exploratory only; common COVID shocks can create similar trajectories without a software defect.

## Reports

JSON persisted by NestJS is authoritative for summary cards, chart points, tables, CSV and real PDF. Frontend only formats numbers and projects fields into chart rows. CSV contains unrounded values/statuses and a clearly typed report-metadata row including summary/evaluations/reasons. PDF embeds DejaVu Sans (license in backend/assets) and contains real UTF-8 Ukrainian text, metadata, complete values and evaluation limitations. User-saved reports reference immutable owner-scoped run IDs, not browser-calculated snapshots.
