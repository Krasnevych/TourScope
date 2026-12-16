import type {
  FactorBundle,
  ForecastResult,
  Observation,
  Overview,
  OverviewSeries,
} from '@flowtrip/shared'

type Point = { periodStart: string; value: number; forecast: boolean }
// Percent of a temperature or of another percentage has no meaning.
const absoluteChange = new Set(['temperature_mean', 'cpi_growth'])

const names: Record<string, string> = {
  hospitality_wage: 'Зарплата в готелях',
  reporting_tax_agents: 'Податкові агенти',
  usd_uah: 'Курс долара',
  cpi_growth: 'Інфляція',
  temperature_mean: 'Температура',
  precipitation_sum: 'Опади',
}
type Raw = Pick<OverviewSeries, 'id' | 'name' | 'unit' | 'scope'> & { points: Point[] }

function latest(id: string, known: Point[]): OverviewSeries['latest'] {
  const last = known.at(-1)!
  const yearAgo = `${Number(last.periodStart.slice(0, 4)) - 1}${last.periodStart.slice(4)}`
  const before = known.find((p) => p.periodStart === yearAgo)
  const absolute = absoluteChange.has(id)
  const change =
    !before || (!absolute && before.value <= 0)
      ? null
      : absolute
        ? last.value - before.value
        : (last.value / before.value - 1) * 100
  return {
    periodStart: last.periodStart,
    value: last.value,
    change,
    changeUnit: absolute ? 'unit' : '%',
  }
}

/** Percent since the first point; inflation accumulates into a price level, temperature has no percent. */
function changes(id: string, points: Point[]): Array<number | null> {
  if (id === 'temperature_mean') return points.map(() => null)
  if (id === 'cpi_growth') {
    let level = 1
    return points.map((p, i) => {
      if (i) level *= 1 + p.value / 100
      return (level - 1) * 100
    })
  }
  const base = points[0]?.value
  return points.map((p) => (base > 0 ? (p.value / base - 1) * 100 : null))
}

/** The earliest demand period where nearly every factor already has data, so the lines start together. */
function commonStart(demand: Point[], factors: Raw[]): string {
  const known = demand.filter((p) => !p.forecast)
  const drawable = factors.filter((s) => s.id !== 'temperature_mean')
  const start = known
    .slice(0, -2)
    .find(
      (p) =>
        drawable.filter((s) => s.points.some((x) => x.periodStart === p.periodStart)).length >=
        drawable.length * 0.8,
    )
  return (start ?? known[0]).periodStart
}

/** Demand, its forecast and the context factors of one region as change since a common period. */
export function overview(
  observations: Observation[],
  forecast: ForecastResult,
  factors: FactorBundle | undefined,
  to?: string,
): Overview {
  const known: Point[] = observations
    .filter((o) => o.status === 'OBSERVED' && o.value !== null)
    .map((o) => ({ periodStart: o.periodStart, value: o.value!, forecast: false }))
  if (known.length < 3 || !factors) return []
  const { regionId, granularity, periodStart: first } = observations[0]
  const demand: Raw = {
    id: 'demand',
    name: 'Попит',
    unit: 'count',
    scope: 'region',
    points: [
      ...known,
      ...forecast.points.map((p) => ({
        periodStart: p.periodStart,
        value: p.value,
        forecast: true,
      })),
    ],
  }
  const context = Object.entries(factors.definitions)
    .map(([id, d]): Raw => {
      const rows = factors.records.filter(
        (r) =>
          r.indicator === id &&
          r.granularity === granularity &&
          r.value !== null &&
          r.periodStart >= first &&
          (!to || r.periodStart <= to),
      )
      // Only indicators published solely for the country may stand in for a region.
      const national = !factors.records.some(
        (r) => r.indicator === id && r.regionId !== 'ukraine-total',
      )
      const used = national ? rows : rows.filter((r) => r.regionId === regionId)
      return {
        id,
        name: names[id] ?? d.name,
        unit: d.unit,
        scope: used[0]?.regionId === 'ukraine-total' ? 'country' : 'region',
        points: used
          .map((r) => ({ periodStart: r.periodStart, value: r.value!, forecast: false }))
          .sort((a, b) => a.periodStart.localeCompare(b.periodStart)),
      }
    })
    .filter((s) => s.points.length >= 3)
  if (!context.length) return []
  const start = commonStart(demand.points, context)
  return [demand, ...context]
    .map((s) => {
      const points = s.points.filter((p) => p.periodStart >= start)
      const pct = changes(s.id, points)
      return {
        ...s,
        points: points.map((p, i) => ({ ...p, changePct: pct[i] })),
        latest: latest(
          s.id,
          s.points.filter((p) => !p.forecast),
        ),
      }
    })
    .filter((s) => s.id === 'demand' || s.points.length >= 3)
}
