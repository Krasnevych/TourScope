import { resolve } from 'path'
import { mergeHistorical } from './historical-source'
import { loadVerifiedBundle } from './dataset'
import { mergeAdditional } from './additional-source'
import { mergeTaxDashboard } from './tax-dashboard-source'
import { intelligence } from './intelligence'
import type { ForecastResult } from '@flowtrip/shared'
describe('Official historical hotel expansion', () => {
  const root = resolve(__dirname, '../../..')
  const original = mergeTaxDashboard(root, mergeAdditional(root, loadVerifiedBundle(root)))
  it('adds 68 verified counts without replacing modern coverage or manufacturing missing years', () => {
    const b = mergeHistorical(root, original)
    expect(b.observations).toHaveLength(1904)
    const archive = b.observations.filter((r) => r.periodStart < '2011')
    expect(archive).toHaveLength(68)
    expect(
      archive.find(
        (r) => r.regionId === 'dnipro' && r.metric === 'arrivals' && r.periodStart === '2000-01-01',
      )?.value,
    ).toBe(194900)
    expect(
      archive.find(
        (r) => r.regionId === 'lviv' && r.metric === 'arrivals' && r.periodStart === '2010-01-01',
      )?.value,
    ).toBe(353167)
    expect(archive.some((r) => r.regionId === 'lviv' && r.periodStart === '2001-01-01')).toBe(false)
    expect(b.observations.filter((r) => r.periodStart >= '2015')).toEqual(original.observations)
  })
  it('rejects overlapping archive reimport instead of double counting', () => {
    const b = mergeHistorical(root, original)
    expect(() => mergeHistorical(root, b)).toThrow('overlapping')
  })
  it('never sums historical hotels and modern collective accommodation as one comparable total', () => {
    const b = mergeHistorical(root, original)
    const records = b.observations.filter(
      (r) => r.regionId === 'lviv' && r.metric === 'arrivals' && r.granularity === 'annual',
    )
    const f = { points: [], status: 'UNSUPPORTED' } as unknown as ForecastResult
    expect(intelligence(records, f).historicalTotal).toBeNull()
    expect(intelligence(records, f).historicalTotalIsPartial).toBe(true)
  })
})
