import type { DatasetBundle, FactorBundle, Metric } from '@flowtrip/shared'
import { mergeTourismIndex } from './tourism-index'

const rows = (metric: string, values: Array<number | null>, regionId = 'lviv'): unknown[] =>
  values.map((value, i) => ({
    id: `${regionId}-${metric}-${i}`,
    regionId,
    metric: metric as Metric,
    indicator: metric,
    granularity: 'annual',
    periodStart: `${2021 + i}-01-01`,
    value,
    status: value === null ? 'SUPPRESSED' : 'OBSERVED',
  }))
const run = (observations: unknown[], records: unknown[] = []): Array<number | null> => {
  const base = {
    version: 'a',
    regions: [{ id: 'lviv' }],
    sources: [{ id: 's', retrievedAt: 'now' }],
    observations,
  } as unknown as DatasetBundle
  return mergeTourismIndex(base, {
    version: 'b',
    records,
  } as unknown as FactorBundle)
    .observations.filter((o) => o.metric === 'tourism_index')
    .map((o) => (o.value === null ? null : Math.round(o.value * 10) / 10))
}

describe('tourism index', () => {
  it('follows a single component exactly, also across an unpublished year', () => {
    expect(run(rows('arrivals', [100, 150, 75]))).toEqual([100, 150, 75])
    expect(run(rows('arrivals', [100, null, 150]))).toEqual([100, null, 150])
  })
  it('lowers the index when alerts grow and raises it when demand grows', () => {
    const flat = rows('arrivals', [100, 100])
    expect(run(flat, rows('air_alert_hours', [100, 200]))[1]).toBeLessThan(100)
    expect(run(flat, rows('air_alert_hours', [200, 100]))[1]).toBeGreaterThan(100)
    expect(run(flat)).toEqual([100, 100])
  })
  it('ignores wage growth that only matches inflation', () => {
    const records = [
      ...rows('average_wage', [100, 110]),
      ...rows('cpi_growth', [0, 10], 'ukraine-total'),
    ]
    expect(run(rows('arrivals', [100, 100]), records)).toEqual([100, 100])
  })
  it('publishes nothing without the 2021 reference', () => {
    expect(run(rows('arrivals', [null, 100, 120]))).toEqual([null, null, null])
  })
  it('uses quarters only when the whole year is published', () => {
    const quarter = (year: number, q: number, value: number): unknown => ({
      ...(rows('taxable_accommodation_nights', [value])[0] as object),
      granularity: 'quarterly',
      periodStart: `${year}-${String(q * 3 + 1).padStart(2, '0')}-01`,
    })
    const year = (y: number, value: number, count = 4): unknown[] =>
      Array.from({ length: count }, (_, q) => quarter(y, q, value))
    const flat = rows('arrivals', [100, 100])
    expect(run([...flat, ...year(2021, 10), ...year(2022, 20)])[1]).toBeGreaterThan(100)
    expect(run([...flat, ...year(2021, 10), ...year(2022, 20, 3)])).toEqual([100, 100])
  })
})
