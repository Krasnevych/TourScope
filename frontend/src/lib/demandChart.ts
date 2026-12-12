import type { Granularity } from '@flowtrip/shared'
export interface DemandRow {
  period: string
  observed?: number | null
  estimate?: number | null
  forecast?: number | null
}
export function demandPresentation(rows: DemandRow[]) {
  const hasValue = (r: DemandRow) =>
    [r.observed, r.estimate, r.forecast].some((v) => typeof v === 'number' && Number.isFinite(v))
  const gaps: Array<{ start: string; end: string; left: string; right: string }> = []
  for (let i = 0; i < rows.length; i++)
    if (!hasValue(rows[i])) {
      const start = i
      while (i + 1 < rows.length && !hasValue(rows[i + 1])) i++
      gaps.push({
        start: rows[start].period,
        end: rows[i].period,
        left: rows[Math.max(0, start - 1)].period,
        right: rows[Math.min(rows.length - 1, i + 1)].period,
      })
    }
  const observed = rows.filter((r) => r.observed !== null && r.observed !== undefined)
  const latest = observed.at(-1)
  const predictions = rows
    .filter(
      (r) =>
        (r.estimate !== null && r.estimate !== undefined) ||
        (r.forecast !== null && r.forecast !== undefined),
    )
    .filter((r) => !latest || r.period > latest.period)
  const anchors = [
    ...(latest ? [{ period: latest.period, value: latest.observed!, kind: 'observed' }] : []),
    ...predictions.map((r) => ({
      period: r.period,
      value: r.forecast ?? r.estimate!,
      kind: r.forecast !== null && r.forecast !== undefined ? 'forecast' : 'estimate',
    })),
  ]
  const connectors = anchors.slice(1).flatMap((p, i) => {
    const previous = anchors[i]
    const between = rows.some(
      (r) => r.period > previous.period && r.period < p.period && !hasValue(r),
    )
    return previous.kind !== p.kind || between
      ? [
          {
            from: { x: previous.period, y: previous.value },
            to: { x: p.period, y: p.value },
            kind: p.kind,
          },
        ]
      : []
  })
  return { gaps, connectors }
}
export function gapPeriod(period: string, granularity: Granularity): string {
  if (granularity === 'annual') return period.slice(0, 4)
  if (granularity === 'quarterly')
    return `${Math.ceil(Number(period.slice(5, 7)) / 3)} кв. ${period.slice(0, 4)}`
  return new Intl.DateTimeFormat('uk-UA', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(period + 'T00:00:00Z'))
}
