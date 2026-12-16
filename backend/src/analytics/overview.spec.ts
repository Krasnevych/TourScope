import type { FactorBundle, ForecastResult, Observation } from '@flowtrip/shared'
import { overview } from './overview'

const row = (regionId: string, year: number, value: number) => ({
  regionId,
  granularity: 'annual',
  periodStart: `${year}-01-01`,
  status: 'OBSERVED',
  value,
})
const observations = [100, 300, 200].map((v, i) => row('lviv', 2023 + i, v))
const forecast = { points: [{ periodStart: '2026-01-01', value: 500 }] }
const factor = (indicator: string, regionId: string, values: number[]) =>
  values.map((v, i) => ({ ...row(regionId, 2023 + i, v), indicator }))
const factors = {
  definitions: {
    usd_uah: { name: 'Курс', unit: 'UAH_per_USD' },
    fuel_price: { name: 'Бензин', unit: 'UAH_per_litre' },
    temperature_mean: { name: 'Температура', unit: 'celsius' },
    average_wage: { name: 'Зарплата', unit: 'UAH' },
  },
  records: [
    ...factor('usd_uah', 'ukraine-total', [40, 41, 42]),
    ...factor('fuel_price', 'lviv', [50, 60]),
    ...factor('temperature_mean', 'lviv', [-1, 2, 1]),
    ...factor('average_wage', 'kharkiv', [10, 20, 30]),
  ],
}
const run = () =>
  overview(
    observations as unknown as Observation[],
    forecast as unknown as ForecastResult,
    factors as unknown as FactorBundle,
  )

describe('Overview of demand and factors', () => {
  it('measures demand and its forecast from the same first period', () => {
    const [demand] = run()
    expect(demand.points.map((p) => p.changePct && Math.round(p.changePct))).toEqual([
      0, 200, 100, 400,
    ])
    expect(demand.points.map((p) => p.forecast)).toEqual([false, false, false, true])
    expect(demand.latest.value).toBe(200)
    expect(demand.latest.change).toBeCloseTo(-33.33, 1)
  })
  it('accumulates inflation and starts when nearly all factors have data', () => {
    const years = [2021, 2022, 2023, 2024, 2025]
    const result = overview(
      years.map((y) => row('lviv', y, 100)) as unknown as Observation[],
      { points: [] } as unknown as ForecastResult,
      {
        definitions: { cpi_growth: { name: 'ІСЦ', unit: 'percent_change' } },
        records: factor('cpi_growth', 'ukraine-total', [50, 10, 10]),
      } as unknown as FactorBundle,
    )
    expect(result[0].points[0].periodStart).toBe('2023-01-01')
    expect(result[1].points.map((p) => Math.round(p.changePct!))).toEqual([0, 10, 21])
  })
  it('never borrows another region, drops two-point lines and marks national series', () => {
    const result = run()
    expect(result.map((s) => [s.id, s.scope])).toEqual([
      ['demand', 'region'],
      ['usd_uah', 'country'],
      ['temperature_mean', 'region'],
    ])
    expect(result[2].points.every((p) => p.changePct === null)).toBe(true)
    expect(result[2].latest).toMatchObject({ change: -1, changeUnit: 'unit' })
  })
})
