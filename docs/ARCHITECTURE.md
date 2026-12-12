# Verified analytics architecture

```mermaid
flowchart LR
    S[Official SDMX / mapped official tables] --> R[Immutable raw files and hashes]
    R --> I[Strict normalization and NestJS raw verification]
    I --> DB[(PostgreSQL versioned observations)]
    DB --> N[NestJS orchestration / auth / persistence]
    N --> P[Existing Python service: baselines and statistical validation]
    P --> N
    N --> U[React: display authoritative values]
    N --> E[CSV / real PDF / immutable saved runs]
```

## ADR-001: Preserve stack, quarantine synthetic pipeline

Status: implemented, awaiting user review. Keep NestJS/TypeORM/PostgreSQL, React/Recharts and existing FastAPI service. Legacy generators, MLR and Prophet/XGBoost seed service are retained under `legacy/`, outside active imports, compilation and Docker contexts. They are not fallback engines. Remove unused active Prisma/Redis job dependencies from AppModule. Existing DB seed tables and old saved reports remain untouched and are not read by analytics. Alternative: adapting every legacy algorithm would retain invalid assumptions and duplicated numerical authority.

## ADR-002: Immutable releases and server authority

Each reviewed release is a versioned set of observations with raw file hash/row provenance. Startup validates raw bytes and values before an idempotent transaction imports a new version. Old releases, forecast runs and saved snapshots remain immutable. Source revisions create new releases, not destructive updates. Advisory locking prevents concurrent double imports. Source outages cause explicit refresh failure; a previously acquired, labelled release remains available with its actual dates. Production schema synchronization is disabled; migrations are additive. No destructive automatic rollback.

## ADR-003: Conservative eligibility and comparable regimes

Use source methodology/coverage and known structural dates to delimit contiguous training regimes inside each chronological fold. Do not interpolate gaps or suppress 2021/2022 unconditionally. Event dates are documented context, not military forecasts or arbitrary regional coefficients. Require minimum comparable history and model-specific fit requirements and at least four common chronological calibration errors for finite 80% empirical intervals plus horizon-specific interval calibration before issuing forecasts. National monthly data have fewer than two full seasonal cycles. Current regional annual post-2022 history has at most four points. Both may legitimately be insufficient. Do not weaken gates just to display curves.

## ADR-004: Advanced modes report unsupported sensitivity honestly

Nowcasting/scenario modes exist in API/UI and return explanatory insufficiency states when no validated timely factor model exists. Baseline/optimistic/pessimistic selections are recorded assumptions, not arbitrary output multipliers. No probabilities are assigned. Activity indices are calculated only for the same metric, methodology and territorial coverage as the nonzero annual 2019 baseline. Post-2022 coverage differs, so incompatible indices are withheld. External-factor and pooled ML work is conditional on acquiring enough comparable aligned observations.

## Operation and risks

Single Nest instance and one numerical Python service; no extra microservices. Python receives data, not SQL credentials. Bounded request timeouts and bounded forecast cache keyed by release, target, region, resolution, origin date and mode. Numerical service failure leaves historical mode usable. Every run is persisted with owner; CSV/PDF and saved reports reference that immutable run, never client-authored values. Forecast errors return 503 rather than synthetic fallback. Large requests and imports are bounded. Dataset and release files must be reviewed as scientific inputs. Monitoring/source scheduling beyond explicit refresh is not implemented.
