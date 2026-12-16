import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { OverviewSeries } from '@flowtrip/shared'
import { FactorOverview } from './FactorOverview'
vi.mock('recharts', () => {
  const C = () => null
  return {
    CartesianGrid: C,
    ComposedChart: C,
    Line: C,
    ReferenceLine: C,
    ResponsiveContainer: C,
    Tooltip: C,
    XAxis: C,
    YAxis: C,
  }
})
afterEach(cleanup)
const series = (id: string, unit: string, scope: 'region' | 'country'): OverviewSeries => ({
  id,
  name: id === 'usd_uah' ? 'Курс долара' : id,
  unit,
  scope,
  points: [{ periodStart: '2025-01-01', value: 42.5, changePct: 0, forecast: false }],
  latest: { periodStart: '2025-01-01', value: 42.5, change: 12.34, changeUnit: '%' },
})
it('shows real values, names the national scope and toggles factor lines', () => {
  render(
    <FactorOverview
      series={[series('usd_uah', 'UAH_per_USD', 'country'), series('demand', 'count', 'region')]}
      granularity="annual"
      demandName="Прибуття"
      regionName="Львівська область"
    />,
  )
  const rate = screen.getByRole('button', { name: /Курс долара/ })
  expect(rate.textContent).toContain('42,5 грн/$')
  expect(rate.textContent).toContain('+12,3% за рік · 2025 · Україна')
  fireEvent.click(rate)
  expect(rate.getAttribute('aria-pressed')).toBe('false')
  fireEvent.click(screen.getByRole('button', { name: 'Усі чинники' }))
  expect(rate.getAttribute('aria-pressed')).toBe('true')
})
it('keeps temperature as a card because it has no percent change', () => {
  render(
    <FactorOverview
      series={[
        series('demand', 'count', 'region'),
        {
          ...series('temperature_mean', 'celsius', 'region'),
          points: [{ periodStart: '2025-01-01', value: 9.7, changePct: null, forecast: false }],
          latest: { periodStart: '2025-01-01', value: 9.7, change: -0.01, changeUnit: 'unit' },
        },
        {
          ...series('retail_turnover', 'million_UAH', 'region'),
          latest: { periodStart: '2025-01-01', value: 200697, change: null, changeUnit: '%' },
        },
      ]}
      granularity="annual"
      demandName="Прибуття"
      regionName="Львівська область"
    />,
  )
  const weather = screen.getByRole('button', { name: /temperature_mean/ })
  expect(weather.getAttribute('aria-pressed')).toBe('false')
  expect(weather.textContent).toContain('0 °C за рік')
  expect(weather.textContent).not.toContain('−0')
  expect(screen.getByText('201 млрд грн')).toBeTruthy()
})
