# Data availability audit — 2026-12-11

## Integrated source

State Statistics Service, [dataset catalogue](https://stat.gov.ua/uk/datasets/kolektyvni-zasoby-rozmishchennya), [API documentation](https://stat.gov.ua/uk/development-api/), [worked SDMX examples](https://stat.gov.ua/uk/node/5823).

Dataset: SSSU:DF_COLLECTIVE_ACCOM_FACILITIES(8.0.0). Exact endpoints, hashes, retrieval timestamps and primary bytes are in `data/raw/*.metadata.json`. The successful HTTP GETs returned CSV. No login or key used. Public access verified; dataset-specific reuse license has not been confirmed; preserve full attribution.

| Dimension | Verified coverage |
|---|---|
| Annual | 2015–2025, Ukraine and 27 administrative regions (including explicit missing/suppressed records); not all cells observed |
| Monthly | 2026 Jan–Sep; Ukraine total only; regional monthly observations absent |
| Quarterly | No quarterly observations retrieved; do not manufacture them from annual values |
| Target population | Legal entities and separate units only; `_LEGAL` indicators and total `_T/_T` breakdown |
| Metrics | Overnight stays, guest arrival events, operating establishments, bed places, rooms; all counts, SDMX unit 1750 and scale 0 in this release |
| Publication | Dataset UPDATED 25.11.2026; NEXT_UPDATE 25.12.2026 in retrieved data; annual and new monthly publication schedules differ |
| Status | Empty numeric cells stay MISSING; flag c SUPPRESSED; explicit numeric zero stays OBSERVED; flag 0 is documented no phenomenon; n is censored and is not assumed zero |
| Regional universe | Coverage exclusions for occupied territories; from 2022 also some combat-affected territories; never interpret missing Crimea/Donetsk etc. as zero |

The broader annual response contains 1,650 rows including entrepreneur and total series. The selected legal-entity universe contains 1,540 annual records (28 × 5 × 11) and 45 national monthly records, 1,585 total. Entrepreneur/overall national totals are deliberately not mixed with regional legal-entity totals. The long-form status/coverage matrix is `docs/data-coverage.csv`.

## Methodology evidence and conflicts

The catalogue links an updated 2025 methodology and archives. The downloaded January 2025 quality report (`data/raw/quality.docx`) describes legal entities at regional level and sole proprietors nationally, a break from 2018, and a former suspension of publication from 2021. The live November 2026 SDMX release now contains 2021–2025 observations. Therefore the older statement must not be used as a permanent blanket mask. Its historical context is retained, not silently preferred over the current data.

Source notes explicitly state monthly collection begins January 2026. This does not imply monthly regional data are published: the retrieved monthly response has national records only. Historical annual data must not be divided into invented months.

## Other investigated sources and decisions

| Source / official URL | Availability and access | Coverage / units / limitations | Integration decision |
|---|---|---|---|
| [DART statistics](https://tourism.gov.ua/statistic) | Public page verified; survey reports and methodology linked as PDF/Drive documents | Survey snapshots, respondent populations and survey dates vary; not a continuous census of regional arrivals | Registry research only. Not a substitute for regional count targets |
| [DART tourism tax publication](https://www.tourism.gov.ua/blog/za-lito-miscevi-byudzheti-otrimali-91-7-mln-grn-turistichnogo-zboru) | Public article verified, 2025 cumulative/summer comparisons | Nominal hryvnia tax revenue, selected regions/cities; cumulative intervals, changing tax rates and exemptions; not counts of tourists | Not imported into overnight stays. A full non-overlapping, comparable series and rate metadata are required |
| [State Tax Service regional publication](https://tax.gov.ua/media-tsentr/regionalni-novini/916027.html) | Public Odesa H1 2025 tax report found | Regional revenue, nominal UAH, irregular press publication; not monthly tourism volume | Separate future metric only; no count conversion |
| [NBU official API guide](https://bank.gov.ua/admin_uploads/article/Instr_API_KURS_VAL.pdf) | Public official instructions verified | Daily national official exchange rate; not regional tourism; future values cannot be used in hindcasts | Not added to sparse annual target models without a validated gain and release alignment |
| Regional statistics offices / archive | Official central catalogue links archives and regional methodology; current SDMX totals already provide a consistent regional source | Archive XLS/XLSX layouts require explicit mapping and version/coverage checks | Manual mapped-table adapter provided. Arbitrary spreadsheets are not guessed into production |
| [Ukrainian open data portal](https://data.gov.ua/) | No specific usable continuous regional demand dataset verified during this implementation | Unknown dataset coverage/license until a concrete dataset is reviewed | No invented dataset or assumed endpoint |
| Hotel Matrix | No credentials, subscription or data redistribution authorization provided | Commercial panel selection bias and coverage need verification | Unavailable; no scraping or invented observations |
| Google Trends | No comparable regional anchored export acquired | Relative search index; separately retrieved series have different normalizations | Not used as tourist counts or unvalidated regressors |
| Weather / railway availability / displacement / territorial status / air raids | No aligned, release-dated regional panel validated in this implementation | Definitions, timing, territorial aggregation and availability must be established individually | Not included in production coefficients. Structural-event metadata and actual source coverage used instead |

DART's site footer identifies CC BY 4.0 unless otherwise stated. This is not assumed to license commercial Hotel Matrix data or all linked third-party documents. Publication vintages for past years were not available: evaluations are revised-data hindcasts, with explicit look-ahead limitations relating to source revisions.
