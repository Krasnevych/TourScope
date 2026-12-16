import type { Observation, QualityStatus, Granularity } from '@flowtrip/shared'
export const statusLabel: Record<QualityStatus, string> = {
  OBSERVED: 'Є дані',
  ESTIMATED: 'Оцінка',
  MISSING: 'Немає даних',
  SUPPRESSED: 'Приховано джерелом',
  NOT_APPLICABLE: 'Не застосовується',
}
export function coverageRanges(rows: Pick<Observation, 'periodStart' | 'status'>[]): string {
  const years = [
    ...new Set(
      rows.filter((r) => r.status === 'OBSERVED').map((r) => Number(r.periodStart.slice(0, 4))),
    ),
  ].sort((a, b) => a - b)
  const ranges: string[] = []
  for (let i = 0; i < years.length; i++) {
    const start = years[i]
    while (i + 1 < years.length && years[i + 1] === years[i] + 1) i++
    ranges.push(start === years[i] ? String(start) : start + '–' + years[i])
  }
  return ranges.join(', ') || '—'
}
export function coveragePeriod(date: string | null | undefined, g: Granularity): string {
  if (!date) return '—'
  const year = date.slice(0, 4)
  return g === 'annual'
    ? year
    : g === 'quarterly'
      ? Math.ceil(Number(date.slice(5, 7)) / 3) + ' кв. ' + year
      : date.slice(0, 7)
}
export function coverageYears(rows: Pick<Observation, 'periodStart' | 'status'>[]) {
  const years = rows.map((r) => Number(r.periodStart.slice(0, 4)))
  if (!years.length) return []
  const first = Math.min(...years)
  const observed = new Set(
    rows.filter((r) => r.status === 'OBSERVED').map((r) => Number(r.periodStart.slice(0, 4))),
  )
  return Array.from({ length: Math.max(...years) - first + 1 }, (_, i) => ({
    year: first + i,
    observed: observed.has(first + i),
  }))
}
