import { MigrationInterface, QueryRunner } from 'typeorm'
export class TourismIndex1700000000004 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE tourism_observations DROP CONSTRAINT supported_tourism_metric')
    await q.query(
      "ALTER TABLE tourism_observations ADD CONSTRAINT supported_tourism_metric CHECK(metric IN ('overnight_stays','arrivals','establishments','bed_places','rooms','tourism_tax','taxable_accommodation_nights','tourism_index'))",
    )
  }
  async down(): Promise<void> {
    throw new Error('Destructive rollback disabled')
  }
}
