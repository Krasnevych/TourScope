import { CircleDollarSign, Target, TrendingUp, Users } from 'lucide-react'
import { cn } from '../../lib/cn'
import { Card } from '../ui/card'
import type { ForecastMetric, MetricStatusTone, MetricTone } from './forecast-data'

const toneStyles: Record<MetricTone, string> = {
  blue: 'bg-primary-50 text-primary-600 dark:bg-primary-500/15 dark:text-blue-300',
  emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
  violet: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300',
}

const statusStyles: Record<MetricStatusTone, string> = {
  positive: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  neutral: 'bg-app-surface-muted text-app-foreground',
}

const metricIcons = {
  users: Users,
  revenue: CircleDollarSign,
  accuracy: Target,
}

interface MetricCardProps {
  metric: ForecastMetric
}

export function MetricCard({ metric }: MetricCardProps) {
  const Icon = metricIcons[metric.icon]
  const isPositive = metric.status.tone === 'positive'

  return (
    <Card className="min-h-[132px] p-6">
      <div className="flex items-start justify-between gap-5">
        <div className="min-w-0">
          <p className="text-sm font-medium text-app-muted">{metric.title}</p>
          <p className="mt-1 text-2xl font-bold leading-tight tracking-normal text-app-foreground">
            {metric.value}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold',
                statusStyles[metric.status.tone],
              )}
            >
              {isPositive && <TrendingUp className="h-3 w-3" strokeWidth={2.5} />}
              {metric.status.label}
            </span>
            <span className="text-app-subtle">{metric.comparison}</span>
          </div>
        </div>
        <div
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
            toneStyles[metric.tone],
          )}
        >
          <Icon className="h-5 w-5" strokeWidth={2.5} />
        </div>
      </div>
    </Card>
  )
}
