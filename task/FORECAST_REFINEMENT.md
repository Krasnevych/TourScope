# Forecast refinement and less intrusive reliability UI

Owner requests more attractive or more accurate graphs, removal of the large insufficient-data banner, approximate forecasts instead of blocking, and additional real data. Reference: supplied Rivne overnight-stay PNG, preserved in `docs/forecast-refinement/rivne-before.png`.

Implemented: compact reliability metadata, approximate forecast default/explicit UI fallback, corrected model selection for short annual series, clearer chart styling, one-observation level projection with honest unknown uncertainty, 16 additional official archived observations, raw/hash/cell validation, numerical/export regression checks and real Zen visual QA.

Limits: no invented target history, no interpolation of missing observations, no arbitrary war coefficients, no assertion of future accuracy, no current extrapolation of entirely missing prewar-only regional targets. Evidence and exact scope: `docs/forecast-refinement/REPORT.md`.
