import { describe, it, expect } from 'vitest'
import { demandPresentation } from './demandChart'
describe('Honest chart continuity', () => {
  it('connects forecast endpoints without inserting an observation or changing predictions', () => {
    const rows = [
      { period: '2025-01-01', observed: 100 },
      { period: '2026-01-01', observed: null },
      { period: '2027-01-01', forecast: 123.456789 },
    ]
    const before = JSON.stringify(rows)
    const p = demandPresentation(rows)
    expect(p.gaps).toEqual([
      { start: '2026-01-01', end: '2026-01-01', left: '2025-01-01', right: '2027-01-01' },
    ])
    expect(p.connectors[0]).toEqual({
      from: { x: '2025-01-01', y: 100 },
      to: { x: '2027-01-01', y: 123.456789 },
      kind: 'forecast',
    })
    expect(JSON.stringify(rows)).toBe(before)
  })
  it('never bridges missing historical observations with an observed line', () => {
    const p = demandPresentation([
      { period: '2000', observed: 10 },
      { period: '2001' },
      { period: '2002', observed: 12 },
    ])
    expect(p.gaps).toHaveLength(1)
    expect(p.connectors).toHaveLength(0)
  })
  it('connects observed, estimated and forecast points with distinct visual roles', () => {
    const p = demandPresentation([
      { period: '2026-04-01', observed: 28 },
      { period: '2026-07-01', estimate: 29 },
      { period: '2026-10-01' },
      { period: '2027-01-01', forecast: 30 },
    ])
    expect(p.connectors.map((c) => c.kind)).toEqual(['estimate', 'forecast'])
    expect(p.gaps[0].start).toBe('2026-10-01')
  })
  it('retains genuine zeros as values, not gaps', () => {
    expect(
      demandPresentation([
        { period: '2025', observed: 0 },
        { period: '2026', forecast: 0 },
      ]).gaps,
    ).toHaveLength(0)
  })
})
