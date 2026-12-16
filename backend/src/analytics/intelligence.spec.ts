import { resolve } from 'path'
import type { DatasetBundle, ForecastResult, Observation } from '@flowtrip/shared'
import { dataRanges, summarize } from './analytics.service'
import { mapValues, intelligence } from './intelligence'
import { loadVerifiedBundle } from './dataset'
import { mergeAdditional } from './additional-source'
const root = resolve(__dirname, '../../..')
const base = loadVerifiedBundle(root)
describe('V2 map and source integrity', () => {
  it('keeps all 27 administrative entities and national aggregate distinct', () => {
    const map = mapValues(base, 'arrivals', 'annual')
    expect(map.regions).toHaveLength(28)
    expect(new Set(map.regions.map((r) => r.regionId)).size).toBe(28)
    expect(map.regions.find((r) => r.regionId === 'crimea')?.value).toBeNull()
    expect(map.regions.find((r) => r.regionId === 'kyiv-city')).toBeDefined()
    expect(map.regions.find((r) => r.regionId === 'kyiv-oblast')).toBeDefined()
  })
  it('does not show stale Donetsk observation as demand in the common map period', () => {
    const map = mapValues(base, 'overnight_stays', 'annual')
    const d = map.regions.find((r) => r.regionId === 'donetsk')!
    expect(d.periodStart).toBe('2025-01-01')
    expect(d.value).toBeNull()
    expect(d.latestObservedPeriod).toBe('2021-12-31')
  })
  it('never sums oblasts into independently published national values', () => {
    const map = mapValues(base, 'arrivals', 'annual')
    const raw = base.observations.find(
      (o) =>
        o.regionId === 'ukraine-total' && o.metric === 'arrivals' && o.periodStart === '2025-01-01',
    )!
    expect(map.regions.find((o) => o.regionId === 'ukraine-total')?.value).toBe(raw.value)
  })
  it('imports direct quarterly taxable nights with lineage and no cumulative duplication', () => {
    const combined = mergeAdditional(root, base)
    expect(combined.observations.length - base.observations.length).toBe(45)
    const map = mapValues(combined, 'taxable_accommodation_nights', 'quarterly')
    expect(map.periodLabel).toBe('2026-04-01')
    expect(map.regions.find((r) => r.regionId === 'donetsk')?.value).toBeNull()
    expect(map.regions.find((r) => r.regionId === 'ukraine-total')?.value).toBeNull()
    expect(map.regions.find((r) => r.regionId === 'lviv')?.value).toBeGreaterThan(0)
  })
  it('never creates monthly observations from quarterly publications', () => {
    const combined = mergeAdditional(root, base)
    expect(
      combined.observations.filter(
        (o) => o.metric === 'taxable_accommodation_nights' && o.granularity === 'monthly',
      ),
    ).toHaveLength(0)
  })
})

describe('Authoritative dashboard summaries', () => {
  const noForecast = {
    status: 'INSUFFICIENT_DATA',
    points: [],
  } as unknown as import('@flowtrip/shared').ForecastResult
  it('does not sum across coverage/methodological changes', () => {
    const rows = base.observations.filter(
      (o) => o.regionId === 'lviv' && o.metric === 'arrivals' && o.granularity === 'annual',
    )
    expect(intelligence(rows, noForecast).historicalTotal).toBeNull()
    expect(intelligence(rows, noForecast).historicalTotalIsPartial).toBe(true)
  })
  it('sorts observations chronologically and never invents annual seasonality', () => {
    const rows = base.observations.filter(
      (o) =>
        o.regionId === 'lviv' &&
        o.metric === 'arrivals' &&
        o.periodStart >= '2022-01-01' &&
        o.granularity === 'annual',
    )
    const result = intelligence([...rows].reverse(), noForecast)
    expect(result.historicalPeriod).toEqual(['2022-01-01', '2025-12-31'])
    expect(result.seasonality).toEqual([])
    expect(result.historicalTotal).toBe(rows.reduce((sum, o) => sum + o.value!, 0))
  })
  it('does not present a completed old forecast period as a future peak', () => {
    const f = {
      ...noForecast,
      points: [
        { periodStart: '2020-01-01', value: 900 },
        { periodStart: '2099-01-01', value: 100 },
      ],
    } as unknown as import('@flowtrip/shared').ForecastResult
    expect(intelligence([], f).forecastPeak?.periodStart).toBe('2099-01-01')
  })
})

describe('Common-period rankings', () => {
  it('excludes unavailable regions and national totals and reverses order explicitly', () => {
    const m = mapValues(base, 'arrivals', 'annual')
    expect(m.rankings.highest).toHaveLength(5)
    expect(
      m.rankings.highest.every(
        (r) => r.value !== null && r.regionId !== 'ukraine-total' && r.regionId !== 'donetsk',
      ),
    ).toBe(true)
    expect(m.rankings.highest[0].value).toBeGreaterThanOrEqual(m.rankings.highest[1].value!)
    expect(m.rankings.lowest[0].value).toBeLessThanOrEqual(m.rankings.lowest[1].value!)
  })
})

describe('Unresolved publication revisions', () => {
  it('preserves direct quarter values but withholds a conflicting combined total', () => {
    const combined = mergeAdditional(root, base)
    const rows = combined.observations.filter(
      (o) => o.regionId === 'lviv' && o.metric === 'taxable_accommodation_nights',
    )
    expect(rows.map((o) => o.value)).toEqual([525942, 576178])
    expect(rows[0].qualityFlags).toContain('REVISION_CONFLICT')
    const f = {
      status: 'INSUFFICIENT_DATA',
      points: [],
    } as unknown as import('@flowtrip/shared').ForecastResult
    expect(intelligence(rows, f).historicalTotal).toBeNull()
    expect(intelligence(rows.slice(1), f).historicalTotal).toBe(576178)
  })
})
describe('visible period', () => {
  const row = (year: number, value: number): Observation =>
    ({
      regionId: 'lviv',
      metric: 'arrivals',
      unit: 'count',
      granularity: 'annual',
      periodStart: `${year}-01-01`,
      periodEnd: `${year}-12-31`,
      value,
      status: 'OBSERVED',
      sourceId: 's',
      coverage: 'c',
      methodologicalVersion: 'm',
    }) as Observation
  it('keeps the yearly change when the period shows only the latest year', () => {
    const all = [row(2024, 100), row(2025, 110)]
    const none = { status: 'UNSUPPORTED', points: [] } as unknown as ForecastResult
    expect(summarize([all[1]], none, all).yoyChangePct).toBeCloseTo(10)
    expect(intelligence([all[1]], none, all).insights.join()).toContain('10%')
    const bundle = { version: 'v', regions: [{ id: 'lviv' }], observations: all }
    const map = mapValues(bundle as DatasetBundle, 'arrivals', 'annual', '2025-01-01')
    expect(map.regions[0].yoyChangePct).toBeCloseTo(10)
  })
  it('separates the current series from the archive', () => {
    const archive = { ...row(2000, 5), sourceId: 'lviv-hotels-2000-2010' }
    expect(dataRanges([archive, row(2024, 1), row(2025, 2)])).toEqual({
      annual: { first: '2024-01-01', last: '2025-01-01', archive: '2000-01-01' },
    })
    expect(dataRanges([archive])).toEqual({})
  })
})
