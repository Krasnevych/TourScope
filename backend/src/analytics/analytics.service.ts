import { mergeCollectiveArchive } from './collective-archive'
import { mergeHistorical } from './historical-source'
import { loadFactors, isModelInput } from './factors'
import { overview } from './overview'
import type { FactorBundle, MultifactorResult } from '@flowtrip/shared'
import { mergeTaxDashboard } from './tax-dashboard-source'
import { mergeAdditional } from './additional-source'
import { mergeTourismIndex } from './tourism-index'
import { intelligence, mapValues, MapResponse, stockMetrics } from './intelligence'
import {
  Injectable,
  OnModuleInit,
  NotFoundException,
  BadGatewayException,
  ServiceUnavailableException,
  BadRequestException,
  Logger,
} from '@nestjs/common'
import { randomUUID, createHash } from 'crypto'
import { resolve } from 'path'
import axios from 'axios'
import { Agent } from 'http'
import type { AnalysisResponse, DatasetBundle, ForecastResult, Observation } from '@flowtrip/shared'
import { AnalyticsStore } from './analytics.store'
import { AnalysisQueryDto } from './analysis.dto'
import { activityIndex, loadVerifiedBundle } from './dataset'
// uvicorn closes idle connections after 5 s; reusing one at that moment fails with ECONNRESET.
const httpAgent = new Agent({ keepAlive: false })
const eventSource = 'https://stat.gov.ua/uk/datasets/kolektyvni-zasoby-rozmishchennya'
const events = [
  {
    date: '2014-01-01',
    label: 'Окупація і війна від 2014 року: неповне територіальне охоплення',
    sourceUrl: eventSource,
  },
  { date: '2018-01-01', label: 'Методологічна зміна спостереження', sourceUrl: eventSource },
  {
    date: '2020-03-01',
    label: 'COVID-19: структурна зміна попиту',
    sourceUrl: 'https://www.who.int/emergencies/diseases/novel-coronavirus-2019',
  },
  {
    date: '2022-02-24',
    label: 'Повномасштабне вторгнення; зміна територіального охоплення',
    sourceUrl: eventSource,
  },
]
export function summarize(
  observations: Observation[],
  forecast: ForecastResult,
  all = observations,
): AnalysisResponse['summary'] {
  const observed = observations.filter((o) => o.status === 'OBSERVED' && o.value !== null)
  const latest = observed.at(-1)
  const prior = latest
    ? all.find(
        (o) =>
          o.status === 'OBSERVED' &&
          o.periodStart ===
            `${Number(latest.periodStart.slice(0, 4)) - 1}${latest.periodStart.slice(4)}` &&
          o.coverage === latest.coverage &&
          o.methodologicalVersion === latest.methodologicalVersion,
      )
    : undefined
  const additive = !observations[0] || !stockMetrics.includes(observations[0].metric)
  const total =
    forecast.points.length && additive ? forecast.points.reduce((s, p) => s + p.value, 0) : null
  return {
    latestValuePeriod: latest?.periodEnd ?? null,
    latestValue: latest?.value ?? null,
    yoyChangePct:
      latest?.value !== null && latest?.value !== undefined && prior?.value
        ? ((latest.value - prior.value) / prior.value) * 100
        : null,
    forecastTotal: total,
    forecastAverage: total === null ? null : total / forecast.points.length,
    forecastLevel: forecast.points.at(-1)?.value ?? null,
    forecastLevelPeriod: forecast.points.at(-1)?.periodStart ?? null,
  }
}
const isArchive = (o: Observation): boolean =>
  o.sourceId.includes('hotels-2000') || o.sourceId.startsWith('archive-')
/** Bounds of the current series per resolution, plus where an older archive series begins. */
export function dataRanges(
  rows: Observation[],
): Record<string, { first: string; last: string; archive?: string }> {
  return Object.fromEntries(
    [...new Set(rows.map((o) => o.granularity))].flatMap((granularity) => {
      const periods = (archive: boolean): string[] =>
        rows
          .filter(
            (o) =>
              o.granularity === granularity && o.status === 'OBSERVED' && isArchive(o) === archive,
          )
          .map((o) => o.periodStart)
          .sort()
      const current = periods(false)
      const archive = periods(true)[0]
      return current.length
        ? [
            [
              granularity,
              { first: current[0], last: current.at(-1)!, ...(archive ? { archive } : {}) },
            ],
          ]
        : []
    }),
  )
}
export function validateForecast(
  f: ForecastResult,
  q: AnalysisQueryDto,
  observations: Observation[],
): void {
  if (
    !f ||
    !['OK', 'INSUFFICIENT_DATA', 'UNSUPPORTED'].includes(f.status) ||
    !Array.isArray(f.points) ||
    !Array.isArray(f.reasons) ||
    !Array.isArray(f.evaluations)
  )
    throw new BadGatewayException('Invalid forecasting response')
  if (f.status !== 'OK' && f.points.length)
    throw new BadGatewayException('Unsupported result must not contain forecasts')
  const exploratory = f.kind === 'EXPLORATORY'
  const nowcast = exploratory && q.mode === 'nowcast'
  if (
    f.status === 'OK' &&
    ((nowcast ? !f.points.length : f.points.length !== q.horizon) ||
      !f.modelId ||
      !f.trainingPeriod)
  )
    throw new BadGatewayException('Invalid forecast horizon or metadata')
  if (exploratory && q.mode !== 'projection' && f.trajectories?.length !== 3)
    throw new BadGatewayException(
      'Approximate projection cannot replace the strict forecast contract',
    )
  const last = observations.filter((o) => o.status === 'OBSERVED').at(-1)
  let previous = last?.periodEnd ?? ''
  if ((q.mode === 'projection' || exploratory) && !nowcast && f.status === 'OK') {
    if (!exploratory || !f.projectionMetadata || f.projectionMetadata.inputMetric !== q.metric)
      throw new BadGatewayException('Missing approximate-projection metadata')
    const localDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Kyiv' }).format(
      new Date(f.generatedAt),
    )
    const asOf = new Date(localDate + 'T00:00:00Z')
    const span = { annual: 12, quarterly: 3, monthly: 1 }[q.granularity]
    const currentMonth = Math.floor(asOf.getUTCMonth() / span) * span
    previous = new Date(Date.UTC(asOf.getUTCFullYear(), currentMonth + span, 0))
      .toISOString()
      .slice(0, 10)
    if (f.projectionMetadata.firstFuturePeriod !== f.points[0]?.periodStart)
      throw new BadGatewayException('Invalid first projection period')
  }
  for (const p of f.points) {
    if (
      !Number.isFinite(p.value) ||
      p.value < 0 ||
      p.periodStart <= previous ||
      p.periodEnd < p.periodStart ||
      p.status !== (nowcast ? 'ESTIMATED' : 'FORECAST')
    )
      throw new BadGatewayException('Invalid forecast point')
    if (
      (p.lowerBound === null) !== (p.upperBound === null) ||
      (p.lowerBound === null) !== (p.intervalLevel === null)
    )
      throw new BadGatewayException('Incomplete prediction interval')
    const start = new Date(previous + 'T00:00:00Z')
    start.setUTCDate(1)
    start.setUTCMonth(start.getUTCMonth() + 1)
    if (p.periodStart !== start.toISOString().slice(0, 10))
      throw new BadGatewayException('Forecast dates are not contiguous with the last observation')
    const periodDate = new Date(p.periodStart + 'T00:00:00Z')
    const span = { annual: 12, quarterly: 3, monthly: 1 }[q.granularity]
    const expectedEnd = new Date(
      Date.UTC(periodDate.getUTCFullYear(), periodDate.getUTCMonth() + span, 0),
    )
      .toISOString()
      .slice(0, 10)
    if (p.periodEnd !== expectedEnd) throw new BadGatewayException('Invalid target period end')
    if (
      p.lowerBound !== null &&
      (!Number.isFinite(p.lowerBound) ||
        p.lowerBound < 0 ||
        p.lowerBound > p.value ||
        p.upperBound === null ||
        !Number.isFinite(p.upperBound) ||
        p.upperBound < p.value ||
        p.intervalLevel === null ||
        p.intervalLevel <= 0 ||
        p.intervalLevel >= 1)
    )
      throw new BadGatewayException('Invalid prediction interval')
    previous = p.periodEnd
  }
  for (const t of f.trajectories ?? [])
    if (
      !t.points.length ||
      !Number.isFinite(t.changePct) ||
      t.points.some((p) => !Number.isFinite(p.value) || p.value < 0)
    )
      throw new BadGatewayException('Invalid forecast trajectory')
}
@Injectable()
export class AnalyticsService implements OnModuleInit {
  private factors?: FactorBundle
  private bundle!: DatasetBundle
  private readonly cache = new Map<string, { expires: number; result: ForecastResult }>()
  private readonly logger = new Logger(AnalyticsService.name)
  constructor(private readonly store: AnalyticsStore) {}
  async onModuleInit(): Promise<void> {
    const root = process.env.FLOWTRIP_ROOT ?? resolve(__dirname, '../../..')
    const historical = mergeHistorical(
      root,
      mergeTaxDashboard(root, mergeAdditional(root, loadVerifiedBundle(root))),
    )
    let factors: FactorBundle | undefined
    try {
      factors = loadFactors(root)
    } catch (error) {
      this.factorsUnavailable(error)
    }
    const collected = mergeCollectiveArchive(root, historical)
    const verified = factors ? mergeTourismIndex(collected, factors) : collected
    const imported = await this.store.importBundle(verified)
    this.bundle = await this.store.loadBundle(verified.version)
    if (factors)
      try {
        await this.store.importFactors(factors)
        this.factors = factors
      } catch (error) {
        this.factorsUnavailable(error)
      }
    this.logger.log(
      `Verified dataset ${this.bundle.version}: ${this.bundle.observations.length} records; imported=${imported}`,
    )
  }
  private factorsUnavailable(error: unknown): void {
    this.logger.error(
      `Factor import unavailable; verified tourism history remains active: ${error instanceof Error ? error.message : 'unknown error'}`,
    )
  }
  private requireFactors(): FactorBundle {
    if (!this.factors)
      throw new ServiceUnavailableException(
        'Перевірені чинники недоступні; історичні спостереження доступні окремо.',
      )
    return this.factors
  }
  factorSeries(q: AnalysisQueryDto): FactorBundle {
    if (!this.bundle.regions.some((r) => r.id === q.regionId))
      throw new BadRequestException('Unknown region')
    const factors = this.requireFactors()
    return {
      ...factors,
      records: factors.records.filter(
        (r) =>
          [q.regionId, 'ukraine-total'].includes(r.regionId) &&
          r.granularity === q.granularity &&
          (!q.from || r.periodEnd >= q.from) &&
          (!q.to || r.periodStart <= q.to),
      ),
    }
  }
  async multifactor(
    userId: string,
    q: AnalysisQueryDto,
  ): Promise<MultifactorResult & { runId: string }> {
    if (q.metric !== 'taxable_accommodation_nights' || q.granularity !== 'quarterly')
      throw new BadRequestException(
        'Багатофакторна перевірка підтримує квартальні оподатковувані доби; прибуття не конвертуються з ночівель.',
      )
    this.factorSeries(q)
    const factors = this.requireFactors()
    const request = {
      regionId: q.regionId,
      asOf: new Date().toISOString().slice(0, 10),
      factorVersion: factors.version,
      observations: this.bundle.observations.filter((r) => r.sourceId === 'dps-public-dashboard'),
      factors: factors.records.filter(isModelInput),
    }
    let result: MultifactorResult
    try {
      result = (
        await axios.post<MultifactorResult>(
          `${process.env.ML_SERVICE_URL ?? 'http://127.0.0.1:8001'}/multifactor`,
          request,
          { timeout: 60000, httpAgent },
        )
      ).data
    } catch {
      throw new ServiceUnavailableException(
        'Сервіс багатофакторної перевірки недоступний; спостереження залишаються доступними.',
      )
    }
    if (
      result.version !== 'multifactor-1.0.0' ||
      result.factorVersion !== factors.version ||
      result.regionId !== q.regionId ||
      !Array.isArray(result.modes)
    )
      throw new BadGatewayException('Invalid multifactor result')
    for (const m of result.modes)
      if (
        m.point &&
        (m.status !== 'OK' ||
          !Number.isFinite(m.point.value) ||
          m.point.value < 0 ||
          !Number.isFinite(m.point.lowerBound) ||
          !Number.isFinite(m.point.upperBound) ||
          m.point.intervalLevel !== 0.8 ||
          m.point.status !== (m.mode === 'nowcast' ? 'ESTIMATED' : 'FORECAST') ||
          m.point.lowerBound === null ||
          m.point.upperBound === null ||
          m.point.lowerBound < 0 ||
          m.point.lowerBound > m.point.value ||
          m.point.upperBound < m.point.value ||
          (m.mode === 'forecast'
            ? m.point.periodStart <= request.asOf
            : m.point.periodEnd >= request.asOf))
      )
        throw new BadGatewayException('Invalid multifactor dates or values')
    const runId = randomUUID()
    await this.store.saveMultifactor(
      runId,
      userId,
      this.bundle.version,
      factors.version,
      { ...request, view: { from: q.from, to: q.to } },
      {
        ...result,
        runId,
      },
    )
    return { ...result, runId }
  }
  map(q: AnalysisQueryDto): MapResponse {
    return mapValues(this.bundle, q.metric, q.granularity, q.from, q.to)
  }
  registry(): Pick<DatasetBundle, 'regions' | 'sources'> & {
    datasetVersion: string
    modelVersion: string
    factorCatalog: {
      version: string
      definitions: FactorBundle['definitions']
      sources: FactorBundle['sources']
      records: number
      coverage: Array<{
        sourceId: string
        records: number
        firstPeriod: string
        lastPeriod: string
        statusCounts: Record<string, number>
      }>
    } | null
    sourceCoverage: Array<{
      sourceId: string
      periodStart: string | null
      latestObservedPeriod: string | null
      records: number
      observed: number
      geographicSeries: number
      metrics: string[]
      granularities: string[]
    }>
    capabilities: Array<{
      regionId: string
      metric: string
      granularities: string[]
      ranges: Record<string, { first: string; last: string; archive?: string }>
    }>
    metrics: string[]
    granularities: string[]
  } {
    return {
      regions: this.bundle.regions,
      sources: this.bundle.sources,
      factorCatalog: this.factors
        ? {
            version: this.factors.version,
            definitions: this.factors.definitions,
            sources: this.factors.sources,
            records: this.factors.records.length,
            coverage: this.factors.sources.map((source) => {
              const rows = this.factors!.records.filter((r) => r.sourceId === source.id)
              return {
                sourceId: source.id,
                records: rows.length,
                firstPeriod: rows.map((r) => r.periodStart).sort()[0] ?? '',
                lastPeriod:
                  rows
                    .map((r) => r.periodEnd)
                    .sort()
                    .at(-1) ?? '',
                statusCounts: rows.reduce<Record<string, number>>((counts, r) => {
                  counts[r.status] = (counts[r.status] ?? 0) + 1
                  return counts
                }, {}),
              }
            }),
          }
        : null,
      sourceCoverage: this.bundle.sources.map((source) => {
        const rows = this.bundle.observations.filter((o) => o.sourceId === source.id)
        const observed = rows.filter((o) => o.status === 'OBSERVED')
        return {
          sourceId: source.id,
          periodStart: rows.map((o) => o.periodStart).sort()[0] ?? null,
          latestObservedPeriod:
            observed
              .map((o) => o.periodEnd)
              .sort()
              .at(-1) ?? null,
          records: rows.length,
          observed: observed.length,
          geographicSeries: new Set(rows.map((o) => o.regionId)).size,
          metrics: [...new Set(rows.map((o) => o.metric))],
          granularities: [...new Set(rows.map((o) => o.granularity))],
        }
      }),
      capabilities: this.bundle.regions.flatMap((region) =>
        [...new Set(this.bundle.observations.map((o) => o.metric))].map((metric) => {
          const rows = this.bundle.observations.filter(
            (o) => o.regionId === region.id && o.metric === metric,
          )
          return {
            regionId: region.id,
            metric,
            granularities: [...new Set(rows.map((o) => o.granularity))],
            ranges: dataRanges(rows),
          }
        }),
      ),
      datasetVersion: this.bundle.version,
      modelVersion: process.env.ML_MODEL_VERSION ?? '3.4.0',
      metrics: [
        'arrivals',
        'overnight_stays',
        'taxable_accommodation_nights',
        'establishments',
        'bed_places',
        'rooms',
        ...(this.bundle.observations.some((o) => o.metric === 'tourism_index')
          ? ['tourism_index']
          : []),
      ],
      granularities: ['annual', 'monthly', 'quarterly'],
    }
  }
  coverage(): Array<{
    region: DatasetBundle['regions'][number]
    series: Array<{
      metric: string
      granularity: string
      periods: Array<{ period: string; status: string }>
      observed: number
      missing: number
      suppressed: number
    }>
  }> {
    return this.bundle.regions.map((region) => ({
      region,
      series: ['annual', 'monthly', 'quarterly'].flatMap((granularity) =>
        [
          'overnight_stays',
          'arrivals',
          'taxable_accommodation_nights',
          'establishments',
          'bed_places',
          'rooms',
        ].map((metric) => {
          const o = this.bundle.observations.filter(
            (r) => r.regionId === region.id && r.granularity === granularity && r.metric === metric,
          )
          return {
            metric,
            granularity,
            periods: o.map((r) => ({ period: r.periodStart, status: r.status })),
            observed: o.filter((r) => r.status === 'OBSERVED').length,
            missing: o.filter((r) => r.status === 'MISSING').length,
            suppressed: o.filter((r) => r.status === 'SUPPRESSED').length,
          }
        }),
      ),
    }))
  }
  async health(): Promise<Record<string, unknown>> {
    try {
      const response = await axios.get(
        `${process.env.ML_SERVICE_URL ?? 'http://127.0.0.1:8001'}/health`,
        { timeout: 2500, httpAgent },
      )
      return {
        status: this.factors ? 'ok' : 'degraded',
        datasetVersion: this.bundle.version,
        factors: this.factors
          ? { version: this.factors.version, records: this.factors.records.length }
          : { status: 'unavailable' },
        forecasting: response.data,
      }
    } catch {
      return {
        status: 'degraded',
        datasetVersion: this.bundle.version,
        forecasting: { status: 'unavailable' },
      }
    }
  }
  async analyze(userId: string, q: AnalysisQueryDto): Promise<AnalysisResponse> {
    const region = this.bundle.regions.find((r) => r.id === q.regionId)
    if (!region) throw new NotFoundException('Unknown administrative region')
    if (q.from && q.to && q.from > q.to) throw new BadRequestException('from must not exceed to')
    const all = this.bundle.observations
      .filter(
        (o) =>
          o.regionId === q.regionId && o.metric === q.metric && o.granularity === q.granularity,
      )
      .sort((a, b) => a.periodStart.localeCompare(b.periodStart))
    // Visible range changes only presentation; model always receives the same complete available series.
    const observations = all.filter(
      (o) => (!q.from || o.periodStart >= q.from) && (!q.to || o.periodStart <= q.to),
    )
    const asOf = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Kyiv' }).format(new Date())
    const key = createHash('sha256')
      .update(
        JSON.stringify([
          this.bundle.version,
          process.env.ML_MODEL_VERSION ?? '3.4.0',
          q.regionId,
          q.metric,
          q.granularity,
          q.horizon,
          q.mode,
          q.mode === 'projection' ? this.factors?.version : null,
          q.scenario,
          asOf,
        ]),
      )
      .digest('hex')
    let forecast: ForecastResult
    const cached = this.cache.get(key)
    if (cached && cached.expires > Date.now()) forecast = cached.result
    else if (q.mode === 'historical')
      forecast = {
        status: 'UNSUPPORTED',
        reasons: ['Historical mode displays verified observations only.'],
        modelId: null,
        modelVersion: 'not_applicable',
        generatedAt: new Date().toISOString(),
        origin: null,
        horizon: q.horizon,
        trainingPeriod: null,
        points: [],
        evaluations: [],
        limitations: [],
        intervalMethod: null,
        selectedModelReason: null,
        scenarioAssumptions: null,
      }
    else {
      try {
        const { data } = await axios.post<ForecastResult>(
          `${process.env.ML_SERVICE_URL ?? 'http://127.0.0.1:8001'}/forecast`,
          {
            metric: q.metric,
            granularity: q.granularity,
            horizon: q.horizon,
            mode: q.mode,
            asOf,
            observations: all,
            supportingObservations: this.bundle.observations,
            ...(q.mode === 'projection'
              ? {
                  supportingFactors: this.factors?.records.filter(isModelInput) ?? [],
                  factorVersion: this.factors?.version ?? null,
                }
              : {}),
            scenarioAssumptions: q.mode === 'scenarios' ? { type: q.scenario ?? 'baseline' } : null,
          },
          {
            httpAgent,
            timeout: Number(process.env.ML_SERVICE_TIMEOUT_MS ?? 60000),
            maxBodyLength: 8 * 1024 * 1024,
          },
        )
        validateForecast(data, q, all)
        forecast = data
      } catch (e) {
        if (e instanceof BadGatewayException) throw e
        throw new ServiceUnavailableException(
          'Forecasting service unavailable or rejected the dataset. Verified history remains available in historical mode.',
        )
      }
      if (this.cache.size > 500) this.cache.clear()
      this.cache.set(key, { expires: Date.now() + 3600_000, result: forecast })
    }
    const latest = all.filter((o) => o.status === 'OBSERVED').at(-1)
    const result: AnalysisResponse = {
      intelligence: intelligence(observations, forecast, all),
      overview: overview(observations, forecast, this.factors, q.to),
      runId: randomUUID(),
      datasetVersion: this.bundle.version,
      region,
      metric: q.metric,
      unit: q.metric === 'tourism_index' ? 'index' : 'count',
      granularity: q.granularity,
      mode: q.mode,
      observations,
      sources: this.bundle.sources.filter((s) => all.some((o) => o.sourceId === s.id)),
      latestObservedPeriod: latest?.periodEnd ?? null,
      latestPublicationDate: latest?.publicationDate ?? null,
      forecast,
      summary: summarize(observations, forecast, all),
      activityIndex: activityIndex(observations),
      events,
      limitations: this.bundle.sources
        .filter((s) => all.some((o) => o.sourceId === s.id))
        .flatMap((s) => s.limitations),
    }
    await this.store.saveRun(userId, q, result)
    return result
  }
  async getRun(userId: string, id: string): Promise<AnalysisResponse> {
    const r = await this.store.run(userId, id)
    if (!r) throw new NotFoundException('Analysis run not found')
    return r
  }
}
