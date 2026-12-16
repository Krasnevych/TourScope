import { resolve } from 'path'
import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import { loadVerifiedBundle, validateBundle, parseCsv, activityIndex } from './dataset'
import { summarize, validateForecast } from './analytics.service'
import { csvReport } from './report'
import { pdfReport, ticks } from './pdf'
import { AnalysisQueryDto } from './analysis.dto'
import type { AnalysisResponse, ForecastResult } from '@flowtrip/shared'
const root = resolve(__dirname, '../../..')
const bundle = loadVerifiedBundle(root)
const history = bundle.observations
  .filter(
    (o) => o.regionId === 'lviv' && o.metric === 'overnight_stays' && o.granularity === 'annual',
  )
  .sort((a, b) => a.periodStart.localeCompare(b.periodStart))
function forecast(): ForecastResult {
  return {
    status: 'OK',
    reasons: [],
    modelId: 'last_value',
    modelVersion: 'test',
    generatedAt: '2026-12-11T00:00:00Z',
    origin: '2025-12-31',
    horizon: 1,
    trainingPeriod: ['2022-01-01', '2025-12-31'],
    points: [
      {
        periodStart: '2026-01-01',
        periodEnd: '2026-12-31',
        value: 123.456789,
        status: 'FORECAST',
        lowerBound: 100,
        upperBound: 150,
        intervalLevel: 0.8,
        scenarioId: null,
      },
    ],
    evaluations: [],
    limitations: [],
    intervalMethod: 'test fixture',
    selectedModelReason: 'fixture',
    scenarioAssumptions: null,
  }
}
function analysis(): AnalysisResponse {
  const f = forecast()
  return {
    runId: '12345678-1234-1234-1234-123456789012',
    datasetVersion: bundle.version,
    region: bundle.regions.find((r) => r.id === 'lviv')!,
    metric: 'overnight_stays',
    unit: 'count',
    granularity: 'annual',
    mode: 'forecast',
    observations: history,
    sources: bundle.sources,
    latestObservedPeriod: '2025-12-31',
    latestPublicationDate: '2026-11-25',
    forecast: f,
    summary: summarize(history, f),
    activityIndex: activityIndex(history),
    events: [],
    limitations: [],
  }
}
describe('Verified production data regressions', () => {
  it('verifies original raw bytes/rows and all records', () => {
    expect(bundle.observations).toHaveLength(1585)
    expect(bundle.regions).toHaveLength(28)
  })
  it('keeps 2021 and 2022 observations, with no unconditional war mask', () => {
    expect(history.find((o) => o.periodStart === '2021-01-01')?.value).toBe(896499)
    expect(history.find((o) => o.periodStart === '2022-01-01')?.value).toBe(1269017)
  })
  it('preserves Donetsk suppression and missing values', () => {
    const o = bundle.observations
      .filter((o) => o.regionId === 'donetsk' && o.metric === 'overnight_stays')
      .sort((a, b) => a.periodStart.localeCompare(b.periodStart))
    expect(o.slice(-4).map((o) => [o.status, o.value])).toEqual([
      ['SUPPRESSED', null],
      ['SUPPRESSED', null],
      ['MISSING', null],
      ['MISSING', null],
    ])
  })
  it('does not manufacture monthly regional observations', () => {
    expect(
      bundle.observations.filter((o) => o.regionId === 'lviv' && o.granularity === 'monthly'),
    ).toHaveLength(0)
    expect(bundle.observations.filter((o) => o.granularity === 'monthly')).toHaveLength(45)
  })
  it('rejects duplicate identities', () => {
    expect(() => validateBundle({ ...bundle, observations: [history[0], history[0]] })).toThrow(
      'Duplicate',
    )
  })
  it('rejects invalid units, unprovenanced and synthetic status records', () => {
    for (const change of [
      { unit: 'tourists' },
      { sourceId: 'seed:v2' },
      { status: 'ESTIMATED' },
      { value: NaN },
      { value: -1 },
    ])
      expect(() =>
        validateBundle({
          ...bundle,
          observations: [{ ...history[0], ...change } as (typeof history)[0]],
        }),
      ).toThrow()
  })
  it('never turns missing records into zero', () => {
    expect(() =>
      validateBundle({ ...bundle, observations: [{ ...history[0], status: 'MISSING', value: 0 }] }),
    ).toThrow()
  })
  it('parses multiline quoted CSV and rejects malformed columns', () => {
    expect(parseCsv('a,b\r\n"hello, world","line\nnext"\r\n')).toEqual([
      { a: 'hello, world', b: 'line\nnext' },
    ])
    expect(() => parseCsv('a,b\n1')).toThrow()
  })
  it('withholds indices across coverage/methodology changes', () => {
    const i = activityIndex(history)
    expect(i.points.find((p) => p.periodStart === '2019-01-01')?.value).toBe(100)
    expect(i.points.find((p) => p.periodStart === '2022-01-01')?.value).toBeNull()
    expect(
      activityIndex([{ ...history[0], periodStart: '2019-01-01', value: 0 }]).limitation,
    ).not.toBeNull()
  })
})
describe('Authoritative forecast/report contract', () => {
  it('does not rescale, anchor or round forecast values', () => {
    const a = analysis()
    expect(a.summary.forecastTotal).toBe(123.456789)
    expect(a.summary.forecastAverage).toBe(123.456789)
    expect(a.forecast.points[0].value).not.toBe(history.at(-1)?.value)
    const rows = parseCsv(csvReport(a))
    expect(rows.find((r) => r.record_type === 'prediction')?.value).toBe('123.456789')
    expect(rows.find((r) => r.record_type === 'prediction')?.interval_level).toBe('0.8')
  })
  it('CSV includes explicit metric, source, dates, statuses and model attribution', () => {
    const rows = parseCsv(csvReport(analysis()))
    const p = rows.find((r) => r.record_type === 'prediction')!
    expect(p.metric).toBe('overnight_stays')
    expect(p.model_version).toBe('test')
    expect(p.source_url).toContain('stat.gov.ua')
    expect(rows[0].publication_date).toBe('2026-11-25')
    expect(rows.at(-1)?.notes).toContain('123.456789')
  })
  it('produces real PDF bytes with a Unicode-capable font', async () => {
    process.env.FLOWTRIP_ROOT = root
    const b = await pdfReport(analysis())
    expect(b.subarray(0, 5).toString()).toBe('%PDF-')
    expect(b.length).toBeGreaterThan(1000)
  })
  it('uses round chart axis steps that cover the data', () => {
    expect(ticks(0, 842989)).toEqual([0, 200000, 400000, 600000, 800000, 1000000])
    expect(ticks(-97, 120)).toEqual([-100, -50, 0, 50, 100, 150])
  })
  it('does not compare mismatched year-over-year coverage', () => {
    expect(
      summarize(
        history.filter((o) => o.periodStart <= '2022-01-01'),
        forecast(),
      ).yoyChangePct,
    ).toBeNull()
  })
  it('rejects malformed model results and false success states', () => {
    const q = Object.assign(new AnalysisQueryDto(), { mode: 'forecast' })
    expect(() =>
      validateForecast({ ...forecast(), status: 'INSUFFICIENT_DATA' }, q, history),
    ).toThrow()
    const f = forecast()
    f.points[0].value = -1
    expect(() => validateForecast(f, q, history)).toThrow()
    const g = forecast()
    g.points[0].lowerBound = 1000
    expect(() => validateForecast(g, q, history)).toThrow()
  })
  it('accepts the three paths in every forecast mode and rejects an approximate result without them', () => {
    const f = forecast()
    f.kind = 'EXPLORATORY'
    f.points[0] = { ...f.points[0], status: 'ESTIMATED' }
    const query = Object.assign(new AnalysisQueryDto(), { mode: 'nowcast' })
    expect(() => validateForecast(f, query, history)).toThrow('Approximate')
    f.trajectories = (['pessimistic', 'baseline', 'optimistic'] as const).map((id) => ({
      id,
      changePct: 1,
      points: f.points,
    }))
    expect(() => validateForecast(f, query, history)).not.toThrow()
    f.trajectories[0].points = [{ ...f.points[0], value: NaN }]
    expect(() => validateForecast(f, query, history)).toThrow('trajectory')
  })
  it('validates explicit approximate projections against full future periods and permits honest null intervals', () => {
    const f = forecast()
    f.kind = 'EXPLORATORY'
    f.points[0] = {
      ...f.points[0],
      periodStart: '2027-01-01',
      periodEnd: '2027-12-31',
      lowerBound: null,
      upperBound: null,
      intervalLevel: null,
    }
    f.projectionMetadata = {
      firstFuturePeriod: '2027-01-01',
      leadFromLastObservation: 2,
      comparablePeriods: 4,
      selectionPeriods: [],
      inputMetric: 'overnight_stays',
    }
    expect(() =>
      validateForecast(f, Object.assign(new AnalysisQueryDto(), { mode: 'projection' }), history),
    ).not.toThrow()
    expect(() => validateForecast(f, new AnalysisQueryDto(), history)).toThrow('strict forecast')
    f.points[0].periodStart = '2026-01-01'
    f.projectionMetadata.firstFuturePeriod = '2026-01-01'
    expect(() =>
      validateForecast(f, Object.assign(new AnalysisQueryDto(), { mode: 'projection' }), history),
    ).toThrow()
  })
  it('resolves approximate annual periods using Kyiv date at the UTC new-year boundary', () => {
    const f = forecast()
    f.kind = 'EXPLORATORY'
    f.generatedAt = '2026-12-31T22:30:00Z'
    f.points[0] = {
      ...f.points[0],
      periodStart: '2028-01-01',
      periodEnd: '2028-12-31',
      lowerBound: null,
      upperBound: null,
      intervalLevel: null,
    }
    f.projectionMetadata = {
      firstFuturePeriod: '2028-01-01',
      leadFromLastObservation: 3,
      comparablePeriods: 4,
      selectionPeriods: [],
      inputMetric: 'overnight_stays',
    }
    expect(() =>
      validateForecast(f, Object.assign(new AnalysisQueryDto(), { mode: 'projection' }), history),
    ).not.toThrow()
  })
  it('reports stock forecast level without summing infrastructure over years', () => {
    const records = history.slice(-2).map((o) => ({ ...o, metric: 'rooms' as const, value: 50 }))
    const f = forecast()
    const s = summarize(records, f)
    expect(s.forecastTotal).toBeNull()
    expect(s.forecastLevel).toBe(f.points[0].value)
  })
  it('validates request horizon, metric and resolution', async () => {
    for (const q of [
      { horizon: 'NaN' },
      { horizon: 0 },
      { horizon: 13 },
      { metric: 'tourists' },
      { granularity: 'weekly' },
    ])
      expect((await validate(plainToInstance(AnalysisQueryDto, q))).length).toBeGreaterThan(0)
  })
})

describe('Forecast service orchestration', () => {
  it('keeps reviewed observations available if factor import fails without returning invented factors', async () => {
    const { AnalyticsService: analyticsServiceClass } = await import('./analytics.service')
    const { AnalyticsStore: analyticsStoreClass } = await import('./analytics.store')
    const store = {
      importBundle: jest.fn().mockResolvedValue(false),
      loadBundle: jest.fn().mockResolvedValue(bundle),
      importFactors: jest.fn().mockRejectedValue(new Error('factor store unavailable')),
      saveRun: jest.fn().mockResolvedValue(undefined),
    }
    process.env.FLOWTRIP_ROOT = root
    const service = new analyticsServiceClass(
      store as unknown as InstanceType<typeof analyticsStoreClass>,
    )
    await service.onModuleInit()
    const historical = await service.analyze('test-user', new AnalysisQueryDto())
    expect(historical.observations).toHaveLength(11)
    expect(() => service.factorSeries(new AnalysisQueryDto())).toThrow(
      'Перевірені чинники недоступні',
    )
  })
  it('keeps verified history available when Python fails and never substitutes a forecast', async () => {
    const { AnalyticsService: analyticsServiceClass } = await import('./analytics.service')
    const { AnalyticsStore: analyticsStoreClass } = await import('./analytics.store')
    const { default: axios } = await import('axios')
    const mockStore = {
      importBundle: jest.fn().mockResolvedValue(false),
      importFactors: jest.fn().mockResolvedValue(undefined),
      loadBundle: jest.fn().mockResolvedValue(bundle),
      saveRun: jest.fn().mockResolvedValue(undefined),
    }
    const service = new analyticsServiceClass(
      mockStore as unknown as InstanceType<typeof analyticsStoreClass>,
    )
    process.env.FLOWTRIP_ROOT = root
    await service.onModuleInit()
    const failure = jest.spyOn(axios, 'post').mockRejectedValue(new Error('offline'))
    const historical = await service.analyze(
      'test-user',
      Object.assign(new AnalysisQueryDto(), { mode: 'historical' }),
    )
    expect(historical.observations).toHaveLength(11)
    expect(failure).not.toHaveBeenCalled()
    await expect(
      service.analyze('test-user', Object.assign(new AnalysisQueryDto(), { mode: 'forecast' })),
    ).rejects.toThrow('Forecasting service unavailable')
    expect(mockStore.saveRun).toHaveBeenCalledTimes(1)
    failure.mockRestore()
  })
  it('visible historical range cannot rescale or change model inputs or cached outputs', async () => {
    const { AnalyticsService: analyticsServiceClass } = await import('./analytics.service')
    const { AnalyticsStore: analyticsStoreClass } = await import('./analytics.store')
    const { default: axios } = await import('axios')
    const mockStore = {
      importBundle: jest.fn().mockResolvedValue(false),
      importFactors: jest.fn().mockResolvedValue(undefined),
      loadBundle: jest.fn().mockResolvedValue(bundle),
      saveRun: jest.fn().mockResolvedValue(undefined),
    }
    const service = new analyticsServiceClass(
      mockStore as unknown as InstanceType<typeof analyticsStoreClass>,
    )
    process.env.FLOWTRIP_ROOT = root
    await service.onModuleInit()
    const call = jest.spyOn(axios, 'post').mockResolvedValue({ data: forecast() })
    const a = await service.analyze(
      'test-user',
      Object.assign(new AnalysisQueryDto(), { mode: 'forecast' }),
    )
    const b = await service.analyze(
      'test-user',
      Object.assign(new AnalysisQueryDto(), { mode: 'forecast', from: '2020-01-01' }),
    )
    expect(a.forecast.points).toEqual(b.forecast.points)
    expect(a.forecast.points[0].value).toBe(123.456789)
    expect(b.observations).toHaveLength(6)
    expect(call).toHaveBeenCalledTimes(1)
    expect(call.mock.calls[0][1]).toMatchObject({ observations: history })
    call.mockRestore()
  })
})
