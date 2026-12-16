import { isModelInput, loadFactors } from './factors'
import { resolve } from 'path'

describe('Reviewed factor snapshot', () => {
  const root = resolve(__dirname, '../../..')
  it('validates raw checksums and separates derived weather from target counts', () => {
    const f = loadFactors(root)
    expect(f.records.filter(isModelInput)).toHaveLength(3266)
    expect(new Set(f.records.map((r) => r.indicator)).size).toBe(12)
    expect(
      f.records
        .filter((r) => r.indicator === 'temperature_mean')
        .every((r) => r.status === 'ESTIMATED'),
    ).toBe(true)
    expect(
      f.records.some((r) => r.indicator === 'temperature_mean' && r.value !== null && r.value < 0),
    ).toBe(true)
    expect(f.records.filter((r) => r.indicator === 'reporting_tax_agents')).toHaveLength(250)
    expect(
      f.records
        .filter((r) => r.indicator === 'reporting_tax_agents')
        .every((r) => r.granularity === 'quarterly'),
    ).toBe(true)
    expect(
      f.records.some((r) => ['arrivals', 'taxable_accommodation_nights'].includes(r.indicator)),
    ).toBe(false)
  })
})
