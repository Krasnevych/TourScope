import { expect, it } from 'vitest'
import { coverageYears, coverageRanges, statusLabel } from './coverage'
it('compresses observed years without filling gaps or counting estimates', () => {
  const rows = [
    2000,
    2005,
    2007,
    2008,
    2009,
    2010,
    ...Array.from({ length: 11 }, (_, i) => 2015 + i),
  ].map((y) => ({ periodStart: y + '-01-01', status: 'OBSERVED' as const }))
  expect(
    coverageRanges([...rows, rows[0], { periodStart: '2006-01-01', status: 'ESTIMATED' }]),
  ).toBe('2000, 2005, 2007–2010, 2015–2025')
  expect(coverageRanges([])).toBe('—')
  expect(statusLabel.SUPPRESSED).toBe('Приховано джерелом')
})
it('keeps absent years visible between covered ones', () => {
  const row = (year: number, status: 'OBSERVED' | 'MISSING') => ({
    periodStart: `${year}-01-01`,
    status,
  })
  expect(coverageYears([row(2000, 'OBSERVED'), row(2002, 'MISSING')])).toEqual([
    { year: 2000, observed: true },
    { year: 2001, observed: false },
    { year: 2002, observed: false },
  ])
})
