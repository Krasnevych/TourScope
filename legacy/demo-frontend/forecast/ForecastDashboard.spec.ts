import { describe, expect, it, vi } from 'vitest'
import type { ForecastResponse, TimeSeriesPoint } from '@flowtrip/shared'
import { buildDemandStats, buildTrajectory } from './ForecastDashboard'

const officialHistorical: TimeSeriesPoint[] = [
  { year: 2015, month: 12, value: 25_935_327, isMartialLawGap: false },
  { year: 2016, month: 12, value: 26_526_045, isMartialLawGap: false },
  { year: 2017, month: 12, value: 26_765_947, isMartialLawGap: false },
  { year: 2018, month: 12, value: 17_668_844, isMartialLawGap: false },
  { year: 2019, month: 12, value: 18_459_138, isMartialLawGap: false },
  { year: 2020, month: 12, value: 9_142_525, isMartialLawGap: false },
  { year: 2021, month: 12, value: 10_666_651, isMartialLawGap: false },
  { year: 2022, month: 12, value: 5_053_728, isMartialLawGap: false },
  { year: 2023, month: 12, value: 6_337_199, isMartialLawGap: false },
  { year: 2024, month: 12, value: 6_747_483, isMartialLawGap: false },
]

const datedForecast: ForecastResponse = {
  regionId: 'lviv',
  modelType: 'HOLT_WINTERS',
  generatedAt: '2026-06-04T00:00:00.000Z',
  dataGapWarning: false,
  gapNote: null,
  points: [
    {
      year: 2025,
      month: 1,
      point: 30_000_000,
      ci80Lo: 25_000_000,
      ci80Hi: 35_000_000,
      ci95Lo: 20_000_000,
      ci95Hi: 40_000_000,
    },
    {
      year: 2026,
      month: 5,
      point: 28_000_000,
      ci80Lo: 23_000_000,
      ci80Hi: 33_000_000,
      ci95Lo: 18_000_000,
      ci95Hi: 38_000_000,
    },
    {
      year: 2026,
      month: 6,
      point: 10_000_000,
      ci80Lo: 6_000_000,
      ci80Hi: 14_000_000,
      ci95Lo: 4_000_000,
      ci95Hi: 16_000_000,
    },
    {
      year: 2026,
      month: 7,
      point: 20_000_000,
      ci80Lo: 14_000_000,
      ci80Hi: 26_000_000,
      ci95Lo: 11_000_000,
      ci95Hi: 29_000_000,
    },
  ],
}

describe('ForecastDashboard chart transformation', () => {
  it('passes ten non-flat historical years to the chart', () => {
    vi.spyOn(console, 'debug').mockImplementation(() => undefined)

    const chartData = buildTrajectory(officialHistorical)
    const values = chartData.map((point) => point.historical)
    const byYear = new Map(
      chartData.map((point) => [Number(point.key.slice(0, 4)), point.historical]),
    )

    expect(chartData).toHaveLength(10)
    expect(byYear.get(2015)).toBe(25_935.3)
    expect(byYear.get(2022)).toBe(5_053.7)
    expect(byYear.get(2024)).toBe(6_747.5)
    expect(new Set(values).size).toBeGreaterThan(1)
    expect((byYear.get(2017) ?? 0) - (byYear.get(2022) ?? 0)).toBeGreaterThan(20_000)
  })

  it('starts the forecast immediately after official data ends and connects the lines', () => {
    vi.spyOn(console, 'debug').mockImplementation(() => undefined)

    const chartData = buildTrajectory(officialHistorical, datedForecast)
    const forecastRows = chartData.filter((point) => point.confidenceRange !== undefined)
    const lastHistorical = chartData.find((point) => point.key === '2024-12')

    expect(forecastRows.map((point) => point.key)).toEqual([
      '2025-01',
      '2026-05',
      '2026-06',
      '2026-07',
    ])
    expect(lastHistorical?.forecast).toBe(lastHistorical?.historical)
    expect(lastHistorical?.confidenceRange).toBeUndefined()
    expect(forecastRows[0].forecast).toBe(lastHistorical?.historical)
    expect(forecastRows[0].confidenceRange).toEqual([5_622.9, 7_872.1])
  })

  it('calculates peak and weakest period only from current and future forecasts', () => {
    const stats = buildDemandStats(datedForecast, officialHistorical, '2026-06')

    expect(stats.peak).toMatchObject({ year: 2026, month: 7 })
    expect(stats.peak?.point).toBeCloseTo(4_498_322)
    expect(stats.weakest).toMatchObject({ year: 2026, month: 6 })
    expect(stats.weakest?.point).toBeCloseTo(2_249_161)
  })
})
