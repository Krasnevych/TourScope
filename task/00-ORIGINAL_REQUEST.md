I will send you giant prompt, your first task would be to separate it into prompts, and store everything as separate prompt in separate task/* files, to save some context and tokens, then start working on everything. 

# TourScope V2 — Tourism Intelligence, Forecasting, Interactive Ukraine Map and Complete UI/UX Redesign

## ROLE

Act as a Senior Product Designer, UI/UX Engineer, Full-stack Engineer, Data Engineer, ML Engineer, and QA Engineer.

You are responsible for delivering the next complete version of TourScope / FlowTrip.

Your objective is not to create another government statistics viewer. Your objective is to build a polished, modern tourism intelligence product that helps users understand:

- How many visitors arrived in a Ukrainian region historically.
- What the current tourism demand is.
- How tourism demand is changing.
- How many visits or arrivals are expected in the future.
- When regional tourism demand is expected to peak.
- Which regions have increasing or decreasing activity.
- Which factors explain or are associated with regional changes.
- How war, seasonality, accessibility, and economic conditions affect demand.

The application must combine strong UI/UX with scientifically defensible forecasting.

Execute the implementation. Do not merely return recommendations, wireframes, or another theoretical plan.

---

# 1. PROJECT CONTEXT

Known repository locations:

- `/home/user/Projects/Sofia'sDiploma/FlowTrip`
- `/home/user/Projects/flowtrip-demo`

Existing audit:

- `/home/user/Downloads/TourScope-audit-2026-12-11/`

Inspect the current repository, latest changes, previous implementation reports, existing data ingestion, forecasting implementation, frontend, database, and Python ML service.

The project has already undergone an investigation into synthetic data and misleading forecasts.

Do not reintroduce previously identified defects.

The previous dashboard screenshot provided by the project owner is the visual direction reference.

The old interface had several valuable characteristics:

- Compact horizontal filters.
- Four prominent KPI cards.
- Clean white surfaces.
- Subtle gray borders.
- Blue primary accent.
- Large historical and forecast chart.
- Clear typography.
- Relatively compact analytical layout.
- Minimal decorative elements.

Preserve these strengths while substantially improving the visual design and user experience.

Do not copy the screenshot pixel-for-pixel.

The current UI is considered unsatisfactory. A raw government statistics browser is not an acceptable final product.

---

# 2. NON-NEGOTIABLE PRODUCT REQUIREMENTS

- The primary application language must remain Ukrainian.
- The application must be understandable to ordinary users without statistical expertise.
- The default dashboard must focus on actionable tourism insights.
- Raw government tables must not dominate the interface.
- Data provenance and methodology must remain accessible through secondary panels and dedicated pages.
- Never fabricate historical observations.
- Never present estimated data as observed data.
- Never label overnight stays as unique tourists.
- Never equate accommodation arrivals with all recreational tourists.
- Never convert tourism tax revenue into visitors using arbitrary coefficients.
- Never generate missing regional data merely to populate a chart.
- Never hardcode regional tourism forecasts.
- Never force regional forecast curves to look different.
- Never artificially scale forecast values in the frontend.
- Never hide methodological limitations.
- Preserve the existing technology stack wherever practical.
- Avoid unnecessary dependencies and overengineering.
- Use free and publicly accessible data sources wherever possible.
- Commercial data sources must remain optional.
- Preserve existing functional authentication, navigation, exports, and other unrelated features.

---

# 3. EXECUTION MANAGEMENT

Create a lightweight `TASKS.md` file.

Use the task identifiers defined below.

Each task must include:

- Status.
- Dependencies.
- Acceptance criteria.
- Implementation evidence.
- Test evidence.
- Blockers, if applicable.

Allowed statuses:

- TODO
- IN_PROGRESS
- BLOCKED
- DONE
- VERIFIED

Do not build a complex task management system.

Use the checklist to coordinate implementation and avoid losing context.

Complete independent tasks when another task is blocked.

Do not stop the entire implementation because an external dataset is unavailable.

A task cannot be marked VERIFIED without supporting evidence.

---

# EPIC A — PROJECT AUDIT AND BASELINE

## A-001 — Inspect the current project

Priority: P0

- Identify the canonical repository.
- Inspect the latest Git changes.
- Inspect existing uncommitted changes.
- Inspect previously completed modernization work.
- Identify the active frontend and backend implementations.
- Inspect database migrations and schemas.
- Inspect ingestion scripts.
- Inspect the Python forecasting service.
- Inspect existing source files and datasets.
- Read previous audit reports.

Do not blindly overwrite previous improvements.

Acceptance criteria:

- The active implementation is identified.
- Existing functional features are documented.
- Existing forecasting paths are understood.
- Remaining defects are identified.
- A baseline implementation report is created.

## A-002 — Establish a reproducible baseline

Priority: P0

- Run the application.
- Run available tests.
- Run type checking and builds.
- Capture screenshots of the current dashboard.
- Generate representative regional reports.
- Record existing data coverage.
- Record existing model evaluation results.

Preserve baseline evidence for before-and-after comparison.

---

# EPIC B — DATA SOURCE EXPANSION

## B-001 — Preserve and validate the existing Derzhstat integration

Priority: P0

Existing verified dataset:

State Statistics Service of Ukraine — Collective Accommodation Facilities.

Dataset identifier:

`SSSU:DF_COLLECTIVE_ACCOM_FACILITIES(8.0.0)`

Dataset page:

`https://stat.gov.ua/uk/datasets/kolektyvni-zasoby-rozmishchennya`

Annual API query:

`https://stat.gov.ua/sdmx/workspaces/default:integration/registry/sdmx/2.1/data/DF_COLLECTIVE_ACCOM_FACILITIES/*.*._T._T.A/SSSU`

Monthly API query:

`https://stat.gov.ua/sdmx/workspaces/default:integration/registry/sdmx/2.1/data/DF_COLLECTIVE_ACCOM_FACILITIES/*.*._T._T.M/SSSU`

Existing raw datasets:

- `data/raw/accommodation.csv`
- `data/raw/accommodation-monthly.csv`

Previously recorded checksums:

- accommodation.csv: `c9acb40c7dc4e39f6f0952bf66b5dbdabf08578e3f14578303b1aba4bf15fa03`
- accommodation-monthly.csv: `c1f268bb8b404729ac3f7c424abbd0237865436cf50b6558ea8b5bd204feaea1`

Known methodology limitations:

- Legal entities and separate units only.
- Individual entrepreneurs are excluded.
- Territorial coverage changes from 2022.
- Missing or occupied territories do not represent zero demand.
- Methodological break in 2018.
- Annual and monthly series are independent.
- Previously retrieved monthly release provides national rather than regional observations.
- Dataset update dates are not necessarily historical publication vintages.
- Accommodation activity includes purposes other than recreational tourism.
- Dataset-specific reuse licensing has not been confirmed.

Retain all existing methodological information.

Investigate whether additional Derzhstat dataflows, dimensions, filters, or archived publications provide broader regional coverage.

Do not assume the current SDMX dataset is sufficient for the complete forecasting product.

## B-002 — Integrate State Tax Service tourism analytics

Priority: P0

Investigate the new official tourism tax analytics dashboard announced on September 22, 2026.

Source:

`https://tax.gov.ua/media-tsentr/novini/1052521.html`

Follow the official dashboard link from the announcement.

Reported data availability includes:

- 2024–2026.
- Ukrainian regions.
- Territorial communities.
- Taxable accommodation days.
- Declared tourism tax.
- Paid tourism tax.
- Accommodation establishments.
- Tax agents.
- Domestic and inbound tourism categories.
- Legal entities and individual entrepreneurs.
- Quarterly comparisons.

This source is particularly important because it may provide recent regional accommodation activity that is missing from the existing monthly Derzhstat dataset.

Tasks:

- Inspect the official dashboard.
- Investigate supported exports and public data access.
- Identify reusable CSV, XLSX, JSON, API, or other documented export mechanisms.
- Verify units and aggregation methodology.
- Distinguish cumulative year-to-date values from independent quarterly observations.
- Convert cumulative values into period increments only when the underlying methodology supports it.
- Preserve original records and source revisions.
- Implement a reproducible importer.
- Document actual regional and temporal coverage.

Do not bypass authentication, access restrictions, or licensing requirements.

If automated access is unavailable, implement a documented manual import workflow.

Acceptance criteria:

- Recent regional taxable accommodation data is imported wherever legally and technically accessible.
- Cumulative values are not accidentally counted multiple times.
- Every value retains source provenance.
- Taxable accommodation days are not mislabeled as unique tourists.

## B-003 — Integrate the national tourism dashboard

Priority: P0

Source:

`https://mininfra.gov.ua/diialnist/napriamy/turyzm-i-kurorty/statystychni-dani-u-sferi-turyzmu`

Investigate the national tourism analytics platform linked from the official ministry page.

The published description includes:

- Tourism businesses.
- Accommodation activity.
- Tourism infrastructure.
- Occupancy.
- Employment.
- Tourism-related tax revenue.
- Public tourism financing.
- Regional economic indicators.

The official description reports coverage beginning in 2022.

Investigate the latest available release rather than assuming the originally advertised coverage is still current.

Implement verified data ingestion where possible.

Use infrastructure and occupancy metrics as supporting indicators.

## B-004 — Integrate DART publications

Priority: P0

Primary source:

`https://tourism.gov.ua/`

Relevant starting points:

`https://www.tourism.gov.ua/blog/za-pershi-tri-misyaci-2026-roku-2-28-mln-turistichnih-nochivel-prinesli-ponad-87-mln-griven-turistichnogo-zboru`

`https://tourism.gov.ua/blog/nochivli-zi-splatoyuturistichnogo-zboru-v-ukrayini-pidsumki-vesnyanogo-sezonu-2026`

`https://www.tourism.gov.ua/blog/publichniy-zvit-golovi-derzhavnogo-agentstva-rozvitku-turizmu-ukrayini-natali-tabaki-za-2025-rik`

Investigate:

- Taxable overnight stays.
- Quarterly regional reports.
- Domestic and inbound tourism categories.
- Accommodation establishments.
- Annual tourism reports.
- Regional tourism demand trends.
- Tourism surveys.

Avoid treating DART and State Tax Service publications derived from the same underlying tax declarations as independent observations.

Implement source deduplication and lineage tracking.

## B-005 — Integrate Open Budget and public finance data

Priority: P0

Sources:

- `https://openbudget.gov.ua/`
- `https://openbudget.gov.ua/local-budget`
- `https://edata.gov.ua/`
- `https://api.openbudget.gov.ua/swagger-ui.html`

Verify current API availability and documentation.

Investigate regional and municipal tourism tax revenue history.

Tasks:

- Identify relevant budget classification codes.
- Verify historical changes in those codes.
- Retrieve monthly, quarterly, or annual records where available.
- Aggregate municipalities into regions using valid geographical mappings.
- Avoid double-counting consolidated budgets.
- Distinguish declared tax from paid tax.
- Account for tax rate changes.
- Account for exemptions and reporting delays.

Tourism tax revenue must be treated as a fiscal indicator.

It may be used as a model feature or corroborating indicator, but it must not be converted into tourist counts without a validated estimation model.

## B-006 — Integrate historical regional statistics

Priority: P1

Investigate regional statistical offices and archived publications.

Examples:

- `https://od.ukrstat.gov.ua/stat_info/tyrizm/tyrizm1.htm`
- `https://kh.ukrstat.gov.ua/turystychni-potoky-2000-2011rr`
- `https://lg.ukrstat.gov.ua/sinf/turizm/turizm0510_1.php.htm`
- `https://km.ukrstat.gov.ua/ukr/statinf/tur/tp_r.htm`
- `https://www.lv.ukrstat.gov.ua/`
- `https://vn.ukrstat.gov.ua/`

Investigate equivalent sources for every available Ukrainian region.

Possible datasets:

- Tourists served by tour operators.
- Tourists served by travel agencies.
- Domestic tourism.
- Inbound tourism.
- Outbound tourism.
- Historical accommodation arrivals.
- Historical overnight stays.
- Accommodation capacity.

Do not confuse tourists served by companies registered in a region with visitors arriving in that region.

Keep these metrics separate.

## B-007 — Integrate regional tourism offices

Priority: P1

Investigate official tourism offices, municipal authorities, and regional administrations.

Examples:

- `https://lviv.travel/ua/news/c-statystyka`
- `https://lviv.travel/ua/news/yak-zminyvsia-lvivskyi-turyst-statystyka-2024-2025`
- `https://lviv.travel/ua/sustainable-tourism/turyzm-u-lvovi-2025-zvit`

Search for equivalent official reports for:

- Kyiv.
- Odesa.
- Dnipro.
- Kharkiv.
- Vinnytsia.
- Lutsk.
- Uzhhorod.
- Ivano-Frankivsk.
- Other regional tourism destinations.

Investigate:

- Visitor counts.
- Monthly visitation.
- Average length of stay.
- Visitor origin.
- Visitor purpose.
- Surveys.
- Museum attendance.
- Tourism information center activity.
- Tourism card usage.

Municipal data must not be presented as whole-region totals.

Use city-level observations for local analysis, validation, or regional model features where justified.

## B-008 — Investigate mobile mobility data

Priority: P1

Investigate legally accessible aggregated mobility analytics from:

- Kyivstar.
- Vodafone Ukraine.
- lifecell.
- Official tourism offices using mobile operator analytics.
- Regional tourism studies.

Starting point:

`https://kyivstar.ua/business`

Mobile mobility data may help estimate:

- Visitors entering a region.
- Duration of visits.
- Domestic mobility.
- Seasonal visitor flows.
- Visitor origin.

Do not assume these datasets are freely available.

Do not collect or use individual subscriber data.

Only use appropriately aggregated and authorized datasets.

Distinguish visitors, commuters, residents, displaced people, transit passengers, and tourists according to the source methodology.

Implement optional adapters if legitimate access becomes available.

## B-009 — Investigate hotel market analytics

Priority: P1

Investigate:

- HotelMatrix.
- Association of Hotels and Resorts of Ukraine.
- Public hotel market research.
- Official accommodation surveys.

Possible indicators:

- Occupancy.
- Average Daily Rate.
- Revenue per available room.
- Booking activity.
- Average stay duration.
- Available room capacity.

Commercial access must remain optional.

Do not bypass paywalls or use unauthorized scraping.

Use public reports only within permitted reuse terms.

## B-010 — Integrate Google Trends

Priority: P1

Sources:

- `https://trends.google.com/`
- `https://developers.google.com/search/apis/trends`

The official Google Trends API may require early-access approval.

Verify current access availability.

Investigate Ukrainian and English travel-related search queries, including destination-specific terms.

Examples:

- Travel to Lviv.
- Hotels in Odesa.
- Bukovel accommodation.
- Vacation in Zakarpattia.
- Tourism in Ukraine.
- Regional attractions.
- Accommodation booking interest.

Tasks:

- Maintain a documented query dictionary.
- Retrieve historical search interest where supported.
- Align geographic regions.
- Address normalization across different query batches.
- Detect sparse search data.
- Evaluate lead-lag relationships against observed demand.
- Use only features available at the forecast origin.

Search interest is not a tourist count.

## B-011 — Investigate transport and border statistics

Priority: P2

Investigate publicly available data from:

- Ukrainian Railways.
- Ministry of Development transport statistics.
- Transport Data Hub: `https://transport-hub.mindev.gov.ua/`
- State Border Guard Service.
- Official regional transport reports.

Potential indicators:

- Passenger traffic.
- Transport accessibility.
- International crossings.
- Domestic passenger demand.
- Transportation restrictions.

Do not equate passenger counts or border crossings with tourism arrivals.

Treat transport activity as a possible supporting feature.

## B-012 — Integrate economic and environmental factors

Priority: P2

Sources:

- National Bank of Ukraine: `https://bank.gov.ua/`
- Open-Meteo: `https://open-meteo.com/en/docs/historical-weather-api`
- Official Derzhstat economic datasets.

Potential features:

- Inflation.
- Exchange rates.
- Accommodation prices.
- Regional economic activity.
- Temperature.
- Precipitation.
- Snow cover.
- Seasonal weather anomalies.
- Holidays.
- Calendar patterns.

Use weather archives for historical observations.

When backtesting models that depend on future weather, use information that would have been available at the original forecast date, such as archived forecasts or climatological expectations.

## B-013 — Integrate war-related regional context

Priority: P1

Investigate official sources:

- `https://minregion.gov.ua/en/reintegration`
- `https://dp-reintegration.gov.ua/`
- `https://dtm.iom.int/ukraine`

Investigate the officially published historical and current lists of territories affected by hostilities or temporary occupation, including applicable amendments and effective dates.

Use appropriately aggregated regional indicators such as:

- Changes in territorial accessibility.
- Historical regional restrictions.
- Changes in operating accommodation capacity.
- Population displacement estimates.
- Officially documented tourism infrastructure restrictions.
- Historical air raid statistics if reliable and legally accessible.

Do not implement real-time military tracking.

Do not predict military operations.

Do not create a tourism safety certification or guarantee.

Use war-related data to contextualize demand and evaluate historical structural changes.

---

# EPIC C — MULTI-SOURCE DATA PLATFORM

## C-001 — Create a source registry

Priority: P0

For every source, store:

- Provider.
- Dataset identifier.
- Official URL.
- Metric definition.
- Unit.
- Geographic coverage.
- Temporal granularity.
- Historical coverage.
- Latest available period.
- Publication timestamp.
- Ingestion timestamp.
- Licensing status.
- Methodological limitations.
- Source checksum where applicable.
- Upstream lineage.

Create a human-readable source catalog.

Keep technical details out of the primary dashboard.

## C-002 — Create a unified regional data model

Priority: P0

Support standardized regional identifiers for:

- All 24 oblasts.
- Autonomous Republic of Crimea.
- Kyiv city.
- Sevastopol city.
- Ukraine national aggregates.

Keep city-level, community-level, regional-level, and national-level data separate.

Maintain source-specific geographic coverage.

Support:

- Monthly observations.
- Quarterly observations.
- Annual observations.
- Irregular observations.
- Missing records.
- Suppressed records.
- Partial geographic coverage.

Do not fabricate lower-granularity observations from higher-granularity aggregates.

## C-003 — Implement source quality validation

Priority: P0

Validate:

- Units.
- Periods.
- Source coverage.
- Duplicate records.
- Cumulative records.
- Geographical identifiers.
- Missing values.
- Invalid negative values.
- Source revisions.
- Methodological changes.
- Conflicting sources.

Do not automatically average conflicting sources.

Select the appropriate source according to metric definition, coverage, methodology, and intended analytical purpose.

## C-004 — Implement data availability and quality indicators

Priority: P1

For each region and target metric, determine:

- Available historical coverage.
- Latest observed period.
- Number of valid observations.
- Missing periods.
- Temporal resolution.
- Whether geographic coverage changed.
- Whether recent observations are available.
- Whether a nowcast is supported.
- Whether a forecast is supported.

Use these results to determine actual application capabilities.

Do not display invented confidence percentages.

---

# EPIC D — REAL TOURISM FLOW ESTIMATION

## D-001 — Define the analytical target

Priority: P0

The product goal is to estimate regional tourist inflow.

However, available datasets measure different phenomena.

Establish separate target metrics:

- Recorded accommodation arrivals.
- Recorded overnight stays.
- Taxable accommodation nights.
- Estimated visitor trips, where defensible.
- Estimated recreational tourist trips, where defensible.
- Regional tourism activity index.
- Supporting economic and mobility indicators.

Do not present all these metrics as interchangeable.

The primary user-facing metric should be the closest defensible measure of incoming visitor demand.

If comprehensive unique tourist counts are unavailable, clearly display the narrower measure rather than inventing comprehensive counts.

## D-002 — Implement multi-source estimation

Priority: P1

Investigate whether observed arrivals can be estimated from additional data sources.

For example, overnight stays may support an arrival estimate if compatible regional average length-of-stay observations exist.

A possible relationship is:

`EstimatedAccommodationArrivals = ComparableOvernightStays / EstimatedAverageLengthOfStay`

This relationship is valid only when numerator and denominator describe compatible populations, periods, and coverage.

Requirements:

- Estimate conversion parameters from observed overlapping data.
- Prefer region-specific parameters when data is sufficient.
- Account for changes over time.
- Preserve estimation uncertainty.
- Validate estimates against independent observed arrivals.
- Clearly label estimated values.
- Never use arbitrary universal conversion coefficients.
- Never assume one arrival represents one unique tourist.
- Do not inflate legal-entity statistics to all accommodation providers without validated coverage adjustments.

Investigate pooled regional estimation models when sufficient data exists.

If conversion cannot be justified, retain overnight stays as the primary available metric.

## D-003 — Implement mixed-frequency modeling

Priority: P1

The project currently has annual regional observations and monthly national observations.

Additional sources may provide quarterly regional observations.

Investigate statistically defensible approaches such as:

- Quarterly regional forecasting.
- Annual regional forecasting.
- Mixed-frequency regression.
- Temporal disaggregation constrained by observed aggregate totals.
- Denton or Chow-Lin methods where justified.
- Pooled regional models.
- State-space models.

A monthly regional estimate may be produced only if its estimation methodology is documented and validated.

Monthly estimates must:

- Be labeled ESTIMATED.
- Respect applicable aggregate constraints.
- Include uncertainty where defensible.
- Never appear as observed monthly statistics.

Do not distribute annual totals using a universal seasonal template.

Do not assign national monthly seasonality identically to every region.

If monthly regional estimates are not defensible, automatically use quarterly or annual resolution.

## D-004 — Implement historical, current, and future demand

Priority: P0

Provide three distinct analytical concepts:

### Historical demand

Published observations for completed periods.

### Current demand

The latest observed period or a separately labeled nowcast for completed but unpublished periods.

### Future demand

Forecasted values for periods after the forecast origin.

The system must explicitly communicate:

- What is known.
- What is estimated.
- What is forecasted.
- What remains unknown.

Do not describe a two-year-old observation as current demand.

Do not describe an unpublished estimate as a live tourist counter.

---

# EPIC E — FORECASTING ENGINE

## E-001 — Implement baseline forecasts

Priority: P0

Implement appropriate models:

- Last observed value.
- Naive.
- Seasonal Naive.
- Drift.
- Seasonal historical average where justified.

Evaluate these baselines before introducing complex models.

## E-002 — Implement statistical forecasting

Priority: P1

Evaluate:

- ETS.
- Holt-Winters.
- SARIMA.
- SARIMAX.
- Damped trend.
- Regularized regression.
- Other models appropriate for the available temporal resolution.

Select the simplest defensible model.

Do not fit monthly seasonal models to insufficient annual data.

## E-003 — Implement pooled regional ML forecasting

Priority: P1

Evaluate CatBoost or LightGBM using combined regional datasets.

Potential features:

- Region.
- Historical lag values.
- Rolling statistics.
- Seasonal variables.
- Accommodation capacity.
- Taxable overnight stays.
- Tourism tax revenue.
- Google Trends.
- Economic variables.
- Weather.
- Historical accessibility.
- Structural break indicators.

Account for different regional scales and coverage.

Use lagged or otherwise forecast-available features.

Evaluate whether pooled learning improves forecasts in regions with sparse observations.

Do not use ML where available training data is insufficient.

## E-004 — Handle war and structural changes

Priority: P0

Explicitly investigate:

- War-related disruption beginning in 2014.
- Methodological changes in 2018.
- COVID-19 disruption.
- Full-scale invasion beginning February 24, 2022.
- Changes in accommodation capacity and accessibility.
- Changes in population mobility.
- Regional recovery or deterioration supported by observations.

Evaluate:

- Intervention variables.
- Structural breaks.
- Region-specific effects.
- Regime-aware forecasting.
- Recent comparable training periods.
- External factors.

Do not hardcode assumptions such as:

- Donetsk must receive exactly 10% of its historical tourists.
- Western regions must always grow.
- Every eastern region must decline equally.
- Tourism must automatically recover after a specific year.

Allow observed data to determine the model behavior.

If wartime coverage is insufficient, return a limitation rather than unsupported extrapolation.

## E-005 — Implement rigorous backtesting

Priority: P0

Use rolling-origin chronological evaluation.

Compare candidate models against identical baselines and evaluation windows.

Calculate appropriate metrics:

- MAE.
- RMSE.
- MASE.
- WAPE.
- Forecast bias.
- Prediction interval coverage.

Evaluate independently for:

- Each region.
- Each supported metric.
- Each temporal resolution.
- Each forecast horizon.
- Stable periods.
- Structural disruption periods.

Prevent temporal leakage.

Avoid arbitrary minimum sample requirements. Define model-specific eligibility rules based on available history, model complexity, validation feasibility, and forecast horizon.

Prefer the baseline when advanced models fail to improve validated performance.

## E-006 — Implement forecast uncertainty

Priority: P1

Generate prediction intervals using validated methods appropriate to the selected model.

Where possible, support 80% and 95% prediction intervals.

Communicate:

- Point prediction.
- Lower prediction bound.
- Upper prediction bound.
- Interval level.
- Model evaluation limitations.

Prediction intervals must not be presented as guaranteed ranges.

Do not display artificially narrow intervals in poorly observed regions.

## E-007 — Implement nowcasting

Priority: P1

Estimate completed but unpublished periods when recent supporting indicators provide sufficient predictive information.

Potential nowcasting inputs:

- Recent tax data.
- Recent accommodation activity.
- Search trends.
- Mobility indicators.
- Other timely validated observations.

Replace estimates with actual observations after publication.

Keep historical versions for reproducibility.

If nowcasting cannot be validated, show the latest observed period instead.

## E-008 — Implement scenario forecasting

Priority: P2

Support:

- Baseline scenario.
- Improved conditions scenario.
- Deteriorating conditions scenario.

Use measurable scenario assumptions related to demand, accessibility, accommodation capacity, or economic conditions.

Do not assign probabilities to military outcomes.

Do not generate scenarios by arbitrarily multiplying final forecast values.

Clearly distinguish conditional scenarios from statistical prediction intervals.

---

# EPIC F — UI/UX DESIGN SYSTEM

## F-001 — Redesign the visual foundation

Priority: P0

Create a clean, modern analytical dashboard inspired by the original screenshot.

Design direction:

- Light neutral background.
- White analytical cards.
- Subtle cool-gray borders.
- Blue primary accent.
- Amber forecast accent.
- Neutral gray estimated-data accent.
- Professional typography.
- Clear numerical hierarchy.
- Compact spacing.
- Limited decorative elements.
- Consistent border radii.
- Minimal shadows.

Suggested initial design tokens:

- Background: `#F5F7FB`
- Surface: `#FFFFFF`
- Primary: `#2563EB`
- Primary hover: `#1D4ED8`
- Main text: `#172033`
- Secondary text: `#64748B`
- Border: `#E2E8F0`
- Observed data: `#2563EB`
- Estimated data: `#64748B`
- Forecast: `#D97706`
- Positive: `#15803D`
- Negative: `#DC2626`

Adjust these tokens if needed for existing branding and accessibility.

Use approximately:

- 8px spacing grid.
- 8–12px card radius.
- 16–24px internal card padding.
- 14px standard body text.
- 12px secondary metadata.
- 24–32px KPI values.
- Tabular numerals for quantitative values.

Do not create a generic oversized SaaS landing page.

This is a data-intensive analytical application.

## F-002 — Redesign navigation and information architecture

Priority: P1

Provide a compact application navigation structure:

- Огляд
- Регіони
- Прогнозування
- Порівняння
- Звіти
- Джерела даних

Adapt this structure to existing routes where practical.

Do not create unnecessary pages if the same experience can be provided through well-organized existing routes.

Use progressive disclosure.

Primary navigation should focus on insights.

Technical methodology and data source details belong in dedicated secondary views.

## F-003 — Create a unified filter toolbar

Priority: P0

Follow the compact filter layout from the original dashboard.

Include:

- Region selector.
- Metric selector.
- Period selector.
- Temporal resolution selector.
- Forecast horizon selector.
- Reset filters.
- Refresh action where appropriate.

Recommended quick periods:

- Last 12 months.
- Last 3 years.
- All available history.
- Custom period.

Only offer temporal resolutions supported by the selected dataset or validated estimates.

Synchronize filter state with URL query parameters where practical.

Keep filters consistent across:

- KPI cards.
- Interactive map.
- Historical chart.
- Forecast chart.
- Comparison views.
- Reports.

Avoid overlapping controls, unnecessary refresh requests, and layout shifts.

---

# EPIC G — INTERACTIVE MAP OF UKRAINE

## G-001 — Obtain and validate map geometry

Priority: P0

Use a legitimate administrative boundary dataset.

Investigate:

- OCHA / Humanitarian Data Exchange.
- Ukraine Common Operational Datasets for Administrative Boundaries.
- geoBoundaries.
- Other appropriately licensed official or recognized geographical datasets.

Starting point:

`https://data.humdata.org/`

The map must display Ukraine within its internationally recognized borders.

Include Crimea and Sevastopol as parts of Ukraine.

Support all 27 first-level administrative entities, including Kyiv city as distinct from Kyiv oblast.

Do not omit regions because data is unavailable.

Tasks:

- Verify source licensing.
- Obtain GeoJSON or TopoJSON.
- Validate administrative boundaries.
- Simplify geometry where appropriate.
- Preserve region topology.
- Map geographic identifiers to backend region IDs.
- Store a versioned local map asset.
- Avoid unnecessary dependence on external map tile services.

## G-002 — Implement an interactive choropleth map

Priority: P0

Use a lightweight React-compatible solution.

Prefer SVG with `d3-geo`, `react-simple-maps`, or an existing compatible chart/map library.

Do not introduce a heavy map SDK if a static administrative choropleth is sufficient.

Each region must support:

- Hover.
- Click.
- Keyboard focus.
- Keyboard selection.
- Accessible region name.
- Selected state.
- Tooltip.
- Data availability state.

When a user selects an oblast:

- Update the global selected region.
- Update KPI cards.
- Update historical data.
- Update current demand estimates.
- Update forecasts.
- Update seasonal analytics.
- Update the regional information panel.
- Update report context.
- Update the URL where applicable.

Selection must work without a full page reload.

## G-003 — Implement map visualization modes

Priority: P1

Provide selectable modes:

- Latest observed demand.
- Current estimated demand, when available.
- Forecasted demand.
- Year-over-year change.
- Tourism activity index.
- Data availability.

The map must have:

- Clear legend.
- Metric label.
- Units.
- Selected period.
- Appropriate color scale.

Use a sequential blue scale for absolute demand.

Use an appropriate diverging scale for percentage changes.

Use distinct neutral or hatched styling for unavailable data.

Never represent missing observations as zero tourism activity.

Do not use a red-colored tourism demand map as a substitute for a security map.

## G-004 — Implement regional map tooltips

Priority: P1

On hover or focus, display:

- Region name.
- Selected metric.
- Value where available.
- Measurement period.
- Year-over-year change where comparable.
- Data status.
- Whether the value is observed, estimated, or forecasted.

On mobile, tapping a region should display its information without relying on hover.

## G-005 — Implement region summary panel

Priority: P0

Place a regional summary panel beside the map on desktop and below the map on smaller screens.

Display:

- Selected region.
- Latest observed demand.
- Current estimated demand, if available.
- Future forecast summary, if available.
- Recent change.
- Expected peak period.
- Relevant data limitations.
- Latest observation date.

Include:

- Reset to Ukraine overview.
- Open detailed regional analysis.
- Add to comparison.

Handle Kyiv city and other geographically small entities through accessible selection controls.

The map and region dropdown must always remain synchronized.

---

# EPIC H — MAIN DASHBOARD REDESIGN

## H-001 — Build the primary dashboard layout

Priority: P0

Desktop layout:

1. Compact application header.
2. Page title and current data status.
3. Horizontal filter toolbar.
4. Primary KPI cards.
5. Interactive Ukraine map and selected-region summary.
6. Main historical, nowcast, and forecast chart.
7. Seasonal demand analysis and key explanatory indicators.
8. Regional comparison or ranking.
9. Compact methodology and source disclosure.

The dashboard must remain understandable at a glance.

Do not turn it into a long collection of unrelated charts.

The primary historical and forecast chart must remain prominent, as in the original design.

## H-002 — Redesign KPI cards

Priority: P0

Provide four primary cards:

### Historical demand

Total recorded demand for the selected historical period.

### Current demand

Latest observed value or explicitly labeled nowcast.

### Expected future demand

Total expected demand over the selected forecast horizon, where supported.

### Expected change

Forecasted change relative to an appropriate comparable historical period.

Every card must show:

- Metric.
- Unit.
- Applicable period.
- Observation or forecast status.
- Comparable baseline where relevant.

Do not use misleading generic labels such as "tourists" when the actual metric is accommodation nights.

Provide peak and lowest-demand periods in a secondary forecast summary or compact additional indicators.

Only calculate peaks and lowest periods from the intended future forecast horizon.

Do not include past dates in future peak summaries.

Do not display December 2026 as a completed historical month when the month is still incomplete.

## H-003 — Build the main tourism demand chart

Priority: P0

Create a clean, full-width time-series chart inspired by the original screenshot.

Chart series:

- Observed historical demand: solid blue.
- Estimated historical or current demand: dashed gray.
- Forecasted demand: dashed amber.
- Prediction interval: translucent amber area.

Include:

- Historical period.
- Current estimation period where applicable.
- Forecast origin.
- Future forecast horizon.
- Clear legend.
- Interactive tooltips.
- Appropriate y-axis units.
- Chronological x-axis.
- Missing data gaps.
- Expand action.
- Export action.
- Accessible textual summary.

The chart must not use the same visual treatment for observed and estimated data.

The forecast line may be visually connected to the last available point without modifying the forecast itself.

Remove artificial frontend scaling.

Do not make the first forecast value equal to the final observation unless the model independently predicts that value.

Do not use smoothing that produces impossible negative demand or misleading extrema.

## H-004 — Correct chart date handling

Priority: P0

Resolve historical date range and forecast horizon independently.

Requirements:

- Historical points must retain actual observation dates.
- Historical filters must not silently alter the forecast magnitude.
- Forecasting from a past origin must be labeled as a historical-origin forecast or backtest.
- Default future forecasts must use the current applicable forecast origin.
- Nowcasting must cover unpublished completed periods separately.
- Forecast peak calculations must use the correct selected forecast window.
- Axis labels must reflect actual temporal resolution.
- Year, quarter, and month labels must remain unambiguous.

Use Ukrainian date formatting.

Add regression tests for misleading dates previously shown in KPI cards and chart labels.

## H-005 — Build seasonal demand analytics

Priority: P1

Provide a compact seasonal chart.

Possible visualizations:

- Average observed monthly activity.
- Quarterly seasonal demand.
- Region-specific seasonal profiles.
- Year-by-month heatmap.

Only display monthly seasonality where supported by appropriate observations or clearly labeled estimates.

Do not manufacture monthly seasonality for annual-only regions.

Highlight observed peak periods and expected future peak periods separately.

## H-006 — Build demand drivers and regional context

Priority: P1

Create a compact panel explaining relevant factors.

Potential information:

- Historical demand trend.
- Seasonal patterns.
- Search interest.
- Accommodation capacity.
- Economic changes.
- Regional accessibility.
- Changes in tourism-related infrastructure.

Where a validated ML model supports explainability, consider:

- Feature importance.
- SHAP values.
- Permutation importance.
- Local prediction explanations.

Do not present model feature importance as causal proof.

If a factor was not actually included in the forecast, do not claim that it influenced the prediction.

## H-007 — Build actionable analytical insights

Priority: P1

Generate concise, deterministic insights from validated backend results.

Examples:

- Demand increased compared with the same quarter of the previous year.
- The strongest observed period was the third quarter.
- The forecast suggests lower demand during the selected future period.
- Current regional estimates have substantial uncertainty because recent observations are unavailable.

Every statement must be supported by actual calculations.

Do not use generic AI-generated recommendations disconnected from data.

Do not guarantee business outcomes or travel safety.

---

# EPIC I — REGIONAL ANALYSIS AND COMPARISON

## I-001 — Build regional detail views

Priority: P1

Provide a consistent regional analysis page or view.

Include:

- Regional overview.
- Historical activity.
- Current demand.
- Future forecast.
- Regional seasonality.
- Available supporting indicators.
- Relevant structural changes.
- Source coverage.
- Forecast limitations.
- Export actions.

The regional view must focus on analytical insights rather than raw data tables.

## I-002 — Build regional comparison

Priority: P1

Allow users to select multiple regions.

Support:

- Comparable absolute demand.
- Year-over-year change.
- Normalized activity indices.
- Historical trajectories.
- Forecast trajectories.
- Scenario comparison.
- Data coverage comparison.

Use consistent periods and units.

Warn users when selected datasets are incompatible.

Do not combine city-level and oblast-level values into an apparently equivalent ranking.

## I-003 — Build regional rankings

Priority: P2

Provide compact rankings for:

- Highest observed demand.
- Highest comparable growth.
- Largest expected demand where forecasts are available.
- Strongest seasonal variation.

Support descending and ascending sorting.

Unknown values must not rank as zero.

Display the selected period and target metric.

---

# EPIC J — UX STATES AND RESPONSIVENESS

## J-001 — Implement loading states

Priority: P1

Use stable skeleton layouts.

Avoid:

- Full-page blank loading.
- Large layout shifts.
- Flickering charts.
- Stale data displayed under newly selected region names.

Preserve relevant filter state during data loading.

## J-002 — Implement empty and insufficient-data states

Priority: P0

Create purposeful empty states.

Example:

"Для цієї області недостатньо актуальних спостережень для надійного прогнозу."

Show:

- Available historical information.
- Missing data explanation.
- Alternative verified metrics where available.
- Supported temporal resolution.
- Source information.

Never replace these states with fabricated charts.

## J-003 — Implement error handling

Priority: P1

Handle:

- Data service unavailable.
- Forecast service unavailable.
- Source ingestion failures.
- Invalid filter combinations.
- Unsupported metric.
- Network errors.
- Timeouts.

Provide meaningful recovery actions.

Preserve previously loaded verified information when appropriate, while clearly indicating staleness.

## J-004 — Implement responsive layouts

Priority: P1

Verify at minimum:

- 1920px desktop.
- 1440px desktop.
- 1280px laptop.
- 1024px tablet.
- 768px tablet.
- 390px mobile.
- 360px mobile.

Requirements:

- No horizontal page overflow.
- Readable chart axes.
- Responsive KPI cards.
- Usable map selection.
- Accessible region dropdown.
- Compact filters.
- Clear information hierarchy.
- No overlapping elements.
- No clipped tooltips.

Avoid forcing desktop tables into narrow mobile screens.

## J-005 — Improve accessibility

Priority: P1

Target WCAG 2.2 AA where applicable.

Implement:

- Keyboard navigation.
- Visible focus states.
- Accessible interactive map regions.
- Accessible labels.
- Sufficient color contrast.
- Screen-reader-compatible controls.
- Non-color-only distinctions between data states.
- Accessible chart summaries.
- Appropriate reduced-motion behavior.

---

# EPIC K — BACKEND AND API

## K-001 — Establish authoritative analytics contracts

Priority: P0

Reuse and extend existing API contracts where appropriate.

Support:

- Regional overview.
- Historical series.
- Nowcast series.
- Forecast series.
- Scenario forecasts.
- Regional map values.
- Regional comparisons.
- Data availability.
- Source metadata.
- Report generation.

All analytical calculations must originate from authoritative backend logic.

Avoid duplicate calculations across frontend components.

## K-002 — Integrate the forecasting service

Priority: P0

Use the existing Python forecasting service where practical.

Ensure the dashboard calls the actual validated forecasting pipeline.

Remove obsolete or unused production forecasting paths when safe.

Implement:

- Typed requests and responses.
- Model versioning.
- Dataset versioning.
- Forecast run identifiers.
- Input validation.
- Health checks.
- Error handling.
- Reasonable timeouts.
- Reproducible training and evaluation.

Do not retain a synthetic fallback if the forecasting service fails.

## K-003 — Optimize performance

Priority: P1

Implement reasonable caching for:

- Regional summaries.
- Map values.
- Historical observations.
- Forecast results.
- Source metadata.

Invalidate caches when source datasets or model versions change.

Avoid recalculating every regional forecast on every map interaction.

Use request cancellation or equivalent stale-response handling during rapid region switching.

Ensure slow network requests cannot overwrite a newer region selection.

---

# EPIC L — REPORTS AND DATA TRANSPARENCY

## L-001 — Redesign reports

Priority: P1

Update CSV and existing PDF export functionality.

Include:

- Region.
- Metric definition.
- Units.
- Historical period.
- Current estimation period.
- Future forecast horizon.
- Observation status.
- Prediction bounds.
- Model version.
- Source attribution.
- Relevant limitations.
- Forecast origin.
- Generation date.

Reports must reconcile exactly with dashboard values before formatting and rounding.

## L-002 — Build a dedicated data sources page

Priority: P2

Create a concise data catalog containing:

- Integrated sources.
- Available periods.
- Geographical coverage.
- Metric definitions.
- Latest update.
- Access method.
- Known limitations.
- Data quality findings.

This page may include technical tables.

The main dashboard must not resemble this page.

## L-003 — Build model methodology disclosure

Priority: P2

Provide an accessible explanation of:

- Selected model.
- Why the model was selected.
- Historical validation.
- Baseline comparison.
- External factors used.
- Prediction intervals.
- Known limitations.

Use progressive disclosure.

Ordinary users must not be required to understand MASE, SARIMAX, or CatBoost to interpret the dashboard.

---

# EPIC M — TESTING AND VISUAL QUALITY ASSURANCE

## M-001 — Data integrity tests

Priority: P0

Test:

- No synthetic production observations.
- Correct metric units.
- Correct source provenance.
- Missing-value behavior.
- Cumulative-data normalization.
- Geographical mappings.
- Source deduplication.
- Annual and monthly separation.
- Quarterly aggregation.
- Methodological breaks.
- Source revision handling.

## M-002 — Forecast tests

Priority: P0

Test:

- Chronological validation.
- No temporal leakage.
- Reproducibility.
- Model selection.
- Non-negative count forecasts.
- Valid prediction intervals.
- Insufficient-data behavior.
- Correct forecast dates.
- Correct forecast horizon.
- Correct peak and lowest-period calculations.
- No frontend numerical transformations.

## M-003 — Interactive map tests

Priority: P0

Test:

- Every supported region can be selected.
- Region clicks update the dashboard.
- Dropdown selection updates the map.
- Kyiv city and Kyiv oblast remain distinct.
- Crimea remains part of Ukraine.
- Missing data regions are visually distinguishable.
- Map legends match the selected metric.
- Keyboard navigation works.
- Rapid region changes do not display stale responses.
- Mobile interactions work.

## M-004 — End-to-end application tests

Priority: P0

Use the project's existing E2E framework or Playwright if appropriate.

Test complete workflows:

1. Open the national dashboard.
2. Select Lviv oblast on the map.
3. Review historical and current demand.
4. Change forecast horizon.
5. Change metric.
6. Select Odesa oblast.
7. Open Donetsk oblast.
8. Verify insufficient-data behavior where applicable.
9. Compare multiple regions.
10. Export a report.
11. Verify report values against API and dashboard values.
12. Test mobile layouts.

## M-005 — Visual QA

Priority: P0

Run the application and inspect actual rendered pages.

Capture screenshots at desktop, tablet, and mobile resolutions.

Inspect:

- Alignment.
- Spacing.
- Typography.
- Visual hierarchy.
- Color consistency.
- KPI formatting.
- Map geometry.
- Chart readability.
- Tooltips.
- Filter interactions.
- Empty states.
- Loading states.
- Navigation consistency.

Do not rely exclusively on unit tests or source-code inspection for UI quality.

Fix all significant visual defects discovered during review.

Compare the new dashboard against the original reference screenshot.

The result should retain the clarity and compactness of the old design while providing a substantially more professional experience.

---

# EPIC N — REGIONAL VALIDATION

## N-001 — Validate the six previously problematic regions

Priority: P0

Generate fresh analytical results for:

- Lviv oblast.
- Odesa oblast.
- Donetsk oblast.
- Dnipropetrovsk oblast.
- Vinnytsia oblast.
- Volyn oblast.

For each region, document:

- Available data sources.
- Latest observations.
- Historical coverage.
- Selected primary demand metric.
- Observed values.
- Estimated values, where available.
- Forecast values, where supported.
- Selected forecast model.
- Validation results.
- Structural break treatment.
- War-related context.
- Remaining limitations.

Investigate suspicious forecast similarities.

Do not reject similarities merely because curves correlate.

Determine whether they arise from actual observed seasonality, shared national factors, model limitations, or an implementation defect.

## N-002 — Validate national aggregation

Priority: P0

Ensure national summaries do not accidentally:

- Double-count regional and national observations.
- Count Kyiv city inside Kyiv oblast.
- Treat missing regions as zero.
- Mix incompatible source populations.
- Sum incompatible metrics.
- Sum city observations and region observations.
- Present partial national coverage as complete coverage.

If national aggregates and summed regional observations differ because of source coverage, explain and preserve that distinction.

---

# 4. IMPLEMENTATION ORDER

Execute the tasks in dependency-aware waves.

## Wave 1 — Integrity and foundation

- A-001
- A-002
- B-001
- B-002
- B-003
- B-004
- B-005
- C-001
- C-002
- C-003
- D-001
- F-001
- K-001

## Wave 2 — Core product functionality

- G-001
- G-002
- G-005
- F-003
- H-001
- H-002
- H-003
- H-004
- D-004
- E-001
- E-004
- E-005
- K-002
- J-002

## Wave 3 — Data expansion and forecasting

- Remaining B-series source integrations.
- C-004
- D-002
- D-003
- E-002
- E-003
- E-006
- E-007
- E-008

## Wave 4 — Complete product experience

- F-002
- G-003
- G-004
- H-005
- H-006
- H-007
- I-series tasks.
- J-series tasks.
- K-003
- L-series tasks.

## Wave 5 — Verification

- All M-series tasks.
- All N-series tasks.
- Final regression fixes.
- Documentation.
- Production build verification.
- Final visual review.

Parallelize independent work if an appropriate execution environment is available.

Do not parallelize incompatible changes to shared files without coordination.

---

# 5. FINAL ACCEPTANCE CRITERIA

The implementation is accepted only when:

- The dashboard looks like a professional tourism intelligence product.
- The visual design retains the compact clarity of the original dashboard.
- The primary page is not a raw government statistics table.
- Ukraine is displayed through an accurate interactive administrative map.
- Clicking a region updates the complete analytical context.
- Every region has a meaningful supported state.
- Historical, current, and future demand are clearly distinguishable.
- Numerical forecasts are based on verified observations and validated methods.
- Multiple additional data sources have been investigated and integrated wherever accessible.
- The system prioritizes regional forecasting rather than relying only on national monthly patterns.
- Estimated visitor counts are presented only where the estimation methodology is defensible.
- War-related disruptions and methodological changes are accounted for.
- Missing and occupied territories are not treated as zero demand.
- Model evaluation results are reproducible.
- Forecast uncertainty is visible.
- Charts and KPI cards use correct periods and units.
- Reports reconcile with backend and dashboard results.
- The frontend never artificially modifies forecast values.
- All important automated tests pass.
- The application builds and runs.
- Desktop and mobile interfaces have been visually inspected.
- Remaining blockers are documented honestly.

---

# 6. FINAL DELIVERABLES

Produce:

- Working application.
- Database migrations.
- Real-data ingestion implementations.
- Source registry.
- Data coverage matrix.
- Validated forecasting implementation.
- Interactive Ukraine map.
- Redesigned dashboard.
- Regional comparison experience.
- Updated reports.
- Automated regression tests.
- Before-and-after screenshots.
- Updated development documentation.
- `TASKS.md`.
- `DATA_SOURCES.md`.
- `DATA_COVERAGE.md`.
- `FORECAST_METHODOLOGY.md`.
- `IMPLEMENTATION_REPORT.md`.

The final implementation report must include actual evidence:

- Sources successfully accessed.
- Sources that could not be accessed.
- Number of imported observations.
- Regional and temporal coverage.
- Actual forecasting evaluation results.
- Baseline comparison results.
- Screenshots.
- Test results.
- Build results.
- Remaining methodological limitations.
- Remaining technical blockers.
- Relevant Git commits.

Do not claim unavailable datasets were integrated.

Do not claim successful tests that were not executed.

Do not claim accurate tourist counts where only proxy indicators are available.

---

# 7. EXECUTE NOW

Codex, begin by inspecting the current repository, existing audit, current application, already integrated datasets, and latest implementation changes.

Create the task checklist and execute the implementation waves.

Prioritize data integrity, the interactive Ukraine map, the complete dashboard redesign, and defensible regional forecasting.

Use the original dashboard screenshot as the visual reference.

Run the application throughout development. Inspect the actual rendered UI, test the map interactions, verify the analytical results, and fix discovered defects.

Do not stop after creating the plan.

Do not stop after redesigning the frontend.

Do not stop after importing government tables.

Continue through the implementation, integration, testing, visual QA, and documentation stages.

If a data source is unavailable, document the limitation and continue with independent work.

Deliver a functional, verified tourism intelligence application, not a statistical data browser or a visually polished simulation.