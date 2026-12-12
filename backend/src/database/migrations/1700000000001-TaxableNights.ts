import { MigrationInterface, QueryRunner } from 'typeorm'
export class TaxableNights1700000000001 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    const constraints = (await q.query(
      "SELECT conname FROM pg_constraint WHERE conrelid='tourism_observations'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%metric%'",
    )) as Array<{ conname: string }>
    for (const c of constraints) {
      if (!/^[a-zA-Z0-9_]+$/.test(c.conname)) throw new Error('Invalid constraint identifier')
      await q.query(`ALTER TABLE tourism_observations DROP CONSTRAINT "${c.conname}"`)
    }
    await q.query(
      "ALTER TABLE tourism_observations ADD CONSTRAINT supported_tourism_metric CHECK(metric IN ('overnight_stays','arrivals','establishments','bed_places','rooms','tourism_tax','taxable_accommodation_nights'))",
    )
  }
  async down(): Promise<void> {
    throw new Error('Destructive rollback disabled')
  }
}
