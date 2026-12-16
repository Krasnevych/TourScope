import type { Granularity, Metric } from '@flowtrip/shared'
import { metricLabels, type Registry } from '../api/analytics'
import { metricWith } from '../lib/period'

const names: Record<Granularity, string> = {
  annual: 'Річна',
  quarterly: 'Квартальна',
  monthly: 'Місячна',
}
/** Lists every resolution; one the metric lacks switches to a metric that has it. */
export function GranularitySelect({
  value,
  supported,
  registry,
  regionIds,
  onChange,
  className,
}: {
  value: Granularity | null
  supported: Granularity[]
  registry: Registry | undefined
  regionIds: string[]
  onChange: (granularity: Granularity, metric?: Metric) => void
  className?: string
}) {
  const options = (Object.keys(names) as Granularity[]).map((id) => ({
    id,
    available: supported.includes(id),
    metric: supported.includes(id) ? undefined : metricWith(registry, regionIds, id),
  }))
  return (
    <select
      aria-label="Періодичність"
      className={className}
      value={value ?? ''}
      onChange={(e) => {
        const option = options.find((o) => o.id === e.target.value)!
        onChange(option.id, option.metric)
      }}
    >
      {!value && <option value="">Немає даних</option>}
      {options.map((o) => (
        <option key={o.id} value={o.id} disabled={!o.available && !o.metric}>
          {names[o.id]}
          {o.available
            ? ''
            : o.metric
              ? ` → ${metricLabels[o.metric]}`
              : metricWith(registry, ['ukraine-total'], o.id)
                ? ' — лише для України'
                : ' — лише для областей'}
        </option>
      ))}
    </select>
  )
}
