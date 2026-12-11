import { MigrationInterface, QueryRunner } from 'typeorm'
export class VerifiedAnalytics1700000000000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    // Additive migration: old tourist_records, reports and seeds are never deleted or trusted.
    await q.query(`CREATE TABLE IF NOT EXISTS users (
      id text PRIMARY KEY, email text NOT NULL UNIQUE, "passwordHash" text NOT NULL,
      name text NOT NULL DEFAULT 'FlowTrip User', "firstName" text, "lastName" text,
      title text, "avatarUrl" text, "preferredTheme" text, "selectedRegion" text,
      "dateRangeStart" text, "dateRangeEnd" text, "reportSettings" jsonb,
      role text NOT NULL DEFAULT 'VIEWER', "isActive" boolean NOT NULL DEFAULT true,
      "loginAttempts" integer NOT NULL DEFAULT 0, "lockedUntil" timestamp,
      "lastFailedLoginAt" timestamp, "createdAt" timestamp NOT NULL DEFAULT now(),
      "updatedAt" timestamp NOT NULL DEFAULT now(), "refreshToken" text
    )`)
    await q.query(`CREATE TABLE IF NOT EXISTS saved_reports (
      id text PRIMARY KEY,"userId" text NOT NULL REFERENCES users(id),title text NOT NULL,
      format text NOT NULL,period text NOT NULL,"regionId" text NOT NULL,"regionName" text NOT NULL,
      rows jsonb NOT NULL DEFAULT '[]',metrics jsonb NOT NULL DEFAULT '[]',insights jsonb NOT NULL DEFAULT '[]',
      sections jsonb NOT NULL DEFAULT '[]',"createdAt" timestamp NOT NULL DEFAULT now(),"updatedAt" timestamp NOT NULL DEFAULT now()
    )`)
    await q.query(
      `CREATE TABLE data_sources(id text PRIMARY KEY, metadata jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`,
    )
    await q.query(
      `CREATE TABLE dataset_versions(version text PRIMARY KEY, imported_at timestamptz NOT NULL DEFAULT now(), metadata jsonb NOT NULL)`,
    )
    await q.query(`CREATE TABLE tourism_observations(
      dataset_version text NOT NULL REFERENCES dataset_versions(version), id text NOT NULL,
      region_id text NOT NULL,metric text NOT NULL CHECK(metric IN ('overnight_stays','arrivals','establishments','bed_places','rooms','tourism_tax')),
      period_start date NOT NULL,period_end date NOT NULL,granularity text NOT NULL CHECK(granularity IN ('annual','quarterly','monthly')),
      value double precision,unit text NOT NULL,source_id text NOT NULL REFERENCES data_sources(id),
      status text NOT NULL CHECK(status IN ('OBSERVED','ESTIMATED','MISSING','SUPPRESSED','NOT_APPLICABLE')),
      publication_date date,ingested_at timestamptz NOT NULL,coverage text NOT NULL,methodological_version text NOT NULL,
      provenance jsonb NOT NULL,
      PRIMARY KEY(dataset_version,id), CHECK(period_end>=period_start),
      CHECK((status IN ('OBSERVED','ESTIMATED') AND value>=0 AND value<'Infinity'::float8) OR (status IN ('MISSING','SUPPRESSED','NOT_APPLICABLE') AND value IS NULL))
    )`)
    await q.query(
      `CREATE INDEX observations_series_idx ON tourism_observations(dataset_version,region_id,metric,granularity,period_start)`,
    )
    await q.query(
      `CREATE TABLE regional_factors(id text PRIMARY KEY,region_id text NOT NULL,indicator text NOT NULL,period_start date NOT NULL,available_at timestamptz NOT NULL,source_id text NOT NULL REFERENCES data_sources(id),unit text NOT NULL,value double precision NOT NULL,metadata jsonb NOT NULL)`,
    )
    await q.query(
      `CREATE TABLE forecast_runs(id uuid PRIMARY KEY,user_id text NOT NULL REFERENCES users(id),dataset_version text NOT NULL REFERENCES dataset_versions(version),generated_at timestamptz NOT NULL DEFAULT now(),region_id text NOT NULL,metric text NOT NULL,granularity text NOT NULL,mode text NOT NULL,model_id text,model_version text NOT NULL,origin date,horizon integer NOT NULL CHECK(horizon>0),request jsonb NOT NULL,result jsonb NOT NULL)`,
    )
    await q.query(
      `CREATE INDEX forecast_runs_owner_idx ON forecast_runs(user_id,generated_at DESC)`,
    )
    await q.query(
      `CREATE TABLE forecast_points(run_id uuid NOT NULL REFERENCES forecast_runs(id),period_start date NOT NULL,period_end date NOT NULL,value double precision NOT NULL CHECK(value>=0 AND value<'Infinity'::float8),status text NOT NULL CHECK(status IN ('FORECAST','ESTIMATED','SCENARIO')),lower_bound double precision,upper_bound double precision,interval_level double precision,scenario_id text,PRIMARY KEY(run_id,period_start),CHECK((lower_bound IS NULL AND upper_bound IS NULL AND interval_level IS NULL) OR (lower_bound>=0 AND lower_bound<=value AND upper_bound>=value AND interval_level>0 AND interval_level<1)))`,
    )
    await q.query(
      `CREATE TABLE model_evaluations(run_id uuid NOT NULL REFERENCES forecast_runs(id),model_id text NOT NULL,horizon integer NOT NULL,result jsonb NOT NULL,PRIMARY KEY(run_id,model_id,horizon))`,
    )
    await q.query(
      `CREATE TABLE analysis_reports(id uuid PRIMARY KEY,user_id text NOT NULL REFERENCES users(id),run_id uuid NOT NULL REFERENCES forecast_runs(id),title text NOT NULL,created_at timestamptz NOT NULL DEFAULT now())`,
    )
  }
  async down(): Promise<void> {
    throw new Error('Destructive rollback disabled. Restore a reviewed backup explicitly.')
  }
}
