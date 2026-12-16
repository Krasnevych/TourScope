import type {
  Observation,
  ForecastResult,
  AnalysisResponse,
  DatasetBundle,
  Metric,
  Granularity,
} from '@flowtrip/shared'
import { activityIndex } from './dataset'
/** Levels, not flows: values of different periods are never summed. */
export const stockMetrics: Metric[] = ['establishments', 'bed_places', 'rooms', 'tourism_index']
export interface MapValue {
  regionId: string
  value: number | null
  periodStart: string | null
  periodEnd: string | null
  status: string
  yoyChangePct: number | null
  activityIndex: number | null
  forecastValue: number | null
  forecastPeriod: string | null
  availability: string
  latestObservedPeriod: string | null
}
export interface MapResponse {
  rankings: { highest: MapValue[]; lowest: MapValue[] }
  regions: MapValue[]
  metric: Metric
  granularity: Granularity
  periodLabel: string
  warnings: string[]
  datasetVersion: string
}
export function mapValues(
  bundle: DatasetBundle,
  metric: Metric,
  granularity: Granularity,
  from?: string,
  to?: string,
): MapResponse {
  // Earlier periods stay available for the change on the year before.
  const selected = bundle.observations.filter(
    (o) => o.metric === metric && o.granularity === granularity && (!to || o.periodStart <= to),
  )
  const period =
    selected
      .map((o) => o.periodStart)
      .filter((p) => !from || p >= from)
      .sort()
      .at(-1) ?? null
  const response = {
    metric,
    granularity,
    periodLabel: period ?? 'Немає опублікованих даних',
    datasetVersion: bundle.version,
    warnings: [
      'Показано один спільний період. Відсутні значення не означають нульову активність. Національні показники взято з окремого національного ряду; їх не додають до областей.',
    ],
    regions: bundle.regions.map((region) => {
      const series = selected
        .filter((o) => o.regionId === region.id)
        .sort((a, b) => a.periodStart.localeCompare(b.periodStart))
      const row = series.find((o) => o.periodStart === period)
      const observed = series.filter((o) => o.status === 'OBSERVED')
      const latest = observed.at(-1)
      const prior = row
        ? series.find(
            (o) =>
              o.periodStart ===
                `${Number(row.periodStart.slice(0, 4)) - 1}${row.periodStart.slice(4)}` &&
              o.coverage === row.coverage &&
              o.methodologicalVersion === row.methodologicalVersion &&
              o.status === 'OBSERVED',
          )
        : undefined
      return {
        regionId: region.id,
        value: row?.status === 'OBSERVED' ? row.value : null,
        periodStart: period,
        periodEnd: row?.periodEnd ?? null,
        status: row?.status ?? 'MISSING',
        yoyChangePct:
          row?.value !== null && row?.value !== undefined && prior?.value
            ? ((row.value - prior.value) / prior.value) * 100
            : null,
        activityIndex:
          activityIndex(
            bundle.observations.filter(
              (o) =>
                o.regionId === region.id && o.metric === metric && o.granularity === granularity,
            ),
          ).points.find((o) => o.periodStart === period)?.value ?? null,
        forecastValue: null,
        forecastPeriod: null,
        availability:
          row?.status === 'OBSERVED'
            ? 'Є спостереження'
            : row?.status === 'SUPPRESSED'
              ? 'Дані конфіденційні'
              : 'Немає даних за вибраний період',
        latestObservedPeriod: latest?.periodEnd ?? null,
      }
    }),
  }
  const ranked = response.regions
    .filter((r) => r.regionId !== 'ukraine-total' && r.status === 'OBSERVED' && r.value !== null)
    .sort((a, b) => b.value! - a.value!)
  return {
    ...response,
    rankings: { highest: ranked.slice(0, 5), lowest: [...ranked].reverse().slice(0, 5) },
  }
}
function periodName(o: Observation): string {
  const year = o.periodStart.slice(0, 4)
  if (o.granularity === 'annual') return `${year} рік`
  const month = Number(o.periodStart.slice(5, 7))
  return o.granularity === 'quarterly'
    ? `${Math.ceil(month / 3)} квартал ${year}`
    : `${o.periodStart.slice(5, 7)}.${year}`
}
export function intelligence(
  observations: Observation[],
  forecast: ForecastResult,
  all = observations,
): NonNullable<AnalysisResponse['intelligence']> {
  const ordered = [...observations].sort((a, b) => a.periodStart.localeCompare(b.periodStart))
  const observed = ordered.filter((o) => o.status === 'OBSERVED' && o.value !== null)
  const latest = observed.at(-1)
  const same = (a: Observation, b: Observation): boolean =>
    a.metric === b.metric &&
    a.regionId === b.regionId &&
    a.unit === b.unit &&
    a.granularity === b.granularity &&
    a.sourceId === b.sourceId &&
    a.coverage === b.coverage &&
    a.methodologicalVersion === b.methodologicalVersion
  const comparable = latest ? observed.filter((o) => same(o, latest)) : []
  const revisionConflict = observed.some((o) => o.qualityFlags?.includes('REVISION_CONFLICT'))
  const homogeneous = comparable.length === observed.length && !revisionConflict
  const additive = latest && !stockMetrics.includes(latest.metric)
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Kyiv' }).format(new Date())
  const future = forecast.points.filter((p) => p.periodStart > today)
  const peak = future.reduce<(typeof future)[number] | null>(
    (a, b) => (!a || b.value > a.value ? b : a),
    null,
  )
  const low = future.reduce<(typeof future)[number] | null>(
    (a, b) => (!a || b.value < a.value ? b : a),
    null,
  )
  // Publication lags leave the previous year unobserved, so paths compare with the last known same season.
  const baseline = forecast.points.map((p) =>
    forecast.trajectories
      ? comparable.filter((o) => o.periodStart.slice(4) === p.periodStart.slice(4)).at(-1)
      : comparable.find(
          (o) =>
            o.periodStart === `${Number(p.periodStart.slice(0, 4)) - 1}${p.periodStart.slice(4)}`,
        ),
  )
  const total = forecast.points.reduce((s, p) => s + p.value, 0)
  const base = baseline.reduce((s, o) => s + (o?.value ?? 0), 0)
  const cycles =
    latest?.granularity === 'monthly' ? 12 : latest?.granularity === 'quarterly' ? 4 : 0
  const groups = new Map<number, number[]>()
  for (const o of comparable) {
    const month = Number(o.periodStart.slice(5, 7))
    const group = groups.get(month) ?? []
    group.push(o.value!)
    groups.set(month, group)
  }
  const complete =
    cycles > 0 && groups.size === cycles && [...groups.values()].every((v) => v.length >= 2)
  const seasonal = complete
    ? [...groups]
        .sort((a, b) => a[0] - b[0])
        .map(([month, values]) => ({
          month,
          value: values.reduce((a, b) => a + b, 0) / values.length,
          samples: values.length,
        }))
    : []
  const incomplete = observed.length !== ordered.length || !homogeneous
  const priorYear = latest
    ? all.find(
        (o) =>
          o.status === 'OBSERVED' &&
          same(o, latest) &&
          o.periodStart ===
            `${Number(latest.periodStart.slice(0, 4)) - 1}${latest.periodStart.slice(4)}`,
      )
    : undefined
  const observedPeak = comparable
    .filter((o) => !o.qualityFlags?.includes('REVISION_CONFLICT'))
    .reduce<Observation | null>((best, o) => (!best || o.value! > best.value! ? o : best), null)
  return {
    historicalTotal:
      additive && observed.length && homogeneous
        ? observed.reduce((s, o) => s + o.value!, 0)
        : null,
    historicalPeriod: ordered.length ? [ordered[0].periodStart, ordered.at(-1)!.periodEnd] : null,
    observedCount: observed.length,
    missingCount: ordered.length - observed.length,
    historicalTotalIsPartial: incomplete,
    forecastChangePct:
      forecast.status === 'OK' && forecast.points.length && baseline.every(Boolean) && base > 0
        ? ((total - base) / base) * 100
        : null,
    forecastPeak: peak ? { periodStart: peak.periodStart, value: peak.value } : null,
    forecastLowest: low ? { periodStart: low.periodStart, value: low.value } : null,
    seasonality: seasonal,
    insights: [
      ...(latest?.metric === 'tourism_index'
        ? [
            'Індекс зводить усі показники й чинники: 100 — рівень 2021 року, більше — краще.',
            ...(latest.notes
              ? [`Внесок у зміну за останній рік, у відсоткових пунктах: ${latest.notes}.`]
              : []),
          ]
        : []),
      ...(!additive && latest && latest.metric !== 'tourism_index'
        ? [
            'Заклади, номери та місця — показники запасу. Їх не підсумовують за різні роки чи місяці.',
          ]
        : []),
      ...(latest && priorYear?.value && !revisionConflict
        ? [
            `Зміна до порівнянного періоду попереднього року: ${(((latest.value! - priorYear.value) / priorYear.value) * 100).toLocaleString('uk-UA', { maximumFractionDigits: 1 })}%.`,
          ]
        : []),
      ...(observedPeak && comparable.length > 1
        ? [
            `Найбільше значення від ${periodName(comparable[0]).replace('рік', 'року').replace('квартал', 'кварталу')}, відколи охоплення даних однакове: ${periodName(observedPeak)} — ${observedPeak.value!.toLocaleString('uk-UA', { maximumFractionDigits: 1 })}.`,
          ]
        : []),
      latest
        ? `Останні опубліковані дані: ${periodName(latest)}.`
        : 'Перевірених спостережень для вибраних умов немає.',
      revisionConflict
        ? 'Є розбіжності між опублікованими випусками: квартальні значення збережено, але їхній загальний підсумок до узгодження не обчислюється.'
        : !homogeneous
          ? latest?.metric === 'tourism_index'
            ? 'З 2022 року змінилося територіальне охоплення: порівняння з ранішими роками умовне.'
            : 'Охоплення або методологія змінювалися: загальний історичний підсумок не обчислюється.'
          : incomplete
            ? 'Історія містить неопубліковані або конфіденційні періоди; підсумок частковий.'
            : 'Усі записи вибраного ряду опубліковані.',
      forecast.status === 'OK'
        ? forecast.kind === 'EXPLORATORY'
          ? forecast.backtest
            ? `Перевірка на минулих періодах: середня похибка ${forecast.backtest.errorPct.toLocaleString('uk-UA', { maximumFractionDigits: 1 })}% (прогноз без змін помилявся на ${forecast.backtest.baselineErrorPct.toLocaleString('uk-UA', { maximumFractionDigits: 1 })}%).`
            : 'Прогноз орієнтовний: що далі в майбутнє, то ширший діапазон.'
          : 'Прогноз пройшов перевірку придатності моделі.'
        : forecast.status === 'UNSUPPORTED'
          ? 'Очікувані значення показано на вкладках «Прогноз» і «Сценарії».'
          : 'Прогноз не побудовано: немає свіжих офіційних даних. Історію можна переглядати та експортувати.',
    ],
    seasonalityLimitation: seasonal.length
      ? null
      : 'Для сезонного аналізу потрібні щонайменше два повні порівнянні спостережені цикли. Річні значення не розподіляються на місяці.',
  }
}
