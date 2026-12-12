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