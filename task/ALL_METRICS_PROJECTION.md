# All menu metrics — practical projections and longer history

Owner request (2026-12-12): «Окей, мені не треба супер точна система, просто система яка врахує всі дані [Image #1] і зробить по них прогноз, бажано знайти ще даних щоб була активність за різні роки, займися цим».

The referenced menu contains arrivals, overnight stays, taxable accommodation days, establishments, bed places and rooms. Implement explicit approximate projections for each metric without inventing observations, mixing targets, adding fake intervals or forecasting current demand from prewar-only histories. Inspect additional official historical sources; retain coverage differences. Preserve strict forecasts and the earlier multifactor panel.

Acceptance: typed `projection` mode; real forecasts for all six where current observations exist; optional honest intervals; backend date/metric validation; stock-level summaries; separately disclosed all-metric candidate; verified historical expansion; missing-year chart gaps; matching API/CSV/PDF; actual Zen metric/responsive QA; documentation and reproducible imports.

Evidence: `docs/all-metrics/REPORT.md`, `docs/all-metrics/results/`, `docs/all-metrics/screenshots/`, `docs/v2/evidence/all-metrics-*`.
