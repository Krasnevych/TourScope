import { describe, expect, it } from 'vitest'
import type { Registry } from '../api/analytics'
import { metricWith, resolvePeriod, type PeriodPreset } from './period'

const choose = (preset: PeriodPreset, fromYear = '', toYear = '') => ({ preset, fromYear, toYear })
const annual = { first: '2015-01-01', last: '2025-01-01' }
const quarterly = { first: '2024-01-01', last: '2026-04-01' }

describe('period filter', () => {
  it('counts recent years from the last published period, not from today', () => {
    expect(resolvePeriod(choose('3years'), annual, 'annual')).toMatchObject({
      preset: '3years',
      from: '2023-01-01',
      to: undefined,
    })
    expect(resolvePeriod(choose('12months'), quarterly, 'quarterly').from).toBe('2025-07-01')
  })
  it('falls back when a preset has no meaning for the series', () => {
    expect(resolvePeriod(choose('12months'), annual, 'annual').preset).toBe('modern')
    expect(resolvePeriod(choose('all'), annual, 'annual').preset).toBe('modern')
    expect(
      resolvePeriod(choose('all'), { ...annual, archive: '2000-01-01' }, 'annual'),
    ).toMatchObject({ preset: 'all', from: '2000-01-01' })
    const month = { first: '2026-01-01', last: '2026-09-01' }
    expect(resolvePeriod(choose('custom'), month, 'monthly').presets).toHaveLength(1)
  })
  it('keeps custom years inside the data and in order', () => {
    const at = (from: string, to: string) => {
      const p = resolvePeriod(choose('custom', from, to), annual, 'annual')
      return [p.from, p.to]
    }
    expect(at('2018', '2020')).toEqual(['2018-01-01', '2020-12-31'])
    expect(at('2021', '2019')).toEqual(['2021-01-01', '2021-12-31'])
    expect(at('1990', '2099')).toEqual(['2015-01-01', undefined])
    expect(at('', '')).toEqual(['2015-01-01', undefined])
  })
  it('finds a metric for a resolution only where the series is longer than one period', () => {
    const registry = {
      metrics: ['arrivals', 'taxable_accommodation_nights'],
      capabilities: [
        { regionId: 'lviv', metric: 'arrivals', granularities: ['annual'], ranges: { annual } },
        {
          regionId: 'lviv',
          metric: 'taxable_accommodation_nights',
          granularities: ['quarterly'],
          ranges: { quarterly },
        },
        {
          regionId: 'ukraine-total',
          metric: 'taxable_accommodation_nights',
          granularities: ['quarterly'],
          ranges: { quarterly: { first: '2026-01-01', last: '2026-01-01' } },
        },
      ],
    } as unknown as Registry
    expect(metricWith(registry, ['lviv'], 'quarterly')).toBe('taxable_accommodation_nights')
    expect(metricWith(registry, ['ukraine-total'], 'quarterly')).toBeUndefined()
    expect(metricWith(registry, ['lviv', 'ukraine-total'], 'annual')).toBeUndefined()
  })
})
