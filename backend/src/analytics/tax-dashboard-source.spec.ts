import { resolve, join } from 'path'
import { readFileSync, mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { loadVerifiedBundle } from './dataset'
import { mergeAdditional } from './additional-source'
import { mergeTaxDashboard } from './tax-dashboard-source'
import { mapValues, intelligence } from './intelligence'
const root = resolve(__dirname, '../../..')
const base = loadVerifiedBundle(root)
describe('Direct public DPS source', () => {
  it('prefers 250 current quarters without double counting older same-lineage republications', () => {
    const b = mergeTaxDashboard(root, mergeAdditional(root, base))
    expect(b.observations).toHaveLength(1836)
    expect(b.observations.filter((o) => o.sourceId === 'dps-public-dashboard')).toHaveLength(250)
    expect(b.observations.filter((o) => o.sourceId === 'dart-tax-declarations')).toHaveLength(1)
    const rows = b.observations.filter(
      (o) => o.regionId === 'lviv' && o.metric === 'taxable_accommodation_nights',
    )
    expect(rows).toHaveLength(10)
    expect(rows.find((o) => o.periodStart === '2026-01-01')?.value).toBe(523819)
    const f = {
      status: 'INSUFFICIENT_DATA',
      points: [],
    } as unknown as import('@flowtrip/shared').ForecastResult
    expect(intelligence(rows, f).seasonality).toHaveLength(4)
  })
  it('retains 28 directly reported Donetsk Q2 days without confusing this with accommodation arrivals', () => {
    const b = mergeTaxDashboard(root, mergeAdditional(root, base))
    expect(
      mapValues(b, 'taxable_accommodation_nights', 'quarterly').regions.find(
        (r) => r.regionId === 'donetsk',
      )?.value,
    ).toBe(28)
    expect(
      mapValues(b, 'arrivals', 'annual').regions.find((r) => r.regionId === 'donetsk')?.value,
    ).toBeNull()
  })
  it('rejects altered numerical observations even when normalized JSON remains well formed', () => {
    const extra = JSON.parse(
      readFileSync(join(root, 'data/tax-dashboard-observations.json'), 'utf8'),
    )
    const observation = extra.observations[0]
    const file = extra.sources[0].rawFiles.find(
      (f: { path: string }) => f.path === observation.rawFile,
    )
    const isolated = mkdtempSync(join(tmpdir(), 'tourscope-tax-'))
    try {
      const target = join(isolated, file.path)
      mkdirSync(resolve(target, '..'), { recursive: true })
      writeFileSync(target, readFileSync(join(root, file.path)))
      mkdirSync(join(isolated, 'data'), { recursive: true })
      extra.observations = [{ ...observation, value: observation.value + 1 }]
      extra.sources[0].rawFiles = [file]
      writeFileSync(join(isolated, 'data/tax-dashboard-observations.json'), JSON.stringify(extra))
      expect(() => mergeTaxDashboard(isolated, base)).toThrow('Tax quarter/value mismatch')
    } finally {
      rmSync(isolated, { recursive: true, force: true })
    }
  })
})
