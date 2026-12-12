# Chart UI correction — 12 December 2026

The apparent broken charts had two causes: sparse 2000–2010 hotel archives expanded the default timeline, and observed/estimated/forecast series used different keys, leaving isolated prediction points.

The dashboard and comparison now open on the modern reporting series. The source registry supplies the start date; no hardcoded cutoff or invented observations were added. The period selector keeps the full archive as an explicit option; custom date filters retain priority. This view filter also scopes the backend run and exports, while the backend model still trains on its authorized complete comparable input.

Dashed reference segments join the exact final observation, estimate and forecast endpoints. They are visual connections, not intermediate predictions. Real missing historical values remain gaps; they are never joined by an observed line. Gray bands and period captions identify missing observations/publication gaps. Main and multifactor charts use the same helper. Comparison also has an explicit archive checkbox, complete calendar positions, Ukrainian axis labels and forecast transitions.

`frontend/src/lib/demandChart.spec.ts` verifies endpoint precision, immutability, zero handling and the absence of invented historical connections. All 16 frontend tests passed; lint, typecheck and production build passed. Backend numerical logic was not modified.

Actual Zen review: modern/archived annual charts, all six metric switches with KPI values checked against authoritative saved API results, multifactor transitions, comparison and widths 1440/1024/768/390/360 without page overflow. Screenshots were visually inspected. Evidence: `checks.json`, `zen.log`, `frontend-tests.log`, `lint.log`, `typecheck.log`, `build.log` and PNGs in this folder.
