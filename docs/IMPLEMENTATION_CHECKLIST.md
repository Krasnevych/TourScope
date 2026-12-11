# Implementation checklist

Canonical Git repository: ../Sofia'sDiploma/FlowTrip. Worktree: ../flowtrip-modernization, branch modernization/data-integrity, base aa352cb. Original checkouts/stashes must remain untouched.

1. [x] Read audit/artifacts, reproduce 576 historical / 210 forecast values; inspect active modules, contracts, Python and stash without applying it.
2. [x] Baseline: 47 backend and 3 frontend tests pass after npm ci. Typecheck/build fail on ungenerated Prisma client; lint fails on Google Trends require. Existing FlowTrip DB not running (only old ML container); unrelated databases are out of scope.
3. [x] P0: quarantine obsolete synthetic path; one authoritative typed analytics contract; no frontend arithmetic beyond formatting. Acceptance: no synthetic imports reachable from AppModule or dashboard.
4. [x] P0: verify/download SDMX/raw metadata, strict importer and revision history. Acceptance: repeat import is idempotent, suppressed/missing preserved, annual/monthly never disaggregated; coverage matrix for all regions.
5. [x] P1: additive PostgreSQL migrations, Python service accepts only provenance-bearing observations; baseline/statistical backtests. Acceptance: chronological folds, training-only transformations, same test windows, nonnegative finite outputs, explicit data sufficiency gates.
6. [x] P2: factors/scenarios/nowcast/index. Acceptance: validated measurable inputs or explicit unsupported/insufficient states; no fictitious outputs.
7. [x] P3: dashboard/comparison/source panel and authoritative CSV/PDF/saved snapshots. Acceptance: exact numbers from backend, correct dates/status/units, source links and interval levels.
8. [x] QA: regression/integration/UI tests; typecheck/lint/build; isolated database/service runtime; regenerate six reports, evidence/evaluations and IMPLEMENTATION_REPORT.md. Mark blockers honestly.

Data finding: live API currently has annual 2015–2025 regional legal-entity totals, but Donetsk 2022–2023 suppressed and 2024–2025 missing. Monthly 2026 Jan–Sep is national only. Do not infer oblast monthly counts. Dataset methodological/territorial breaks need explicit treatment. Historic publication vintages are unavailable: backtests are revised-data hindcasts, not real-time accuracy claims.

Completion scope: P2 numeric nowcasting/scenarios and external/pooled ML are gated/unavailable, not claimed implemented models. Full deployment and prospective accuracy are not claimed. See IMPLEMENTATION_REPORT.md for exact evidence and limitations.
