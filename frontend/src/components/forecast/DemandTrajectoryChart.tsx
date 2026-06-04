import { useRef, type ReactNode } from 'react'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Clock3, Download, Maximize2 } from 'lucide-react'
import { Card } from '../ui/card'
import { cn } from '../../lib/cn'
import type { ForecastPoint } from './forecast-data'

type TooltipValue = number | [number, number] | string
type ChartColorToken =
  | '--color-chart-axis'
  | '--color-chart-confidence'
  | '--color-chart-cursor'
  | '--color-chart-forecast'
  | '--color-chart-grid'
  | '--color-chart-historical'

interface ChartPayloadItem {
  color?: string
  dataKey?: string
  name?: string
  payload?: ForecastPoint
  value?: TooltipValue
}

interface ChartTooltipProps {
  active?: boolean
  label?: string
  payload?: ChartPayloadItem[]
}

function formatVisitors(value: TooltipValue) {
  if (Array.isArray(value)) {
    return `${value[0]}-${value[1]} тис.`
  }

  return `${value} тис.`
}

function chartColor(token: ChartColorToken) {
  return `rgb(var(${token}))`
}

function ChartTooltip({ active, label, payload }: ChartTooltipProps) {
  const visibleItems = payload?.filter(
    (item) => item.value !== undefined && item.dataKey !== 'confidenceRange',
  )

  if (!active || !visibleItems?.length) {
    return null
  }

  return (
    <div className="rounded-lg border border-app-border bg-app-surface px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-app-foreground">
        {visibleItems[0]?.payload?.month ?? label}
      </p>
      {visibleItems.map((item) => (
        <div key={item.dataKey} className="flex items-center gap-2 text-app-muted">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
          <span>{item.name ?? item.dataKey}</span>
          <span className="font-medium text-app-foreground">{formatVisitors(item.value ?? 0)}</span>
        </div>
      ))}
    </div>
  )
}

interface DemandTrajectoryChartProps {
  averageDemand?: number
  className?: string
  data: ForecastPoint[]
  footnote?: string
  forecastStartMonth?: string
  onDownloadData?: () => void
  peakMonth?: string
  regionName: string
  toolbar?: ReactNode
  updatedLabel?: string
  yDomain: [number, number]
}

export function DemandTrajectoryChart({
  averageDemand,
  className,
  data,
  footnote,
  forecastStartMonth,
  onDownloadData,
  peakMonth,
  regionName,
  toolbar,
  updatedLabel,
  yDomain,
}: DemandTrajectoryChartProps) {
  const cardRef = useRef<HTMLDivElement>(null)

  function toggleFullscreen(): void {
    if (typeof document === 'undefined') return

    if (document.fullscreenElement) {
      void document.exitFullscreen()
      return
    }

    void cardRef.current?.requestFullscreen()
  }

  return (
    <Card
      ref={cardRef}
      aria-label={`Динаміка попиту - ${regionName}`}
      className={cn('overflow-hidden rounded-[10px] shadow-none', className)}
    >
      {toolbar ? <div className="border-b border-app-border">{toolbar}</div> : null}
      <div className="flex flex-col gap-4 px-4 pt-6 sm:px-6 xl:flex-row xl:items-start xl:justify-between">
        <div className="min-w-0">
          <h2 className="text-xl font-extrabold tracking-normal text-[#102145] dark:text-app-foreground">
            Динаміка туристичного попиту - {regionName}
          </h2>
          {updatedLabel ? (
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-app-muted">
              <Clock3 className="h-3.5 w-3.5" strokeWidth={2.1} />
              {updatedLabel}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-[#102145] dark:text-app-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-blue-500" />
            Історичні дані
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full border-2 border-dashed border-amber-500" />
            Прогноз
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm border border-amber-300 bg-amber-100" />
            Інтервал
          </span>
          <button
            aria-label="Завантажити дані графіка"
            className="ml-1 flex h-9 w-9 items-center justify-center rounded-[7px] border border-app-border text-app-muted transition-colors hover:bg-app-surface-muted hover:text-app-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            type="button"
            onClick={onDownloadData}
          >
            <Download className="h-4 w-4" strokeWidth={2.2} />
          </button>
          <button
            aria-label="Розгорнути графік"
            className="flex h-9 w-9 items-center justify-center rounded-[7px] border border-app-border text-app-muted transition-colors hover:bg-app-surface-muted hover:text-app-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            type="button"
            onClick={toggleFullscreen}
          >
            <Maximize2 className="h-4 w-4" strokeWidth={2.2} />
          </button>
        </div>
      </div>

      <div className="px-4 py-5 sm:px-6">
        <div className="overflow-x-auto">
          <div className="h-[360px] min-w-[760px] bg-app-surface">
            <ResponsiveContainer height="100%" width="100%">
              <ComposedChart data={data} margin={{ bottom: 0, left: 2, right: 18, top: 20 }}>
                <CartesianGrid
                  stroke={chartColor('--color-chart-grid')}
                  strokeDasharray="0"
                  vertical
                />
                <XAxis
                  axisLine={{ stroke: 'rgb(15 23 42)', strokeWidth: 1 }}
                  dataKey="key"
                  dy={12}
                  tick={{
                    fill: chartColor('--color-chart-axis'),
                    fontSize: 12,
                  }}
                  tickFormatter={(value: string) =>
                    data.find((point) => point.key === value)?.month ?? value
                  }
                  tickLine={false}
                />
                <YAxis
                  axisLine={false}
                  domain={yDomain}
                  tick={{
                    fill: chartColor('--color-chart-axis'),
                    fontSize: 12,
                  }}
                  tickFormatter={(value: number) => `${value}`}
                  tickLine={false}
                  width={48}
                />
                <Tooltip
                  content={<ChartTooltip />}
                  cursor={{
                    stroke: chartColor('--color-chart-cursor'),
                    strokeDasharray: '4 4',
                  }}
                />
                {averageDemand !== undefined ? (
                  <ReferenceLine
                    label={{
                      value: 'Середній попит',
                      position: 'insideTopLeft',
                      fill: chartColor('--color-chart-axis'),
                      fontSize: 12,
                    }}
                    stroke={chartColor('--color-chart-cursor')}
                    strokeDasharray="8 8"
                    y={averageDemand}
                  />
                ) : null}
                {forecastStartMonth ? (
                  <ReferenceLine
                    label={{
                      value: 'Початок прогнозу',
                      position: 'top',
                      fill: chartColor('--color-chart-axis'),
                      fontSize: 12,
                    }}
                    stroke={chartColor('--color-chart-cursor')}
                    strokeDasharray="4 4"
                    x={forecastStartMonth}
                  />
                ) : null}
                {peakMonth ? (
                  <ReferenceLine
                    label={{
                      value: 'Пік сезону',
                      position: 'top',
                      fill: chartColor('--color-chart-forecast'),
                      fontSize: 12,
                      fontWeight: 700,
                    }}
                    stroke={chartColor('--color-chart-forecast')}
                    strokeOpacity={0.32}
                    x={peakMonth}
                  />
                ) : null}
                <Area
                  dataKey="confidenceRange"
                  fill={chartColor('--color-chart-confidence')}
                  fillOpacity={0.16}
                  isAnimationActive={false}
                  stroke="none"
                  type="monotone"
                />
                <Line
                  dataKey="historical"
                  dot={{
                    fill: chartColor('--color-chart-historical'),
                    r: 4,
                    strokeWidth: 0,
                  }}
                  isAnimationActive={false}
                  name="Факт"
                  stroke={chartColor('--color-chart-historical')}
                  strokeLinecap="round"
                  strokeWidth={3}
                  type="monotone"
                />
                <Line
                  dataKey="forecast"
                  dot={{
                    fill: chartColor('--color-chart-forecast'),
                    r: 4,
                    strokeWidth: 0,
                  }}
                  isAnimationActive={false}
                  name="Прогноз"
                  stroke={chartColor('--color-chart-forecast')}
                  strokeDasharray="8 8"
                  strokeLinecap="round"
                  strokeWidth={3}
                  type="monotone"
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      <div className="border-t border-app-border px-6 py-5">
        <p className="text-xs leading-5 text-app-muted">
          {footnote ??
            'Дані: Держстат України, агреговані показники бронювань. Прогноз побудовано на основі моделі Prophet + XGBoost.'}
        </p>
      </div>
    </Card>
  )
}

export { DemandTrajectoryChart as DemandChart }
