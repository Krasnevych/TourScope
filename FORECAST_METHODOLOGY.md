# TourScope V2 forecasting methodology

Engine version: 3.1.2. Implementation: `ml-service/engine.py`; executable regression suite: `ml-service/tests/test_engine.py`.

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
| Last value / historical mean | 1 observation | A level is identifiable; validation and interval calibration are separate gates |
| Drift | 2 contiguous observations | Needs an observed difference |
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

Quarterly history can improve regional validation, but a latest Q2 2026 observation does not establish current December demand. The standard engine continues to require a validated nowcast before issuing a contiguous current forecast. The separate experimental release-aware contract below can directly target a full future quarter using observed lagged inputs, without fabricating intervening target observations. More historical rows do not establish prospective accuracy.

No eligible backtest folds means null MAE, RMSE, bias and baseline MAE, never a reported zero error. An all-zero actual/forecast series still has genuine zero MAE when valid test folds exist.

Version 3.1.2 retains the first valid one-point level forecast in rolling-origin evaluation. Undefined MASE scale at that origin stays null and does not remove an otherwise valid MAE/error observation. Four earlier level errors can therefore be calibrated from five comparable observations; drift still needs two training values. A coverage/regime break starts a new calibration history even when a one-point level forecast is eligible.

## Release-aware multifactor experiment (12 December 2026)

The separate `multifactor-1.0.0` pipeline is implemented in `ml-service/multifactor.py` and served through Nest `/analytics/multifactor`. Its output is explicitly experimental and does not relax the legacy engine's contiguous-date validator. It uses the reviewed 25-region/10-quarter DPS panel. Annual accommodation arrivals retain their separate eligibility; no nights-to-arrivals conversion is made.

Five explanatory variables are available: official USD/UAH mean, compounded CPI change, ERA5 reference-cell temperature/precipitation and lagged declaring-tax-agent count. Weather is estimated reanalysis, not an observed oblast mean. Aggregated economic measures remain labelled derived/ESTIMATED. The fixed ridge penalty is 10; standardization is fitted inside each training fold. The response is `log1p(target / max(1, seasonal observed target))`; predictions invert that transformation and clamp only negative counts to zero. No regional recovery multipliers, universal seasonal distribution or final-output scaling is used.

Two explicit recipes are compared against last-value and seasonal-naive baselines. For an unpublished completed quarter T, inputs are observed target T−1/T−4, completed-period T economic/weather values, tax agents T−1 and quarter-of-year. For the next full future quarter T, inputs are observed targets T−3/T−4, factors T−2, agents T−3 and known calendar. Future realized weather/economic data are never supplied. Training targets stop at T−1 or T−3 respectively. Ridge requires two distinct historical training periods in addition to its region panel.

Historical release vintages are unavailable. Evaluation therefore constitutes **revised-data hindcasting with assumed release lags**, not a prospective real-time experiment. Assumptions are a 90-day target publication delay and 45-day factor delay. Actual retrieval timestamps are retained; no observation is backdated to a guessed publication time. Current ridge inference checks actual factor retrieval against the information cutoff. Baseline methods do not claim to use explanatory factors.

There are four common ridge/baseline nowcast test quarters (2025Q3–2026Q2). For future forecasts only two ridge test quarters are available (2026Q1–Q2); ridge is excluded from selection, while baselines share six test quarters (2025Q1–2026Q2). Models are compared for selection only on identical windows. Sparse ridge results are still shown with their actual fold counts; their MAE is not compared against six-quarter MAE as evidence of improvement. MAE, RMSE, bias, WAPE and seasonal MASE are recorded. WAPE is null if the actual sum is zero; MASE is null if any fold lacks a positive training-only seasonal scale. Independent interval coverage is unavailable (null), never filled with an invented percentage.

The 80% empirical range uses rank `ceil((n+1)*0.8)` of the maximum absolute candidate error at each temporal origin. The maximum guards finite candidate selection; the 25 regions are not counted as 25 independent time origins. Bounds are nonnegative, finite and contain the point. Exchangeability under structural change is uncertain, and four/six temporal errors do not establish guaranteed coverage. No 95% claim is made. Selected baseline numbers remain unchanged by explanatory chart overlays.

At the 12 December cutoff the completed estimate is **2026Q3**, the current incomplete quarter **2026Q4** remains a gap, and the next full future quarter is **2027Q1**. Only one future quarter is supported by this experiment, independently of the standard engine horizon controls. Missing intermediate targets are not generated or used as training observations. Unsupported targets/regions return explicit unavailable states. Versioned factor bundles, raw checksums, model configurations, hindcasts, selected methods, dates and run results are persisted/exportable. See `docs/v2/multifactor-results/` and `docs/MULTIFACTOR_DESIGN.md`.


## Approximate all-metric projection contract (engine 3.2.0)

`mode=projection` is an explicit, labelled alternative to the strict calibrated-interval contract. Each of the six menu targets uses its own latest contiguous comparable observations, units and temporal resolution. At least two observed comparable levels are required for a point projection. Last value, mean, drift, damped trend and seasonal naive (where identifiable) are compared on identical held-out origins for the direct lead to the next full future period. Without two common validation errors the identifiable level baseline is retained. Older observations across coverage/methodology breaks remain visible history, not silently pooled training targets. Prewar-only or currently suppressed/missing regional histories do not authorize a current extrapolation.

Future target dates are resolved from the Kyiv information date independently from the latest observation. On 12 December 2026 annual/quarterly/monthly projections start with a full future period on 1 January 2027; the incomplete current year/quarter/month and completed publication gaps remain unfilled. The backend validates this contract separately and rejects approximate results in strict mode. Every supported horizon retains its own chronological residual calibration. When the finite 80% rank is unavailable, point estimates remain explicitly approximate and lower/upper/level are null. No narrow interval or accuracy score is manufactured. Infrastructure forecasts are levels, never sums of stocks across future years.

The separately disclosed `pooled_ridge_all_metrics` annual candidate uses lagged arrivals, overnight stays, establishments, bed places, rooms, FX/CPI and reference-cell weather. The lag equals the direct forecast lead; no realized future value or estimated target enters training. Training is restricted to observed post-2022 rows of the current legal-entity source and to observed target periods no later than the training cutoff; historical publication vintages remain unknown. Standardization is fitted only on training rows; penalty 10 is fixed. At least two training periods and enough pooled rows for the coefficients are required. Current available temporal evidence cannot validate this candidate: `validationFolds=0` is explicit, and it is not automatically selected over a baseline. Its first future-period calculation is available for inspection, without an asserted interval or accuracy. Quarterly/monthly values are not fabricated from annual covariates.

Historical hotel additions (68 values) are independently sourced and hashed. They do not expand current wartime model training merely because they make the historical chart longer. Mixed historical/modern coverage cannot produce one homogeneous historical sum. Calendar gaps exist only as null chart positions, not synthetic database observations. Tests and 36 regional/metric CSV/PDF workflows are recorded in `docs/all-metrics/`.


## Short-series selection refinement (3.3.0)

If no identifiable trend/seasonal candidate has at least two direct-lead validation errors, approximate model selection may use identical one-step chronological windows instead. `projectionMetadata.selectionHorizon` records that choice; longer-lead evaluations remain separate. Final interval calibration always uses errors at each actual forecast lead, never shorter-step residuals substituted as if they calibrated the future horizon. Thus Rivne can select drift on the same 2024/2025 one-step targets as its baselines while retaining null future intervals and an explicit low-reliability limitation. This does not force trends in regions whose baseline scores better.

The approximate mode also permits one genuinely observed current level for a last-value projection. It asserts no identified trend/seasonality or calibrated interval. Missing/suppressed histories and prewar-only current targets still do not authorize fabricated present demand. In the UI a failed strict calibration check switches the visibly selected mode to approximate projection; the backend strict contract itself retains its original gates. Detailed limitations remain accessible in secondary methodology, while the large blocking banner is removed.

## Спільна динаміка областей (3.4.0, `ml-service/pooled.py`)

- Одна область має чотири порівнянні роки, тому темп і діапазон беруться зі змін в усіх регіонах після 2022 року.
- Центральна лінія: останнє значення (для кварталів — той самий квартал торік), помножене на половину медіанного темпу. Половину обрано після порівняння на цих самих даних, тож похибка може бути трохи заниженою.
- Сценарії: 20-й і 80-й процентилі змін. Це типові слабкі й сильні випадки, а не вплив тривог, цін чи інших чинників.
- Смуга: 10-й — 90-й процентилі; з горизонтом ширшає пропорційно кореню.
- Похибка (WAPE, прогноз на один період; у дужках — без зміни): прибуття 14,7% (17,4%), ночівлі 13,5% (15,1%), податкові доби 8,9% (11,9%), місця 16,7% (17,0%), заклади 8,6% (8,6%), номери 14,1% (14,0%).
- Без свіжих спостережень (Крим, Севастополь, Донецька, Луганська, Херсонська) річний прогноз не будується.

## Загальний аналіз: попит і чинники

- `scripts/context_factors.py` додає сім чинників: тривоги, середню зарплату, зарплату в готелях, торгівлю, бензин А-95, автобуси, залізницю. Разом із курсом, інфляцією, погодою та податковими агентами їх дванадцять.
- Нові чинники лише показуються поруч із попитом. Моделі прогнозу їх **не** використовують (`isModelInput`).
- Вісь — зміна у відсотках від спільного періоду: найранішого, де дані має щонайменше 80% чинників (зазвичай 2021 рік). Чинник, що починається пізніше, стартує з 0% у свій перший період.
- Лінія інфляції — накопичене зростання цін. Температура не має змісту у відсотках, тому показана лише числом.
- Тривоги: середня кількість годин на район, перекриття рахуються раз. Так ряд порівнянний до й після переходу на районні тривоги в грудні 2025. Тривоги лише в окремих громадах не враховано; Луганської області в джерелі немає. 2022 рік і 3 кв. 2026 неповні, тому порожні.
- Зарплати: квартали відновлено з опублікованих середніх від початку року; проти прямих квартальних даних медіанна різниця 0,05%, найбільша 3,3%.
- Торгівля — у поточних цінах, тому її зростання частково є інфляцією. Торгівля та перевезення: квартал — різниця сум від початку року. 2016 рік не показано через інше охоплення.

## Індекс туризму (`backend/src/analytics/tourism-index.ts`)

Розрахунковий показник `tourism_index`, 2021 = 100, річні значення з 2018 року. Це не офіційна статистика.

1. Для кожної складової береться симетрична відсоткова зміна до її попереднього відомого року: `200·(x₁−x₀)/(x₁+x₀)`. Для температури — різниця в °C (1 °C = 1 пункт).
2. Складові зі знаком «мінус»: повітряні тривоги, пальне, курс долара, опади. Зарплати, торгівля, пальне й курс долара спершу поділені на накопичений рівень цін, тож інфляція входить як дефлятор.
3. Усередині групи складові мають рівну вагу. Ваги груп: попит 40% (прибуття, ночівлі, доби турзбору), розміщення 20% (заклади, номери, місця, податкові агенти), чинники 40%. Ваги задано експертно.
4. Рівень: `I₁ = I₀·(200+M)/(200−M)`, де `M` — зважена сума. Це арифметика складених індексів Conference Board, але з фіксованими вагами замість обернених до волатильності.

Квартальні ряди входять лише повними роками. Відсутня складова не замінюється: її вага переходить до решти групи, а зміна враховується, коли дані з’являються знову. Без прибуттів за рік або без 2021 року індекс не публікується (Крим, Севастополь, Луганська; Донецька й Херсонська — з 2022 року). Індекс порівнює область із нею самою у 2021 році, а не розміри областей. Прогноз будує та сама модель `panel_growth`.
