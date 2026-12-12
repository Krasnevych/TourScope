import { Injectable } from '@nestjs/common'
import { DataSource } from 'typeorm'
import type { DatasetBundle, AnalysisResponse, FactorBundle } from '@flowtrip/shared'
@Injectable()
export class AnalyticsStore {
  constructor(private readonly db: DataSource) {}
  async importFactors(bundle: FactorBundle): Promise<void> {
    await this.db.transaction(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(483125)')
      if (
        (
          await m.query('SELECT version FROM factor_dataset_versions WHERE version=$1', [
            bundle.version,
          ])
        ).length
      )
        return
      for (const source of bundle.sources)
        await m.query(
          'INSERT INTO data_sources(id,metadata) VALUES($1,$2) ON CONFLICT(id) DO NOTHING',
          [source.id, source],
        )
      await m.query('INSERT INTO factor_dataset_versions(version,bundle) VALUES($1,$2)', [
        bundle.version,
        bundle,
      ])
      for (const r of bundle.records)
        await m.query(
          `INSERT INTO regional_factors(dataset_version,id,region_id,indicator,period_start,period_end,granularity,unit,value,status,source_id,available_at,metadata) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
          [
            bundle.version,
            r.id,
            r.regionId,
            r.indicator,
            r.periodStart,
            r.periodEnd,
            r.granularity,
            r.unit,
            r.value,
            r.status,
            r.sourceId,
            r.availableAt,
            r,
          ],
        )
    })
  }
  async getMultifactor(
    id: string,
    userId: string,
  ): Promise<
    | {
        request: {
          regionId: string
          view?: { from?: string; to?: string }
          observations: Array<Record<string, unknown>>
          factors: Array<Record<string, unknown>>
        }
        target_version: string
        result: import('@flowtrip/shared').MultifactorResult
      }
    | undefined
  > {
    return (
      await this.db.query(
        'SELECT request,result,target_version FROM multifactor_runs WHERE id=$1 AND user_id=$2',
        [id, userId],
      )
    )[0]
  }
  async saveMultifactor(
    id: string,
    userId: string,
    targetVersion: string,
    factorVersion: string,
    request: unknown,
    result: unknown,
  ): Promise<void> {
    await this.db.query(
      'INSERT INTO multifactor_runs(id,user_id,target_version,factor_version,request,result) VALUES($1,$2,$3,$4,$5,$6)',
      [id, userId, targetVersion, factorVersion, request, result],
    )
  }
  async importBundle(bundle: DatasetBundle): Promise<boolean> {
    return this.db.transaction(async (manager) => {
      await manager.query(`SELECT pg_advisory_xact_lock(483124)`)
      if (
        (
          await manager.query('SELECT version FROM dataset_versions WHERE version=$1', [
            bundle.version,
          ])
        ).length
      )
        return false
      for (const s of bundle.sources)
        await manager.query(
          'INSERT INTO data_sources(id,metadata) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET metadata=EXCLUDED.metadata,updated_at=now()',
          [s.id, s],
        )
      const metadata = { regions: bundle.regions, sources: bundle.sources }
      await manager.query('INSERT INTO dataset_versions(version,metadata) VALUES($1,$2)', [
        bundle.version,
        metadata,
      ])
      for (const o of bundle.observations)
        await manager.query(
          `INSERT INTO tourism_observations(dataset_version,id,region_id,metric,period_start,period_end,granularity,value,unit,source_id,status,publication_date,ingested_at,coverage,methodological_version,provenance) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
          [
            bundle.version,
            o.id,
            o.regionId,
            o.metric,
            o.periodStart,
            o.periodEnd,
            o.granularity,
            o.value,
            o.unit,
            o.sourceId,
            o.status,
            o.publicationDate,
            o.ingestedAt,
            o.coverage,
            o.methodologicalVersion,
            o,
          ],
        )
      return true
    })
  }
  async loadBundle(version?: string): Promise<DatasetBundle> {
    const [row] = await this.db.query(
      version
        ? 'SELECT version,metadata FROM dataset_versions WHERE version=$1'
        : 'SELECT version,metadata FROM dataset_versions ORDER BY imported_at DESC,version LIMIT 1',
      version ? [version] : [],
    )
    if (!row) throw new Error('No verified dataset imported')
    const observations = await this.db.query(
      'SELECT provenance FROM tourism_observations WHERE dataset_version=$1 ORDER BY region_id,metric,granularity,period_start',
      [row.version],
    )
    return {
      version: row.version,
      ...row.metadata,
      observations: observations.map((r: { provenance: unknown }) => r.provenance),
    }
  }
  async saveRun(userId: string, request: unknown, result: AnalysisResponse): Promise<void> {
    await this.db.transaction(async (m) => {
      const f = result.forecast
      await m.query(
        `INSERT INTO forecast_runs(id,user_id,dataset_version,region_id,metric,granularity,mode,model_id,model_version,origin,horizon,request,result) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [
          result.runId,
          userId,
          result.datasetVersion,
          result.region.id,
          result.metric,
          result.granularity,
          result.mode,
          f.modelId,
          f.modelVersion,
          f.origin,
          f.horizon,
          request,
          result,
        ],
      )
      for (const p of f.points)
        await m.query(
          `INSERT INTO forecast_points(run_id,period_start,period_end,value,status,lower_bound,upper_bound,interval_level,scenario_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [
            result.runId,
            p.periodStart,
            p.periodEnd,
            p.value,
            p.status,
            p.lowerBound,
            p.upperBound,
            p.intervalLevel,
            p.scenarioId,
          ],
        )
      for (const e of f.evaluations)
        await m.query(
          'INSERT INTO model_evaluations(run_id,model_id,horizon,result) VALUES($1,$2,$3,$4)',
          [result.runId, e.modelId, e.horizon, e],
        )
    })
  }
  async run(userId: string, id: string): Promise<AnalysisResponse | null> {
    const [r] = await this.db.query('SELECT result FROM forecast_runs WHERE id=$1 AND user_id=$2', [
      id,
      userId,
    ])
    return r?.result ?? null
  }
  async saveReport(userId: string, runId: string, title: string, id: string): Promise<unknown> {
    const [r] = await this.db.query(
      'INSERT INTO analysis_reports(id,user_id,run_id,title) VALUES($1,$2,$3,$4) RETURNING *',
      [id, userId, runId, title],
    )
    return r
  }
  async reports(userId: string): Promise<unknown[]> {
    return this.db.query(
      'SELECT id,run_id,title,created_at FROM analysis_reports WHERE user_id=$1 ORDER BY created_at DESC',
      [userId],
    )
  }
  async deleteReport(userId: string, id: string): Promise<boolean> {
    const rows = await this.db.query(
      'DELETE FROM analysis_reports WHERE user_id=$1 AND id=$2 RETURNING id',
      [userId, id],
    )
    return rows.length > 0
  }
}
