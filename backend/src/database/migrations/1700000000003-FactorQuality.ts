import { MigrationInterface, QueryRunner } from 'typeorm'
export class FactorQuality1700000000003 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE regional_factors DROP CONSTRAINT factor_quality')
    await q.query(
      `ALTER TABLE regional_factors ADD CONSTRAINT factor_quality CHECK(dataset_version IS NULL OR (period_end IS NOT NULL AND granularity IS NOT NULL AND status IS NOT NULL AND period_end >= period_start AND ((value IS NULL AND status IN ('MISSING','SUPPRESSED','NOT_APPLICABLE')) OR (value IS NOT NULL AND value > '-Infinity'::float8 AND value < 'Infinity'::float8 AND (indicator NOT IN ('precipitation_sum','reporting_tax_agents','usd_uah') OR value >= 0) AND status IN ('OBSERVED','ESTIMATED')))))`,
    )
  }
  async down(): Promise<void> {
    throw new Error('Preserve reviewed factor quality constraints')
  }
}
