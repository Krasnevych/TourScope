import { MigrationInterface, QueryRunner } from 'typeorm'
export class FactorVersions1700000000002 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(
      `CREATE TABLE factor_dataset_versions(version TEXT PRIMARY KEY, imported_at TIMESTAMPTZ NOT NULL DEFAULT now(), bundle JSONB NOT NULL)`,
    )
    await q.query(
      `ALTER TABLE regional_factors ALTER COLUMN value DROP NOT NULL, ADD COLUMN dataset_version TEXT REFERENCES factor_dataset_versions(version), ADD COLUMN period_end DATE, ADD COLUMN granularity TEXT CHECK(granularity IN ('annual','quarterly','monthly')), ADD COLUMN status TEXT CHECK(status IN ('OBSERVED','ESTIMATED','MISSING','SUPPRESSED','NOT_APPLICABLE'))`,
    )
    await q.query(
      `ALTER TABLE regional_factors ADD CONSTRAINT factor_quality CHECK(dataset_version IS NULL OR (period_end>=period_start AND ((value IS NULL AND status IN ('MISSING','SUPPRESSED','NOT_APPLICABLE')) OR (value IS NOT NULL AND status IN ('OBSERVED','ESTIMATED')))))`,
    )
    await q.query(
      `CREATE UNIQUE INDEX factor_series_idx ON regional_factors(dataset_version,region_id,indicator,granularity,period_start)`,
    )
    await q.query(
      `CREATE TABLE multifactor_runs(id UUID PRIMARY KEY, user_id UUID NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), target_version TEXT NOT NULL REFERENCES dataset_versions(version), factor_version TEXT NOT NULL REFERENCES factor_dataset_versions(version), request JSONB NOT NULL, result JSONB NOT NULL)`,
    )
  }
  async down(): Promise<void> {
    throw new Error('Preserve factor provenance; rollback requires explicit archival procedure')
  }
}
