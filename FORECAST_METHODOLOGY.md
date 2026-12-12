# TourScope V2 forecasting methodology

Engine version: 3.1.1. Implementation: `ml-service/engine.py`; executable regression suite: `ml-service/tests/test_engine.py`.

## Targets and source populations

Recorded accommodation arrivals, overnight stays, taxable accommodation nights and fiscal revenue are separate targets. In particular, taxable accommodation nights are declaration-based taxable days, not unique tourists or all accommodation stays. No source population is scaled into another. The Python service receives explicit source provenance and coverage from NestJS. It rejects mixed metrics/regions/units and estimated records used as observed training targets.

Annual, quarterly and monthly series remain independent. The engine does not disaggregate annual observations, infer arrivals from a universal stay-length factor, produce composite weighted indices, or synthesize unobserved regional seasonality. Pooled/boosted ML and mixed-frequency estimation remain unsupported until aligned comparable training and independent validation observations exist.

## Comparable history and disruptions

At each chronological origin the model receives only the contiguous observed tail of that training prefix, within the same source population, methodology and contextual regime. Missing/suppressed latest records cannot be bridged. The 2014 conflict/source exclusions, 2018 statistical methodology, 2020 COVID disruption and 2022 full-scale invasion delimit contextual regimes. Annual 2022 contains the February 24 event; January 1 is the annual period label, not a claimed invasion date.

No regional wartime coefficient, recovery date or military-outcome prediction is used. Full-history hindcasts still include shock targets to disclose failures across disruptions. Current model selection and final calibration use only the latest comparable regime. Sequential interval calibration resets when the training coverage/methodology/regime changes; errors crossing incompatible target universes are not retained for later calibration.

## Model-specific eligibility

The previous blanket requirement of six chronological origins/two seasonal cycles for every model has been removed. Fit requirements now follow the candidate's construction:

| Candidate | Fit requirement | Rationale |
|---|---|---|
| Last value / historical mean / drift | 2 contiguous observations | Supports chronological comparison and a training-window error scale; drift needs an observed change |
| Damped robust trend | 3 | Median slope needs at least two observed changes |
| Seasonal naive | One complete cycle | Repeats the observed positions without estimating seasonal parameters |
| ETS/Holt-Winters | max(8, 2 × seasonal period) | Initialization plus level/trend/damping/smoothing estimation |
| SARIMA | max(12, 3 × seasonal period) | Differencing, seasonal initialization and residual degrees of freedom |
| Ridge lag regression | max(lags) + 3 × (number of lag coefficients + intercept) | Leaves more training rows than fitted coefficients after lag construction |

These are candidate-specific operational identifiability rules, not claims that any fixed number proves scientific accuracy. Eligibility metadata exposes the requirement and reason for each candidate. Horizon-specific available chronological folds and interval calibration determine whether a fitted candidate can actually be published.

## Chronological selection and validation

No random splits. Candidate models predict each held-out target from the earlier training prefix only; preprocessing for ridge is fit on that prefix. A requested as-of date cannot precede any supplied observation/publication date. Historical publication vintages are not available, so reported results are revised-data hindcasts, not real-time prospective accuracy.

For current selection, candidates need enough recent-regime validation errors for the requested interval level. Their target-period intersection is used to compute comparable MAE. A complex candidate that leaves too few shared origins is excluded rather than compared on a shorter easier period. Last-value baseline is retained unless another candidate improves on the exact common targets. `selectionValidation` exposes those common periods and candidate MAE. Detailed `validationPoints` explain each retrospective origin's actual/prediction/baseline/scale. No independent prospective test is claimed.

MAE and RMSE use target units; bias is prediction minus actual. WAPE is null when total absolute actual demand is zero. sMAPE treats a both-zero pair as zero. MASE uses a strictly training-only scale with lag 1 for annual data, lag 4 for quarterly data and lag 12 for monthly data; no nonseasonal fallback is used while a seasonal scale is unavailable. It is null when any evaluated scale is undefined/zero; unfavorable windows are not silently dropped. Prediction-interval coverage and width remain null when calibration is unavailable.

## Prediction intervals: derived finite-sample requirements

For nominal level L and n earlier absolute errors, use order statistic rank `ceil((n + 1) × L)`. A finite empirical bound exists only when that rank is at most n. This implies **4 residuals for 80%** and **19 residuals for 95%**, rather than an arbitrary universal six-origin rule. The 95% interval is omitted when its finite rank is not supported. Existing `lowerBound`, `upperBound`, `intervalLevel` remain the 80% projection; optional `intervals` contains every supported level.

This is an empirical finite-sample rank construction, not guaranteed coverage during war. Errors can be dependent, overlapping horizons are not independent, model selection and calibration reuse historical evidence, and future structural changes violate exchangeability. Those limitations must remain visible. No artificially narrow 95% interval is invented from the 80% interval.

All count predictions and bounds are nonnegative; bounds are finite and ordered. Final calibration is specific to horizon and latest comparable regime. A stale historical origin cannot be relabelled current: completed unpublished periods require a validated nowcast first. Nowcast/scenario modes return explicit limitations when timely predictors/sensitivity have not been validated; they do not multiply forecast outputs.

## Current evidence and limits

The acquired Derzhstat regional post-2022 annual histories contain at most four comparable annual observations; Donetsk contains suppressed/unavailable recent cells. Those rows cannot supply four earlier horizon-one calibration residuals after model fitting. National monthly observations are short and followed by unpublished completed periods. New 2026 quarterly taxable accommodation data must be evaluated as its own population; two published quarters cannot support fitted/validated numerical forecasts.

Therefore a model fitting on a small row set does not automatically authorize numerical output. The system exposes observations and exact blockers rather than weakening conditions to populate curves. Feature importance, visitor-trip conversions, future peaks and scenario probabilities are not inferred where the prerequisite observations or validated model outputs are absent.

## Reproduction

```bash
.venv/bin/python -m unittest discover -s ml-service/tests -v
```

The suite covers temporal leakage, regime/coverage resets, model-specific fit requirements, exact 80/95% rank thresholds, common-period selection, date boundaries, zeros, reproducibility and insufficient current histories. Tests use explicitly isolated fixtures; no test generator is imported into production ingestion.

## Direct quarterly tax source investigation

The public DPS Power BI UI was rendered and inspected in **Zen Browser**. Its visible year/quarter hierarchy offers 2024, 2025 and Q1–Q2 2026. Selecting one leaf changes the displayed reporting period; the 2026 Q2 Lviv exact domestic + inbound cell total equals the independently published DART Q2 value, rather than H1. Public DOM capture is permitted read-only access to the visible table; no private backend APIs or authentication bypass are used.

`scripts/capture_tax_dashboard_zen.py` preserves explicit filter selection, displayed period title, column headers, exact cell text, virtualized table pages, screenshot and checksum. `scripts/prepare_tax_dashboard.py` validates independent quarter semantics, exact count fields, canonical ADM1 mapping and source lineage. It excludes rounded fiscal cells and never infers visitors from money. Each regional total is the sum of disjoint reported domestic and inbound taxable-day categories. This is an aggregation of observed categories, not a visitor-count estimation model.

A current direct source snapshot takes precedence over older DART republications of the same upstream declarations and quarter. Both are not added together. Older raw publications, revision differences and earlier PostgreSQL dataset versions remain available. Snapshot retrieval dates are **not** invented original publication dates; models evaluated on these data remain revised-data hindcasts.

Quarterly history can improve regional validation, but a latest Q2 2026 observation does not establish current December demand. Completed unpublished Q3 still requires a separately validated nowcast before a current future forecast can be issued. More historical rows do not remove that freshness limitation.

No eligible backtest folds means null MAE, RMSE, bias and baseline MAE, never a reported zero error. An all-zero actual/forecast series still has genuine zero MAE when valid test folds exist.
