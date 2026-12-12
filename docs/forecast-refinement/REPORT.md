# Forecast refinement and chart polish — 12 December 2026

Engine **3.3.0**. The supplied Rivne screenshot is preserved in `rivne-before.png`; the actual updated Zen rendering is `rivne-desktop.png`.

The large blocking forecast banner and its “Чому прогноз недоступний?” disclosure were removed from the chart. A compact neutral row shows the model, actual training years and low reliability. Detailed limitations remain in secondary methodology. The primary action is now “Прогноз”, using approximate projection by default. If a user requests strict forecasting and calibration is insufficient, the UI explicitly switches its selected mode to approximate projection; the backend strict contract still does not return approximate data under a strict label.

Charts now have a subtle observed-series fill, clearer forecast strokes and point markers. Authoritative numerical values, missing-year bands and source/metric definitions are preserved. Real absent observations are not interpolated into history.

## Why the Rivne forecast was flat

The previous annual model comparison used the direct two-year publication lead. With only four comparable recent annual points, drift had only one eligible error and was excluded. The remaining level models produced a flat projection despite sustained observed growth.

When direct-lead comparisons cannot admit a trend/seasonal candidate with two validation errors, selection now uses common one-step rolling-origin windows. Candidates are still compared on identical periods, with no future observations, regional multipliers or forced curve diversity. Longer-lead evaluation and interval calibration remain separate; short-step evidence does not establish long-horizon accuracy.

For Rivne overnight stays, the shared selection periods are **2024 and 2025**. MAE on those same two one-step targets is **51,610** for last value, **79,374.42** for historical mean, and **16,481.75** for drift. Drift is selected. The approximate projections are **292,607.33 nights for 2027** and **337,913 for 2028**. These are revised-data retrospective comparisons, not measured prospective accuracy or a guaranteed future outcome. Full values, windows and limitations are in `rivne-experiment.json` / `rivne-live.json`.

A single current observed level can also support an explicitly low-reliability last-value projection. Its trend, seasonality and calibration remain unknown, and intervals are null. Completely missing/suppressed current target histories are not invented; prewar-only annual Donetsk rows are not extrapolated as current demand. Its available recent taxable accommodation days remain a separate metric.

## More real data

Added **16** observations from Lvivstat’s official 2018 accommodation publication: establishments, capacity, arrivals and overnight stays for **2011–2014**. The publication covers legal entities **and individual entrepreneurs**, so these records have a separate coverage/methodology and are not substituted for legal-only 2015–2017 observations. Overnight values are explicitly published in thousand bed-days, normalized by the official factor 1000 and flagged as rounded to hundreds.

Raw source: `data/raw/history-expansion/2026-12-12-more/`; normalized data: `data/collective-archive.json`; importer: `scripts/prepare_collective_archive.py`; independent raw/hash/cell validation: `backend/src/analytics/collective-archive.ts`. Dataset-specific reuse licensing remains unconfirmed; attribution and the original PDF are retained. Source: https://www.lv.ukrstat.gov.ua/ukr/publ/2018/ZB2120180101.pdf.

The active tourism dataset now has **1920 records**, including 84 archival records across the two historical expansions. The separate explanatory dataset remains 3266 records. The modern default chart excludes both narrow hotel archives and the broader pre-2015 collective population; full history remains available explicitly.

## Verification

- 39 backend, 16 frontend, 57 Python and 19 ingestion tests passed.
- Lint, typecheck and production build passed.
- Live API/CSV/PDF reconciliation: **42** combinations, seven regions × six metrics. **37** numerical projections; five honest missing-current-data annual Donetsk states.
- Isolated PostgreSQL checks verify idempotent imports, revisions, rollback and source integrity with the 1920-record release.
- Actual Zen QA verifies automatic rough-forecast selection, the absence of the old blocking banner, a visibly rising Rivne trajectory with exactly two authoritative predicted points, and widths 1440/1024/768/390/360 without horizontal overflow.

Evidence: this directory’s logs, screenshots and JSON; regenerated reports in `docs/all-metrics/results/`. The original observed values were not changed to improve chart appearance. Forecasts changed because model selection changed, with the comparison evidence recorded above.

Running application: http://127.0.0.1:15174/dashboard?region=rivne&metric=overnight_stays&resolution=annual&mode=projection&horizon=2.
