import type { Granularity, Metric } from '@flowtrip/shared'
import type { Registry } from '../api/analytics'

export type PeriodPreset = 'modern' | 'all' | '3years' | '12months' | 'custom'
export interface PeriodChoice {
  preset: PeriodPreset
  fromYear: string
  toYear: string
}
type Capability = NonNullable<Registry['capabilities']>[number]
export type DataRange = NonNullable<NonNullable<Capability['ranges']>[Granularity]>

const SPAN: Record<Granularity, number> = { annual: 12, quarterly: 3, monthly: 1 }
const year = (date: string) => Number(date.slice(0, 4))

/** Presets count back from the last published period, so a chosen period always contains data. */
export function resolvePeriod(
  choice: PeriodChoice,
  range: DataRange | undefined,
  granularity: Granularity,
) {
  if (!range)
    return {
      preset: 'modern' as PeriodPreset,
      presets: [{ id: 'modern' as PeriodPreset, label: 'Увесь період' }],
      years: [] as number[],
      from: undefined,
      to: undefined,
    }
  const lastYear = year(range.last)
  const recent = new Date(range.last + 'T00:00:00Z')
  recent.setUTCMonth(recent.getUTCMonth() - 12 + SPAN[granularity])
  const recentFrom = recent.toISOString().slice(0, 10)
  const firstYear = year(range.archive ?? range.first)
  const span = (from: number) => (from === lastYear ? `${lastYear}` : `${from}–${lastYear}`)
  const presets: Array<{ id: PeriodPreset; label: string }> = [
    { id: 'modern', label: `Увесь період (${span(year(range.first))})` },
    ...(range.archive
      ? [{ id: 'all' as const, label: `Разом з архівом (${span(firstYear)})` }]
      : []),
    ...(lastYear - year(range.first) >= 3
      ? [{ id: '3years' as const, label: `Останні 3 роки (${span(lastYear - 2)})` }]
      : []),
    ...(granularity !== 'annual' && recentFrom > range.first
      ? [{ id: '12months' as const, label: 'Останні 12 місяців' }]
      : []),
    ...(firstYear < lastYear ? [{ id: 'custom' as const, label: 'Обрати роки' }] : []),
  ]
  const preset = presets.some((p) => p.id === choice.preset) ? choice.preset : 'modern'
  const years = Array.from({ length: lastYear - firstYear + 1 }, (_, i) => firstYear + i)
  const within = (value: string, fallback: number) =>
    Math.min(lastYear, Math.max(firstYear, Number(value) || fallback))
  const fromYear = within(choice.fromYear, year(range.first))
  const toYear = Math.max(fromYear, within(choice.toYear, lastYear))
  return {
    preset,
    presets,
    years,
    from:
      preset === 'custom'
        ? `${fromYear}-01-01`
        : preset === '3years'
          ? `${lastYear - 2}-01-01`
          : preset === '12months'
            ? recentFrom
            : preset === 'all'
              ? range.archive!
              : range.first,
    // An open end keeps the forecast attached to the last observation.
    to: preset === 'custom' && toYear < lastYear ? `${toYear}-12-31` : undefined,
  }
}

/** The first metric with a usable series of this resolution in every chosen region. */
export function metricWith(
  registry: Registry | undefined,
  regionIds: string[],
  granularity: Granularity,
): Metric | undefined {
  return registry?.metrics.find((metric) =>
    regionIds.every((id) =>
      registry.capabilities?.some((c) => {
        const range = c.ranges?.[granularity]
        return c.regionId === id && c.metric === metric && !!range && range.first < range.last
      }),
    ),
  )
}
