import { createHash } from 'crypto'
import type { DatasetBundle, FactorBundle, Metric, Observation } from '@flowtrip/shared'

const VERSION = 'tourism-index-1'
const SOURCE = 'tourscope-tourism-index'
const BASE = '2021-01-01'
// Earlier years follow another survey methodology.
const FIRST = '2018-01-01'

type Component = { id: string; sign: 1 | -1; real?: boolean }
/** Group weight is shared equally by the components that have data. */
const groups: Array<{ name: string; weight: number; components: Component[] }> = [
  {
    name: 'попит',
    weight: 0.4,
    components: [
      { id: 'arrivals', sign: 1 },
      { id: 'overnight_stays', sign: 1 },
      { id: 'taxable_accommodation_nights', sign: 1 },
    ],
  },
  {
    name: 'розміщення',
    weight: 0.2,
    components: [
      { id: 'establishments', sign: 1 },
      { id: 'rooms', sign: 1 },
      { id: 'bed_places', sign: 1 },
      { id: 'reporting_tax_agents', sign: 1 },
    ],
  },
  {
    name: 'чинники',
    weight: 0.4,
    components: [
      { id: 'air_alert_hours', sign: -1 },
      { id: 'average_wage', sign: 1, real: true },
      { id: 'hospitality_wage', sign: 1, real: true },
      { id: 'retail_turnover', sign: 1, real: true },
      { id: 'fuel_price', sign: -1, real: true },
      { id: 'usd_uah', sign: -1, real: true },
      { id: 'bus_passengers', sign: 1 },
      { id: 'rail_passengers', sign: 1 },
      { id: 'temperature_mean', sign: 1 },
      { id: 'precipitation_sum', sign: -1 },
    ],
  },
]
type Row = {
  periodStart: string
  granularity: string
  value: number | null
  isCumulative?: boolean
}

/** Annual values; four independent quarters make a year, a partial year stays absent. */
function yearly(rows: Row[]): Map<string, number> {
  const result = new Map<string, number>()
  const quarters = new Map<string, number[]>()
  for (const r of rows) {
    if (r.value === null || r.isCumulative) continue
    const year = `${r.periodStart.slice(0, 4)}-01-01`
    if (r.granularity === 'annual') result.set(year, r.value)
    else if (r.granularity === 'quarterly')
      quarters.set(year, [...(quarters.get(year) ?? []), r.value])
  }
  for (const [year, values] of quarters)
    if (values.length === 4 && !result.has(year))
      result.set(
        year,
        values.reduce((a, b) => a + b, 0),
      )
  return result
}
/** Symmetric percent change is bounded by ±200, so one volatile series cannot dominate. */
const symmetric = (now: number, before: number): number =>
  now + before === 0 ? 0 : (200 * (now - before)) / (now + before)
const points = (v: number): string =>
  `${v > 0 ? '+' : ''}${v.toLocaleString('uk-UA', { maximumFractionDigits: 1 })}`

/**
 * Chained composite index, 2021 = 100 (Conference Board leading-index arithmetic with fixed weights).
 * A component absent in a year contributes its whole change once it is published again.
 */
export function mergeTourismIndex(base: DatasetBundle, factors: FactorBundle): DatasetBundle {
  const priceRows = yearly(
    factors.records.filter((r) => r.indicator === 'cpi_growth' && r.regionId === 'ukraine-total'),
  )
  const price = new Map<string, number>()
  let priceLevel = 1
  for (const [year, growth] of [...priceRows].sort(([a], [b]) => a.localeCompare(b))) {
    priceLevel *= 1 + growth / 100
    price.set(year, priceLevel)
  }
  const factorIds = new Set(factors.records.map((r) => r.indicator))
  const regionalFactors = new Set(
    factors.records.filter((r) => r.regionId !== 'ukraine-total').map((r) => r.indicator),
  )
  const observations = base.regions.flatMap((region): Observation[] => {
    const own = base.observations.filter((o) => o.regionId === region.id)
    const demand = own
      .filter(
        (o) => o.metric === 'arrivals' && o.granularity === 'annual' && o.periodStart >= FIRST,
      )
      .sort((a, b) => a.periodStart.localeCompare(b.periodStart))
    const series = new Map(
      groups.flatMap((g) =>
        g.components.map((c) => {
          // Only indicators published solely for the country may stand in for a region.
          const from = regionalFactors.has(c.id) ? region.id : 'ukraine-total'
          const values = yearly(
            factorIds.has(c.id)
              ? factors.records.filter((r) => r.indicator === c.id && r.regionId === from)
              : own.filter((o) => o.metric === c.id),
          )
          if (c.real)
            for (const [year, value] of values) {
              const level = price.get(year)
              if (level) values.set(year, value / level)
              else values.delete(year)
            }
          return [c.id, values] as const
        }),
      ),
    )
    const previous = new Map<string, number>()
    const levels = new Map<string, { level: number; notes: string }>()
    let level = 1
    for (const { periodStart: year, value } of demand) {
      if (value === null) continue
      const changes = groups.flatMap((g) => {
        const known = g.components.flatMap((c) => {
          const now = series.get(c.id)!.get(year)
          const before = previous.get(c.id)
          if (now === undefined) return []
          previous.set(c.id, now)
          if (before === undefined) return []
          // Percent of a Celsius value has no meaning: one degree counts as one point.
          return [c.sign * (c.id === 'temperature_mean' ? now - before : symmetric(now, before))]
        })
        return known.length
          ? [
              {
                name: g.name,
                weight: g.weight,
                change: known.reduce((a, b) => a + b, 0) / known.length,
              },
            ]
          : []
      })
      const weights = changes.reduce((s, c) => s + c.weight, 0)
      const parts = changes.map((c) => ({ name: c.name, value: (c.change * c.weight) / weights }))
      const total = parts.reduce((s, p) => s + p.value, 0)
      level *= (200 + total) / (200 - total)
      levels.set(year, {
        level,
        notes: parts.map((p) => `${p.name} ${points(p.value)}`).join('; '),
      })
    }
    const reference = levels.get(BASE)?.level
    return demand.map((o): Observation => {
      const point = reference ? levels.get(o.periodStart) : undefined
      return {
        ...o,
        id: createHash('sha256').update(`${SOURCE}|${region.id}|${o.periodStart}`).digest('hex'),
        metric: 'tourism_index' as Metric,
        unit: 'index',
        value: point ? (100 * point.level) / reference! : null,
        status: point ? 'OBSERVED' : o.value === null ? o.status : 'MISSING',
        sourceId: SOURCE,
        methodologicalVersion: VERSION,
        notes: point?.notes ?? '',
        rawFile: 'computed',
        rawRow: 0,
        upstreamLineage: undefined,
        qualityFlags: [],
      }
    })
  })
  if (!observations.length) return base
  return {
    ...base,
    version: createHash('sha256')
      .update([base.version, factors.version, VERSION].join('|'))
      .digest('hex'),
    sources: [
      ...base.sources,
      {
        id: SOURCE,
        name: 'Індекс туризму: розрахунок TourScope',
        url: 'https://stat.gov.ua/uk/datasets/kolektyvni-zasoby-rozmishchennya',
        datasetId: VERSION,
        retrievedAt: base.sources[0].retrievedAt,
        publicationDate: null,
        license: 'Похідний показник; діють умови первинних джерел.',
        methodology:
          'Ланцюговий індекс, 2021 = 100. Річні зміни показників зводяться з вагами: попит 40%, розміщення 20%, чинники 40%. Грошові показники очищено від інфляції. Тривоги, пальне, курс долара та опади входять зі знаком «мінус».',
        limitations: [
          'Індекс туризму — розрахунок TourScope з офіційних даних, а не офіційна статистика.',
          'Він показує зміну відносно 2021 року в тій самій області, а не її розмір чи кількість туристів.',
          'Ваги груп задано експертно: попит 40%, розміщення 20%, чинники 40%.',
          'Якщо показника за рік немає, вага переходить до решти показників групи.',
        ],
        rawFiles: [],
      },
    ],
    observations: [...base.observations, ...observations],
  }
}
