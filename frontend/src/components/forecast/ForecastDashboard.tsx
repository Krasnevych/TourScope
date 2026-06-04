import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  AlertCircle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Calendar,
  ChevronDown,
  CircleArrowDown,
  CircleArrowUp,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Lightbulb,
  MapPin,
  Moon,
  RefreshCcw,
  Save,
  Search,
  TrendingUp,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { getForecast, getNights, getRegions, type ForecastModel } from '../../api/forecast'
import { updatePreferences } from '../../api/auth'
import type { ForecastResponse, TimeSeriesPoint, TourCastRegionMeta } from '@flowtrip/shared'
import { AppBrandLink, AppSidebar } from '../layout/AppSidebar'
import { Button } from '../ui/button'
import { Card } from '../ui/card'
import { DashboardSkeleton, FeedbackState } from '../ui/feedback'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select'
import { DemandChart } from './DemandTrajectoryChart'
import { cn } from '../../lib/cn'
import { useAppStore } from '../../store/useAppStore'
import {
  useReportsStore,
  type NewSavedReport,
  type SavedReportDataRow,
} from '../../store/useReportsStore'
import { useAuthStore } from '../../store/useAuthStore'
import { useToastStore } from '../../store/useToastStore'
import type { ForecastPoint } from './forecast-data'

const DEFAULT_REGION_ID = 'lviv'
const DEFAULT_HORIZON = 12
const TRAINING_END_YEAR = 2024
const TRAINING_END_MONTH = 12
const MIN_DATA_MONTH = '2015-01'
const MAX_DATA_MONTH = monthKey(TRAINING_END_YEAR, TRAINING_END_MONTH)
const DEFAULT_CUSTOM_RANGE = {
  start: MIN_DATA_MONTH,
  end: MAX_DATA_MONTH,
}
type PeriodValue = 'month' | 'quarter' | 'year' | 'custom'
type ReportFormat = 'pdf' | 'xlsx'
type ReportSectionKey = 'chart' | 'confidence' | 'metrics' | 'insights' | 'table'

interface MonthRange {
  start: string
  end: string
}

interface DashboardDataSnapshot {
  filenamePeriod: string
  forecast: ForecastResponse
  historical: TimeSeriesPoint[]
  historicalGapNote: string | null
  horizon: number
  periodText: string
  regionId: string
  regionName: string
  shortRegionName: string
}

interface SummaryLine {
  detail: string
  icon: LucideIcon
  status?: string
  statusTone: 'positive' | 'negative' | 'neutral'
  title: string
  tone: 'amber' | 'blue' | 'emerald' | 'red'
  value: string
}

interface PeriodOption {
  label: string
  value: PeriodValue
  horizon: number
}

const periodOptions: PeriodOption[] = [
  { label: 'Місяць', value: 'month', horizon: 1 },
  { label: 'Квартал', value: 'quarter', horizon: 3 },
  { label: 'Рік', value: 'year', horizon: 12 },
  { label: 'Власний', value: 'custom', horizon: 12 },
]

const reportSectionOptions: Array<{ key: ReportSectionKey; label: string }> = [
  { key: 'chart', label: 'Графік динаміки попиту' },
  { key: 'confidence', label: 'Прогнозна крива з довірчим інтервалом' },
  { key: 'metrics', label: 'Ключові показники' },
  { key: 'insights', label: 'Аналітичні коментарі' },
  { key: 'table', label: 'Таблиця даних за місяцями' },
]

const defaultReportSections: Record<ReportSectionKey, boolean> = {
  chart: true,
  confidence: true,
  metrics: true,
  insights: true,
  table: false,
}

const DEFAULT_REGIONS: TourCastRegionMeta[] = [
  {
    id: 'lviv',
    nameUk: 'Львівська область',
    nameEn: 'Lviv Oblast',
    capitalCity: 'Lviv',
    latitude: 49.842,
    longitude: 24.031,
  },
  {
    id: 'kyiv-city',
    nameUk: 'Київ',
    nameEn: 'Kyiv City',
    capitalCity: 'Kyiv',
    latitude: 50.45,
    longitude: 30.523,
  },
  {
    id: 'odesa',
    nameUk: 'Одеська область',
    nameEn: 'Odesa Oblast',
    capitalCity: 'Odesa',
    latitude: 46.469,
    longitude: 30.74,
  },
]

const shortRegionNames: Record<string, string> = {
  lviv: 'Львівська обл.',
  'kyiv-city': 'Київ',
  odesa: 'Одеська обл.',
}

function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`
}

function monthLabel(year: number, month: number): string {
  const monthLabels = [
    'Січ',
    'Лют',
    'Бер',
    'Кві',
    'Тра',
    'Чер',
    'Лип',
    'Сер',
    'Вер',
    'Жов',
    'Лис',
    'Гру',
  ]

  return monthLabels[month - 1] ?? new Date(Date.UTC(year, month - 1, 1)).toLocaleString()
}

function monthAxisLabel(year: number, month: number): string {
  return `${monthLabel(year, month)} ${String(year).slice(-2)}`
}

function formatMonthKeyLabel(value: string): string {
  const [year, month] = value.split('-').map(Number)
  if (!year || !month) return value

  return `${monthLabel(year, month)} ${year}`
}

function normalizeMonthKey(value: string | undefined, fallback: string): string {
  const match = /^(\d{4})-(0[1-9]|1[0-2])(?:-\d{2})?$/.exec(value ?? '')
  if (!match) return fallback

  return `${match[1]}-${match[2]}`
}

function isMonthKey(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
}

function compareMonthKeys(a: string, b: string): number {
  const [yearA, monthA] = a.split('-').map(Number)
  const [yearB, monthB] = b.split('-').map(Number)

  return yearA === yearB ? monthA - monthB : yearA - yearB
}

function clampMonthKey(value: string): string {
  if (compareMonthKeys(value, MIN_DATA_MONTH) < 0) return MIN_DATA_MONTH
  if (compareMonthKeys(value, MAX_DATA_MONTH) > 0) return MAX_DATA_MONTH

  return value
}

function sanitizeMonthRange(range: MonthRange): MonthRange {
  const start = clampMonthKey(normalizeMonthKey(range.start, DEFAULT_CUSTOM_RANGE.start))
  const end = clampMonthKey(normalizeMonthKey(range.end, DEFAULT_CUSTOM_RANGE.end))

  return compareMonthKeys(start, end) <= 0 ? { start, end } : { start: end, end: start }
}

function countMonthsInRange(range: MonthRange): number {
  const safeRange = sanitizeMonthRange(range)
  const [startYear, startMonth] = safeRange.start.split('-').map(Number)
  const [endYear, endMonth] = safeRange.end.split('-').map(Number)

  return Math.max(1, (endYear - startYear) * 12 + endMonth - startMonth + 1)
}

function formatRegionName(region: TourCastRegionMeta): string {
  return region.nameUk || region.nameEn
}

function formatShortRegionName(region: TourCastRegionMeta): string {
  return shortRegionNames[region.id] ?? formatRegionName(region)
}

function getInitials(name?: string, email?: string): string {
  const source = name?.trim() || email?.split('@')[0] || 'Користувач Tourscope'
  const parts = source.split(/\s+/).filter(Boolean)

  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase()
  }

  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function toThousands(value: number | null | undefined): number | undefined {
  if (value === null || value === undefined) return undefined
  return Number((Math.max(0, value) / 1000).toFixed(1))
}

function formatCount(value: number): string {
  return new Intl.NumberFormat('uk-UA', {
    maximumFractionDigits: 0,
  }).format(Math.round(value))
}

function formatSignedPercent(value: number): string {
  const prefix = value > 0 ? '+' : ''
  return `${prefix}${new Intl.NumberFormat('uk-UA', {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  }).format(value)}%`
}

const FIRST_FORECAST_MONTH_KEY = monthKey(
  TRAINING_END_MONTH === 12 ? TRAINING_END_YEAR + 1 : TRAINING_END_YEAR,
  TRAINING_END_MONTH === 12 ? 1 : TRAINING_END_MONTH + 1,
)

const TODAY_MONTH_KEY = (() => {
  const now = new Date()
  return monthKey(now.getFullYear(), now.getMonth() + 1)
})()

function monthsBetween(laterKey: string, earlierKey: string): number {
  const [yearA, monthA] = laterKey.split('-').map(Number)
  const [yearB, monthB] = earlierKey.split('-').map(Number)
  return (yearA - yearB) * 12 + (monthA - monthB)
}

const ELAPSED_FORECAST_MONTHS = Math.max(
  0,
  monthsBetween(TODAY_MONTH_KEY, FIRST_FORECAST_MONTH_KEY),
)

function historicalFrom(horizon: number): string {
  return monthKey(TRAINING_END_YEAR, TRAINING_END_MONTH - horizon + 1)
}

function sumSeries(points: Array<{ value?: number | null; point?: number }>): number {
  return points.reduce((sum, item) => {
    const value = item.point ?? item.value

    return typeof value === 'number' && Number.isFinite(value) ? sum + value : sum
  }, 0)
}

function averageSeries(points: Array<{ value?: number | null; point?: number }>): number {
  const values = points
    .map((item) => item.point ?? item.value)
    .filter((value): value is number => typeof value === 'number' && Number.isFinite(value))

  if (!values.length) return 0

  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function forecastLevelScale(
  historical: TimeSeriesPoint[],
  forecastPoints: ForecastResponse['points'],
): number {
  const lastHistorical = [...historical]
    .reverse()
    .find((point) => typeof point.value === 'number' && Number.isFinite(point.value))
  const firstForecast = forecastPoints.find(
    (point) => typeof point.point === 'number' && Number.isFinite(point.point) && point.point > 0,
  )

  if (!lastHistorical?.value || !firstForecast) return 1

  return lastHistorical.value / firstForecast.point
}

function scaleForecastPoint(
  point: ForecastResponse['points'][number],
  scale: number,
): ForecastResponse['points'][number] {
  return {
    ...point,
    ci80Hi: point.ci80Hi * scale,
    ci80Lo: point.ci80Lo * scale,
    ci95Hi: point.ci95Hi * scale,
    ci95Lo: point.ci95Lo * scale,
    point: point.point * scale,
  }
}

export function buildTrajectory(
  historical: TimeSeriesPoint[],
  forecast?: ForecastResponse,
): ForecastPoint[] {
  const historicalRows: ForecastPoint[] = historical.map((point) => ({
    key: monthKey(point.year, point.month),
    month: monthAxisLabel(point.year, point.month),
    historical: toThousands(point.value),
  }))
  const forecastPoints = forecast?.points ?? []
  const scale = forecastLevelScale(historical, forecastPoints)
  const forecastRows: ForecastPoint[] = forecastPoints.map((point) => ({
    key: monthKey(point.year, point.month),
    month: monthAxisLabel(point.year, point.month),
    forecast: toThousands(point.point * scale),
    confidenceRange: [
      toThousands(point.ci80Lo * scale) ?? 0,
      toThousands(point.ci80Hi * scale) ?? 0,
    ] as [number, number],
  }))

  const lastHistorical = historicalRows[historicalRows.length - 1]
  if (lastHistorical?.historical !== undefined && forecastRows.length > 0) {
    historicalRows[historicalRows.length - 1] = {
      ...lastHistorical,
      forecast: lastHistorical.historical,
    }
  }

  return [...historicalRows, ...forecastRows]
}

function chartDomain(data: ForecastPoint[]): [number, number] {
  const values = data.flatMap((point) => [
    point.historical,
    point.forecast,
    ...(point.confidenceRange ?? []),
  ])
  const visibleValues = values.filter((value): value is number => value !== undefined)
  if (visibleValues.length === 0) return [0, 10]

  const min = Math.max(0, Math.floor(Math.min(...visibleValues) / 10) * 10 - 10)
  const max = Math.ceil(Math.max(...visibleValues) / 10) * 10 + 10
  return [min, Math.max(max, min + 10)]
}

function periodLabel(activePeriod: PeriodValue, horizon: number, customRange: MonthRange): string {
  if (activePeriod === 'custom') {
    const range = sanitizeMonthRange(customRange)
    return range.start === range.end
      ? formatMonthKeyLabel(range.start)
      : `${formatMonthKeyLabel(range.start)} - ${formatMonthKeyLabel(range.end)}`
  }

  if (activePeriod === 'year') return `${TRAINING_END_YEAR} рік`
  if (activePeriod === 'quarter') return `IV квартал ${TRAINING_END_YEAR}`
  if (activePeriod === 'month') return formatMonthKeyLabel(historicalFrom(horizon))

  return `${horizon} міс.`
}

interface DemandStats {
  changePct: number
  forecastAverage: number
  forecastTotal: number
  historicalAverage: number
  peak: ForecastResponse['points'][number] | null
  weakest: ForecastResponse['points'][number] | null
}

export function buildDemandStats(
  forecast: ForecastResponse | undefined,
  historical: TimeSeriesPoint[],
  todayKey?: string,
): DemandStats {
  const scale = forecastLevelScale(historical, forecast?.points ?? [])
  const forecastPoints = (forecast?.points ?? [])
    .filter(
      (point) =>
        todayKey === undefined ||
        compareMonthKeys(monthKey(point.year, point.month), todayKey) >= 0,
    )
    .map((point) => scaleForecastPoint(point, scale))
  const forecastAverage = averageSeries(forecastPoints)
  const forecastTotal = sumSeries(forecastPoints)
  const historicalAverage = averageSeries(historical)
  const changePct =
    historicalAverage === 0 ? 0 : ((forecastAverage - historicalAverage) / historicalAverage) * 100
  const peak = forecastPoints.reduce<ForecastResponse['points'][number] | null>(
    (best, point) => (!best || point.point > best.point ? point : best),
    null,
  )
  const weakest = forecastPoints.reduce<ForecastResponse['points'][number] | null>(
    (best, point) => (!best || point.point < best.point ? point : best),
    null,
  )

  return { changePct, forecastAverage, forecastTotal, historicalAverage, peak, weakest }
}

function buildSummaryCards(options: { horizon: number; stats: DemandStats }): SummaryLine[] {
  const changeTone =
    options.stats.changePct > 0 ? 'positive' : options.stats.changePct < 0 ? 'negative' : 'neutral'

  return [
    {
      title: 'Середній очікуваний попит',
      value: formatCount(options.stats.forecastAverage),
      detail: `Середній прогноз за ${options.horizon} міс.`,
      icon: Users,
      status: `${formatSignedPercent(options.stats.changePct)} до історичного періоду`,
      statusTone: changeTone,
      tone: 'amber',
    },
    {
      title: 'Очікуваний пік сезону',
      value: options.stats.peak
        ? `${monthLabel(options.stats.peak.year, options.stats.peak.month)} ${options.stats.peak.year}`
        : 'Очікується',
      detail: options.stats.peak
        ? `~${formatCount(options.stats.peak.point)} туристів`
        : 'Очікуємо прогноз',
      icon: CircleArrowUp,
      statusTone: 'positive',
      tone: 'emerald',
    },
    {
      title: 'Найслабший період',
      value: options.stats.weakest
        ? `${monthLabel(options.stats.weakest.year, options.stats.weakest.month)} ${options.stats.weakest.year}`
        : 'Очікується',
      detail: options.stats.weakest
        ? `~${formatCount(options.stats.weakest.point)} туристів`
        : 'Очікуємо прогноз',
      icon: CircleArrowDown,
      statusTone: 'negative',
      tone: 'red',
    },
    {
      title: 'Прогноз зміни попиту',
      value: formatSignedPercent(options.stats.changePct),
      detail: options.stats.forecastTotal
        ? `${formatCount(options.stats.forecastTotal)} туристів загалом`
        : 'Немає прогнозу',
      icon: TrendingUp,
      statusTone: changeTone,
      tone: 'blue',
    },
  ]
}

function ThemeIconButton() {
  const theme = useAppStore((state) => state.theme)
  const setTheme = useAppStore((state) => state.setTheme)
  const nextTheme = theme === 'dark' ? 'white' : 'dark'

  return (
    <button
      aria-label="Перемкнути тему"
      className="flex h-9 w-9 items-center justify-center rounded-lg text-app-muted transition-colors hover:bg-app-surface-muted hover:text-app-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
      type="button"
      onClick={() => setTheme(nextTheme)}
    >
      <Moon className="h-[18px] w-[18px]" strokeWidth={2.2} />
    </button>
  )
}

function DashboardTopBar({ regionName, period }: { regionName: string; period: string }) {
  const user = useAuthStore((state) => state.user)

  return (
    <header className="sticky top-0 z-20 border-b border-app-border bg-app-surface/95 px-4 backdrop-blur sm:px-6 lg:px-6">
      <div className="flex min-h-[64px] items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-2 lg:hidden">
            <AppBrandLink compact />
          </div>
          <nav
            aria-label="Навігаційний шлях"
            className="flex min-w-0 items-center gap-2 text-sm font-medium text-app-muted"
          >
            <span className="truncate">Дашборд</span>
            <ChevronDown className="h-3.5 w-3.5 -rotate-90" strokeWidth={2.2} />
            <span className="hidden truncate sm:inline">{regionName}</span>
            <ChevronDown className="hidden h-3.5 w-3.5 -rotate-90 sm:block" strokeWidth={2.2} />
            <span className="truncate font-bold text-[#102145] dark:text-app-foreground">
              {period}
            </span>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <ThemeIconButton />
          <button
            aria-label="Сповіщення"
            className="relative flex h-9 w-9 items-center justify-center rounded-lg text-app-muted transition-colors hover:bg-app-surface-muted hover:text-app-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            type="button"
          >
            <Bell className="h-[18px] w-[18px]" strokeWidth={2.2} />
            <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-red-500 ring-2 ring-app-surface" />
          </button>
          {user?.avatarUrl ? (
            <img alt="" className="h-9 w-9 rounded-full object-cover" src={user.avatarUrl} />
          ) : (
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#102145] text-xs font-bold text-white">
              {getInitials(user?.name, user?.email)}
            </span>
          )}
          <ChevronDown className="hidden h-4 w-4 text-app-muted sm:block" strokeWidth={2.25} />
        </div>
      </div>
    </header>
  )
}

function DashboardFilterPanel({
  activePeriod,
  customRange,
  disabled,
  isRefreshing,
  regionId,
  regionOptions,
  onCustomRangeChange,
  onPeriodChange,
  onRefresh,
  onRegionChange,
  onReset,
}: {
  activePeriod: PeriodValue
  customRange: MonthRange
  disabled?: boolean
  isRefreshing: boolean
  regionId: string
  regionOptions: Array<{ label: string; value: string }>
  onCustomRangeChange: (range: MonthRange) => void
  onPeriodChange: (option: PeriodOption) => void
  onRefresh: () => void
  onRegionChange: (value: string) => void
  onReset: () => void
}) {
  const [draftRange, setDraftRange] = useState(customRange)
  const [rangeError, setRangeError] = useState<string | null>(null)

  useEffect(() => {
    setDraftRange(customRange)
    setRangeError(null)
  }, [customRange.end, customRange.start])

  function applyDraftRange(field: keyof MonthRange, nextRange: MonthRange): MonthRange {
    if (!isMonthKey(nextRange.start) || !isMonthKey(nextRange.end)) {
      return nextRange
    }

    const start = clampMonthKey(nextRange.start)
    const end = clampMonthKey(nextRange.end)
    const appliedRange = { start, end }

    if (compareMonthKeys(start, end) > 0) {
      setRangeError(
        field === 'start'
          ? 'Дата "Від" не може бути пізніше дати "До".'
          : 'Дата "До" не може бути раніше дати "Від".',
      )

      return nextRange
    }

    setRangeError(null)
    onCustomRangeChange(appliedRange)

    return appliedRange
  }

  function updateDraftRange(field: keyof MonthRange, value: string): void {
    setDraftRange((current) => applyDraftRange(field, { ...current, [field]: value }))
  }

  function commitDraftRange(field: keyof MonthRange): void {
    if (!isMonthKey(draftRange.start) || !isMonthKey(draftRange.end)) {
      setRangeError(`Введіть період у форматі YYYY-MM, наприклад ${MIN_DATA_MONTH}.`)
      return
    }

    const start = normalizeMonthKey(draftRange.start, customRange.start)
    const end = normalizeMonthKey(draftRange.end, customRange.end)
    const nextRange = applyDraftRange(field, { start, end })

    setDraftRange(nextRange)
  }

  return (
    <div className="flex flex-col gap-4 px-4 py-5 sm:px-6 xl:flex-row xl:items-center xl:justify-between">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
        <div className="flex items-center gap-2 text-sm font-bold text-app-muted">
          <Filter className="h-4 w-4 text-app-muted" strokeWidth={2.2} />
          Фільтри:
        </div>

        <Select disabled={disabled} value={regionId} onValueChange={onRegionChange}>
          <SelectTrigger className="h-10 w-full rounded-[7px] bg-app-surface-muted shadow-none sm:w-[256px]">
            <MapPin className="mr-2 h-4 w-4 text-app-muted" strokeWidth={2.15} />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {regionOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="inline-grid min-h-10 grid-cols-2 rounded-[7px] border border-app-border bg-app-surface-muted p-1 sm:grid-cols-4">
          {periodOptions.map((option) => {
            const isActive = activePeriod === option.value

            return (
              <button
                key={option.value}
                aria-pressed={isActive}
                className={cn(
                  'min-w-[72px] rounded-md px-3 py-2 text-sm font-semibold text-app-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400',
                  isActive
                    ? 'bg-app-surface text-[#102145] shadow-sm'
                    : 'hover:text-app-foreground',
                )}
                type="button"
                onClick={() => onPeriodChange(option)}
              >
                {option.label}
              </button>
            )
          })}
        </div>

        {activePeriod === 'custom' ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1.5 text-xs font-bold uppercase tracking-normal text-app-muted">
              Від
              <input
                className="h-10 rounded-[7px] border border-app-border bg-app-surface px-3 text-sm font-semibold normal-case text-[#102145] outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100 dark:text-app-foreground dark:focus:ring-amber-500/20"
                inputMode="numeric"
                pattern="[0-9]{4}-(0[1-9]|1[0-2])"
                placeholder={MIN_DATA_MONTH}
                type="text"
                value={draftRange.start}
                onBlur={() => commitDraftRange('start')}
                onChange={(event) => updateDraftRange('start', event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.currentTarget.blur()
                  }
                }}
              />
            </label>
            <label className="grid gap-1.5 text-xs font-bold uppercase tracking-normal text-app-muted">
              До
              <input
                className="h-10 rounded-[7px] border border-app-border bg-app-surface px-3 text-sm font-semibold normal-case text-[#102145] outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100 dark:text-app-foreground dark:focus:ring-amber-500/20"
                inputMode="numeric"
                pattern="[0-9]{4}-(0[1-9]|1[0-2])"
                placeholder={MAX_DATA_MONTH}
                type="text"
                value={draftRange.end}
                onBlur={() => commitDraftRange('end')}
                onChange={(event) => updateDraftRange('end', event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.currentTarget.blur()
                  }
                }}
              />
            </label>
            {rangeError ? (
              <p className="rounded-[7px] border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 sm:col-span-2 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300">
                {rangeError}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-3 border-app-border sm:flex-row sm:items-center sm:justify-end xl:border-l xl:pl-8">
        <Button className="font-bold" variant="ghost" type="button" onClick={onReset}>
          Скинути фільтри
        </Button>
        <Button
          className="bg-amber-500 px-5 font-bold text-white shadow-none hover:bg-amber-600"
          disabled={isRefreshing}
          type="button"
          onClick={onRefresh}
        >
          <RefreshCcw
            className={cn('h-4 w-4', isRefreshing && 'animate-spin')}
            strokeWidth={2.35}
          />
          Оновити
        </Button>
      </div>
    </div>
  )
}

const summaryToneStyles: Record<SummaryLine['tone'], string> = {
  amber: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
  blue: 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300',
  emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
  red: 'bg-red-50 text-red-500 dark:bg-red-500/15 dark:text-red-300',
}

const summaryStatusStyles: Record<SummaryLine['statusTone'], string> = {
  negative: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300',
  neutral: 'bg-app-surface-muted text-app-muted',
  positive: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
}

function SummaryMetricCard({ metric }: { metric: SummaryLine }) {
  const Icon = metric.icon

  return (
    <Card className="min-h-[138px] rounded-[10px] p-5 shadow-none">
      <div className="flex h-full items-start gap-4">
        <span
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px]',
            summaryToneStyles[metric.tone],
          )}
        >
          <Icon className="h-5 w-5" strokeWidth={2.3} />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-normal text-app-muted">
            {metric.title}
          </p>
          <p className="mt-4 break-words text-3xl font-extrabold leading-none tracking-normal text-[#102145] dark:text-app-foreground">
            {metric.value}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            {metric.status ? (
              <span
                className={cn(
                  'inline-flex rounded-md px-2 py-1 font-bold',
                  summaryStatusStyles[metric.statusTone],
                )}
              >
                {metric.status}
              </span>
            ) : null}
            <span className="text-app-muted">{metric.detail}</span>
          </div>
        </div>
      </div>
    </Card>
  )
}

interface InsightCard {
  description: string
  label: string
  tone: 'amber' | 'blue' | 'emerald' | 'slate'
  title: string
  trend: 'up' | 'down' | 'flat'
}

interface ReportOptionProps {
  checked: boolean
  id: string
  label: string
  onChange: (checked: boolean) => void
}

const insightToneStyles: Record<InsightCard['tone'], string> = {
  amber: 'border-l-amber-500 bg-amber-50/35 text-amber-500 dark:bg-amber-500/10',
  blue: 'border-l-blue-400 bg-blue-50/35 text-blue-500 dark:bg-blue-500/10',
  emerald: 'border-l-emerald-500 bg-emerald-50/35 text-emerald-500 dark:bg-emerald-500/10',
  slate: 'border-l-slate-500 bg-slate-50/50 text-slate-500 dark:bg-slate-500/10',
}

function buildInsightCards(options: {
  historical: TimeSeriesPoint[]
  stats: DemandStats
}): InsightCard[] {
  const peak = options.stats.peak
  const weakest = options.stats.weakest
  const peakMonth = peak ? `${monthLabel(peak.year, peak.month)} ${peak.year}` : undefined
  const weakestMonth = weakest
    ? `${monthLabel(weakest.year, weakest.month)} ${weakest.year}`
    : undefined
  const valuedHistorical = options.historical.filter(
    (point): point is TimeSeriesPoint & { value: number } =>
      typeof point.value === 'number' && Number.isFinite(point.value),
  )
  const largestGrowth = valuedHistorical.reduce<{
    current: TimeSeriesPoint & { value: number }
    pct: number
  } | null>((best, current, index) => {
    const previous = valuedHistorical[index - 1]
    if (!previous || previous.value === 0) return best

    const pct = ((current.value - previous.value) / previous.value) * 100
    return !best || pct > best.pct ? { current, pct } : best
  }, null)

  return [
    {
      title: peakMonth ? `Очікується пік попиту: ${peakMonth}` : 'Очікується пік попиту в сезоні',
      description: peak
        ? `Попит може сягнути ${formatCount(peak.point)} туристів, ${formatSignedPercent(
            options.stats.changePct,
          )} до історичного середнього. Варто підготувати персонал і запаси.`
        : 'Пік стане доступним після завантаження прогнозу.',
      label: '#Сезонність',
      tone: 'amber',
      trend: 'up',
    },
    {
      title: weakestMonth
        ? `${weakestMonth} - найслабший місяць`
        : 'Найслабший місяць ще уточнюється',
      description: weakest
        ? `Очікується близько ${formatCount(
            weakest.point,
          )} туристів. Це зручний період для обслуговування, оновлень або промо-кампаній.`
        : 'Потрібен прогноз, щоб визначити найслабший період.',
      label: '#Оптимізація',
      tone: 'blue',
      trend: 'down',
    },
    {
      title: largestGrowth
        ? `${monthLabel(largestGrowth.current.year, largestGrowth.current.month)} показує найсильніше зростання`
        : 'Історичний тренд стабільний',
      description: largestGrowth
        ? `Історичні дані показують приріст ${formatSignedPercent(
            largestGrowth.pct,
          )} до попереднього місяця. Це допомагає пояснити сезонний імпульс.`
        : 'Недостатньо історичних точок для розрахунку місячного зростання.',
      label: '#Тренд',
      tone: 'emerald',
      trend: 'up',
    },
    {
      title: 'Планування на період прогнозу',
      description: options.stats.forecastTotal
        ? `Сумарний прогноз становить ${formatCount(
            options.stats.forecastTotal,
          )} туристів за вибраний горизонт. Перевірте графік і таблицю перед формуванням звіту.`
        : 'Сумарний прогноз буде показаний після відповіді сервера.',
      label: '#Планування',
      tone: 'slate',
      trend: 'flat',
    },
  ]
}

function InsightTrendIcon({ trend }: { trend: InsightCard['trend'] }) {
  if (trend === 'up') {
    return <ArrowUpRight className="h-4 w-4" strokeWidth={2.35} />
  }

  if (trend === 'down') {
    return <ArrowDownRight className="h-4 w-4" strokeWidth={2.35} />
  }

  return <Calendar className="h-4 w-4" strokeWidth={2.25} />
}

function InsightCardView({ insight }: { insight: InsightCard }) {
  return (
    <article
      className={cn(
        'rounded-[9px] border border-app-border border-l-4 p-4 shadow-sm',
        insightToneStyles[insight.tone],
      )}
    >
      <div className="flex items-start gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] bg-app-surface">
          <InsightTrendIcon trend={insight.trend} />
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-extrabold leading-5 text-[#102145] dark:text-app-foreground">
            {insight.title}
          </h3>
          <p className="mt-2 text-sm leading-6 text-app-muted">{insight.description}</p>
          <span className="mt-3 inline-flex rounded-full border border-app-border bg-app-surface px-3 py-1 text-xs font-medium text-app-muted">
            {insight.label}
          </span>
        </div>
      </div>
    </article>
  )
}

function DashboardInsights({ insights }: { insights: InsightCard[] }) {
  return (
    <Card className="rounded-[10px] p-6 shadow-none">
      <div className="flex items-start gap-3">
        <Lightbulb className="mt-1 h-5 w-5 text-amber-500" strokeWidth={2.35} />
        <div>
          <h2 className="text-xl font-extrabold tracking-normal text-[#102145] dark:text-app-foreground">
            Аналітичні висновки
          </h2>
          <p className="mt-1 text-sm text-app-muted">
            Автоматично сформовані підказки на основі даних
          </p>
        </div>
      </div>

      <div className="mt-7 grid gap-4 xl:grid-cols-2">
        {insights.map((insight) => (
          <InsightCardView key={insight.title} insight={insight} />
        ))}
      </div>

      <button
        className="mt-6 inline-flex items-center gap-2 text-sm font-extrabold text-[#102145] transition-colors hover:text-amber-600 dark:text-app-foreground"
        type="button"
      >
        Показати всі висновки
        <ArrowRight className="h-4 w-4" strokeWidth={2.4} />
      </button>
    </Card>
  )
}

function ReportOption({ checked, id, label, onChange }: ReportOptionProps) {
  return (
    <label className="flex items-center gap-3 text-sm font-medium text-[#102145] dark:text-app-foreground">
      <input
        id={id}
        className="h-5 w-5 rounded border-app-border accent-amber-500"
        checked={checked}
        type="checkbox"
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  )
}

function ReportBuilderPanel({
  dataRowsCount,
  format,
  generatedAtLabel,
  isSaved,
  period,
  regionName,
  onDownload,
  onFormatChange,
  onSave,
  onSectionChange,
  sections,
}: {
  dataRowsCount: number
  format: ReportFormat
  generatedAtLabel: string
  isSaved: boolean
  period: string
  regionName: string
  onDownload: () => void
  onFormatChange: (format: ReportFormat) => void
  onSave: () => void
  onSectionChange: (key: ReportSectionKey, checked: boolean) => void
  sections: Record<ReportSectionKey, boolean>
}) {
  return (
    <Card className="rounded-[10px] p-6 shadow-none">
      <div className="flex items-center gap-3">
        <FileText className="h-5 w-5 text-amber-500" strokeWidth={2.25} />
        <h2 className="text-xl font-extrabold text-[#102145] dark:text-app-foreground">
          Сформувати звіт
        </h2>
      </div>

      <div className="mt-6 rounded-[7px] border border-app-border bg-app-surface-muted p-3">
        <p className="text-xs font-bold uppercase tracking-normal text-app-muted">
          Поточні параметри
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-app-border bg-app-surface px-2 py-1 text-xs font-bold text-[#102145] dark:text-app-foreground">
            <MapPin className="h-3.5 w-3.5 text-amber-500" strokeWidth={2.2} />
            {regionName}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-app-border bg-app-surface px-2 py-1 text-xs font-bold text-[#102145] dark:text-app-foreground">
            <Calendar className="h-3.5 w-3.5 text-amber-500" strokeWidth={2.2} />
            {period}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-app-border bg-app-surface px-2 py-1 text-xs font-bold text-[#102145] dark:text-app-foreground">
            <FileSpreadsheet className="h-3.5 w-3.5 text-amber-500" strokeWidth={2.2} />
            {dataRowsCount} рядків
          </span>
        </div>
        <p className="mt-3 text-xs leading-5 text-app-muted">{generatedAtLabel}</p>
      </div>

      <div className="mt-5 grid gap-3">
        {reportSectionOptions.map((option) => (
          <ReportOption
            key={option.key}
            checked={sections[option.key]}
            id={`report-${option.key}`}
            label={option.label}
            onChange={(checked) => onSectionChange(option.key, checked)}
          />
        ))}
      </div>

      <div className="mt-6 grid grid-cols-2 gap-2">
        <button
          aria-pressed={format === 'pdf'}
          className={cn(
            'h-10 rounded-[7px] border text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400',
            format === 'pdf'
              ? 'border-amber-500 text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-500/10'
              : 'border-app-border text-app-muted hover:bg-app-surface-muted',
          )}
          type="button"
          onClick={() => onFormatChange('pdf')}
        >
          PDF
        </button>
        <button
          aria-pressed={format === 'xlsx'}
          className={cn(
            'h-10 rounded-[7px] border text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400',
            format === 'xlsx'
              ? 'border-amber-500 text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-500/10'
              : 'border-app-border text-app-muted hover:bg-app-surface-muted',
          )}
          type="button"
          onClick={() => onFormatChange('xlsx')}
        >
          XLSX
        </button>
      </div>

      <Button
        className="mt-5 w-full bg-amber-500 font-bold text-white shadow-none hover:bg-amber-600"
        type="button"
        onClick={onDownload}
      >
        <Download className="h-4 w-4" strokeWidth={2.35} />
        Завантажити звіт
      </Button>
      <Button className="mt-3 w-full shadow-none" variant="outline" type="button" onClick={onSave}>
        <Save className="h-4 w-4" strokeWidth={2.35} />
        Зберегти параметри
      </Button>
      <p className="mt-4 text-center text-xs text-app-muted">
        {isSaved
          ? 'Параметри збережено для поточного браузера'
          : 'Звіт генерується протягом кількох секунд'}
      </p>
    </Card>
  )
}

function formatGeneratedAtLabel(value?: string): string {
  if (!value) return `Оновлено: ${formatMonthKeyLabel(MAX_DATA_MONTH)}`

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return `Оновлено: ${formatMonthKeyLabel(MAX_DATA_MONTH)}`

  return `Оновлено: ${new Intl.DateTimeFormat('uk-UA', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)}`
}

function csvCell(value: string | number | undefined): string {
  const text = String(value ?? '')

  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function ForecastDashboard() {
  const storedSelectedRegion = useAppStore((state) => state.selectedRegion)
  const setStoredSelectedRegion = useAppStore((state) => state.setSelectedRegion)
  const storedDateRange = useAppStore((state) => state.dateRange)
  const setDateRange = useAppStore((state) => state.setDateRange)
  const [regionId, setRegionId] = useState(storedSelectedRegion ?? DEFAULT_REGION_ID)
  const [activePeriod, setActivePeriod] = useState<PeriodValue>('custom')
  const [reportFormat, setReportFormat] = useState<ReportFormat>('pdf')
  const [reportSections, setReportSections] =
    useState<Record<ReportSectionKey, boolean>>(defaultReportSections)
  const [reportSettingsSaved, setReportSettingsSaved] = useState(false)
  const addReport = useReportsStore((state) => state.addReport)
  const showToast = useToastStore((state) => state.showToast)
  const model: ForecastModel = 'HOLT_WINTERS'

  const customRange = useMemo(
    () =>
      sanitizeMonthRange({
        start: storedDateRange.start,
        end: storedDateRange.end,
      }),
    [storedDateRange.end, storedDateRange.start],
  )
  const activePeriodOption =
    periodOptions.find((option) => option.value === activePeriod) ?? periodOptions[2]
  const horizon =
    activePeriod === 'custom'
      ? Math.min(DEFAULT_HORIZON, countMonthsInRange(customRange))
      : activePeriodOption.horizon
  const from = activePeriod === 'custom' ? customRange.start : historicalFrom(horizon)
  const to = activePeriod === 'custom' ? customRange.end : MAX_DATA_MONTH
  const periodText = periodLabel(activePeriod, horizon, customRange)

  const regionsQuery = useQuery({
    queryKey: ['regions'],
    queryFn: getRegions,
  })
  const regions = regionsQuery.data ?? DEFAULT_REGIONS
  const selectedRegion = regions.find((region) => region.id === regionId)
  const effectiveRegion = selectedRegion ?? DEFAULT_REGIONS[0]
  const effectiveRegionId = effectiveRegion.id

  useEffect(() => {
    if (!storedSelectedRegion || storedSelectedRegion === regionId) {
      return
    }

    if (regions.some((region) => region.id === storedSelectedRegion)) {
      setRegionId(storedSelectedRegion)
    }
  }, [regionId, regions, storedSelectedRegion])

  useEffect(() => {
    if (!regionsQuery.data || selectedRegion) {
      return
    }

    setRegionId(DEFAULT_REGION_ID)
    if (storedSelectedRegion) {
      setStoredSelectedRegion(DEFAULT_REGION_ID)
    }
  }, [regionsQuery.data, selectedRegion, setStoredSelectedRegion, storedSelectedRegion])

  const historicalQuery = useQuery({
    queryKey: ['regions', effectiveRegionId, 'nights', from, to],
    queryFn: () => getNights(effectiveRegionId, from, to),
    enabled: Boolean(effectiveRegionId),
  })
  const adjustedHorizon = horizon + ELAPSED_FORECAST_MONTHS
  const forecastQuery = useQuery({
    queryKey: ['forecasts', effectiveRegionId, adjustedHorizon, model],
    queryFn: () => getForecast(effectiveRegionId, adjustedHorizon, model),
    enabled: Boolean(effectiveRegionId),
  })

  const regionOptions = regions.map((region) => ({
    label: formatShortRegionName(region),
    value: region.id,
  }))
  const selectedRegionName = formatRegionName(effectiveRegion)
  const selectedShortRegionName = formatShortRegionName(effectiveRegion)
  const currentFilenamePeriod =
    activePeriod === 'custom' ? `${customRange.start}_${customRange.end}` : `${horizon}m`
  const currentDashboardSnapshot = useMemo<DashboardDataSnapshot | null>(() => {
    if (!historicalQuery.data || !forecastQuery.data) {
      return null
    }

    return {
      filenamePeriod: currentFilenamePeriod,
      forecast: forecastQuery.data,
      historical: historicalQuery.data.data,
      historicalGapNote: historicalQuery.data.gapNote,
      horizon,
      periodText,
      regionId: effectiveRegionId,
      regionName: selectedRegionName,
      shortRegionName: selectedShortRegionName,
    }
  }, [
    currentFilenamePeriod,
    effectiveRegionId,
    forecastQuery.data,
    historicalQuery.data,
    horizon,
    periodText,
    selectedRegionName,
    selectedShortRegionName,
  ])
  const [dashboardSnapshot, setDashboardSnapshot] = useState<DashboardDataSnapshot | null>(null)

  useEffect(() => {
    if (!currentDashboardSnapshot || historicalQuery.isFetching || forecastQuery.isFetching) {
      return
    }

    setDashboardSnapshot(currentDashboardSnapshot)
  }, [currentDashboardSnapshot, forecastQuery.isFetching, historicalQuery.isFetching])

  const displayedDashboard = dashboardSnapshot ?? currentDashboardSnapshot
  const displayedHistorical = displayedDashboard?.historical ?? []
  const displayedForecast = displayedDashboard?.forecast
  const displayedHorizon = displayedDashboard?.horizon ?? horizon
  const displayedRegionId = displayedDashboard?.regionId ?? effectiveRegionId
  const displayedRegionName = displayedDashboard?.regionName ?? selectedRegionName
  const displayedShortRegionName = displayedDashboard?.shortRegionName ?? selectedShortRegionName
  const displayedPeriodText = displayedDashboard?.periodText ?? periodText
  const displayedFilenamePeriod = displayedDashboard?.filenamePeriod ?? currentFilenamePeriod
  const trajectory = useMemo(
    () => buildTrajectory(displayedHistorical, displayedForecast),
    [displayedForecast, displayedHistorical],
  )
  const yDomain = useMemo(() => chartDomain(trajectory), [trajectory])
  const demandStats = useMemo(
    () => buildDemandStats(displayedForecast, displayedHistorical, TODAY_MONTH_KEY),
    [displayedForecast, displayedHistorical],
  )
  const summaryCards = useMemo(
    () => buildSummaryCards({ horizon: displayedHorizon, stats: demandStats }),
    [demandStats, displayedHorizon],
  )
  const firstForecastPoint = displayedForecast?.points[0]
  const forecastStartMonth = firstForecastPoint
    ? monthKey(firstForecastPoint.year, firstForecastPoint.month)
    : undefined
  const peakMonth = demandStats.peak
    ? monthKey(demandStats.peak.year, demandStats.peak.month)
    : undefined
  const insights = useMemo(
    () => buildInsightCards({ historical: displayedHistorical, stats: demandStats }),
    [demandStats, displayedHistorical],
  )
  const isLoading = historicalQuery.isLoading || forecastQuery.isLoading
  const isRefreshing =
    regionsQuery.isFetching || historicalQuery.isFetching || forecastQuery.isFetching
  const isUnavailable = (historicalQuery.isError || forecastQuery.isError) && !displayedDashboard
  const isInitialLoading = isLoading && !displayedDashboard
  const hasNoData =
    !isLoading && !isUnavailable && Boolean(displayedDashboard) && trajectory.length === 0
  const generatedAtLabel = formatGeneratedAtLabel(displayedForecast?.generatedAt)
  const gapNote = displayedDashboard?.historicalGapNote ?? displayedForecast?.gapNote
  const chartFootnote = gapNote
    ? `Дані: Держстат України, агреговані показники бронювань. Прогноз побудовано на основі моделі Holt-Winters. ${gapNote}`
    : undefined
  const averageDemand = toThousands(demandStats.historicalAverage || demandStats.forecastAverage)

  function updateRegion(value: string): void {
    setRegionId(value)
    setStoredSelectedRegion(value)
    setReportSettingsSaved(false)
  }

  function updateCustomRange(range: MonthRange): void {
    const safeRange = sanitizeMonthRange(range)

    setActivePeriod('custom')
    setDateRange(safeRange)
    setReportSettingsSaved(false)
  }

  function resetFilters(): void {
    updateRegion(DEFAULT_REGION_ID)
    setActivePeriod('custom')
    setDateRange(DEFAULT_CUSTOM_RANGE)
    setReportSettingsSaved(false)
  }

  function refreshDashboard(): void {
    void Promise.all([regionsQuery.refetch(), historicalQuery.refetch(), forecastQuery.refetch()])
  }

  function updateReportSection(key: ReportSectionKey, checked: boolean): void {
    setReportSections((current) => ({ ...current, [key]: checked }))
    setReportSettingsSaved(false)
  }

  function selectedReportSections(): string[] {
    return reportSectionOptions
      .filter((option) => reportSections[option.key])
      .map((option) => option.label)
  }

  function validateReportAction(): boolean {
    if (isInitialLoading || isRefreshing) {
      showToast({
        message: 'Дочекайтесь завершення оновлення даних перед формуванням звіту.',
        title: 'Дані ще завантажуються',
        tone: 'error',
      })
      return false
    }

    if (isUnavailable) {
      showToast({
        message: 'Спершу відновіть підключення до даних або спробуйте оновити сторінку.',
        title: 'Неможливо сформувати звіт',
        tone: 'error',
      })
      return false
    }

    if (selectedReportSections().length === 0) {
      showToast({
        message: 'Оберіть хоча б одну секцію у формі звіту.',
        title: 'Немає секцій звіту',
        tone: 'error',
      })
      return false
    }

    if (trajectory.length === 0) {
      showToast({
        message: 'Для вибраних фільтрів немає даних. Спробуйте інший регіон або період.',
        title: 'Даних не знайдено',
        tone: 'error',
      })
      return false
    }

    return true
  }

  function reportRows(): SavedReportDataRow[] {
    return trajectory.map((point) => ({
      confidence: point.confidenceRange
        ? `${point.confidenceRange[0]}-${point.confidenceRange[1]} тис.`
        : '',
      forecast: point.forecast === undefined ? '' : `${point.forecast} тис.`,
      historical: point.historical === undefined ? '' : `${point.historical} тис.`,
      month: point.month,
    }))
  }

  function reportTitle(): string {
    const prefix = reportSections.table ? 'Табличний звіт' : 'Прогноз попиту'

    return `${prefix} - ${displayedRegionName}`
  }

  function buildReportDraft(): NewSavedReport {
    return {
      format: reportFormat,
      insights: insights.map((insight) => ({
        description: insight.description,
        label: insight.label,
        title: insight.title,
      })),
      metrics: summaryCards.map((metric) => ({
        detail: metric.detail,
        status: metric.status,
        title: metric.title,
        value: metric.value,
      })),
      period: displayedPeriodText,
      regionId: displayedRegionId,
      regionName: displayedShortRegionName,
      rows: reportRows(),
      sections: selectedReportSections(),
      title: reportTitle(),
    }
  }

  async function exportSummary(): Promise<void> {
    if (!validateReportAction()) return

    const selectedSections = selectedReportSections()
    const includeRows = reportSections.chart || reportSections.confidence || reportSections.table
    const rows = reportRows()

    const content =
      reportFormat === 'xlsx'
        ? [
            ['Звіт прогнозу Tourscope'],
            ['Регіон', displayedRegionName],
            ['Період', displayedPeriodText],
            ['Оновлення', generatedAtLabel],
            ['Секції', selectedSections.join('; ')],
            [],
            ...(reportSections.metrics
              ? [
                  ['Показник', 'Значення', 'Деталі', 'Статус'],
                  ...summaryCards.map((metric) => [
                    metric.title,
                    metric.value,
                    metric.detail,
                    metric.status ?? '',
                  ]),
                  [],
                ]
              : []),
            ...(reportSections.insights
              ? [
                  ['Висновок', 'Коментар', 'Мітка'],
                  ...insights.map((insight) => [insight.title, insight.description, insight.label]),
                  [],
                ]
              : []),
            ...(includeRows
              ? [
                  ['Місяць', 'Історичні дані', 'Прогноз', 'Довірчий інтервал'],
                  ...rows.map((row) => [row.month, row.historical, row.forecast, row.confidence]),
                ]
              : []),
          ]
            .map((row) => row.map(csvCell).join(','))
            .join('\n')
        : [
            'Звіт прогнозу Tourscope',
            `Регіон: ${displayedRegionName}`,
            `Період: ${displayedPeriodText}`,
            generatedAtLabel,
            `Секції: ${selectedSections.join(', ') || 'не вибрано'}`,
            '',
            ...(reportSections.metrics
              ? [
                  'Ключові показники',
                  ...summaryCards.map((metric) =>
                    [
                      `${metric.title}: ${metric.value}`,
                      metric.detail,
                      metric.status ? `(${metric.status})` : '',
                    ]
                      .filter(Boolean)
                      .join(' '),
                  ),
                  '',
                ]
              : []),
            ...(reportSections.insights
              ? [
                  'Аналітичні висновки',
                  ...insights.map((insight) => `${insight.title}: ${insight.description}`),
                  '',
                ]
              : []),
            ...(includeRows
              ? [
                  'Дані за місяцями',
                  ...rows.map(
                    (row) =>
                      `${row.month}: факт ${row.historical || '-'}, прогноз ${
                        row.forecast || '-'
                      }, інтервал ${row.confidence || '-'}`,
                  ),
                ]
              : []),
          ].join('\n')

    const blob = new Blob([reportFormat === 'xlsx' ? `\uFEFF${content}` : content], {
      type: reportFormat === 'xlsx' ? 'text/csv;charset=utf-8' : 'text/plain;charset=utf-8',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `flowtrip-${displayedRegionId}-${displayedFilenamePeriod}-report.${
      reportFormat === 'xlsx' ? 'csv' : 'txt'
    }`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    await addReport(buildReportDraft())
    showToast({
      message: 'Звіт успішно завантажено та додано до розділу "Мої звіти".',
      title: 'Успіх',
      tone: 'success',
    })
  }

  function exportChartData(): void {
    if (trajectory.length === 0) {
      showToast({
        message: 'Немає точок графіка для експорту.',
        title: 'Даних не знайдено',
        tone: 'error',
      })
      return
    }

    const rows = [
      ['Місяць', 'Історичні дані, тис.', 'Прогноз, тис.', 'CI80 мін., тис.', 'CI80 макс., тис.'],
      ...trajectory.map((point) => [
        point.month,
        point.historical ?? '',
        point.forecast ?? '',
        point.confidenceRange?.[0] ?? '',
        point.confidenceRange?.[1] ?? '',
      ]),
    ]
    const blob = new Blob([`\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\n')}`], {
      type: 'text/csv;charset=utf-8',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')

    link.href = url
    link.download = `flowtrip-${displayedRegionId}-${displayedFilenamePeriod}-chart.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    showToast({
      message: 'CSV з даними графіка успішно завантажено.',
      title: 'Успіх',
      tone: 'success',
    })
  }

  async function saveReportSettings(): Promise<void> {
    if (!validateReportAction()) return

    if (typeof window !== 'undefined') {
      const reportSettings = {
        activePeriod,
        customRange,
        regionId: effectiveRegionId,
        reportFormat,
        reportSections,
      }

      window.localStorage.setItem('flowtrip-report-settings', JSON.stringify(reportSettings))
      void updatePreferences({ reportSettings }).catch(() => {
        // The local snapshot is still available if backend preference sync fails.
      })
    }

    await addReport(buildReportDraft())
    setReportSettingsSaved(true)
    showToast({
      message: 'Параметри та знімок звіту збережено.',
      title: 'Успіх',
      tone: 'success',
    })
  }

  return (
    <main className="min-h-screen bg-app-surface-muted text-app-foreground">
      <div className="min-h-screen lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
        <AppSidebar />

        <div className="min-w-0">
          <DashboardTopBar regionName={displayedRegionName} period={displayedPeriodText} />

          <div className="grid w-full gap-6 px-4 py-8 sm:px-6 lg:px-10">
            <Card className="overflow-hidden rounded-[10px] shadow-none">
              <DashboardFilterPanel
                activePeriod={activePeriod}
                customRange={customRange}
                disabled={regionsQuery.isLoading}
                isRefreshing={isRefreshing}
                regionId={effectiveRegionId}
                regionOptions={regionOptions}
                onCustomRangeChange={updateCustomRange}
                onPeriodChange={(option) => {
                  setActivePeriod(option.value)
                  setReportSettingsSaved(false)
                }}
                onRefresh={refreshDashboard}
                onRegionChange={updateRegion}
                onReset={resetFilters}
              />
            </Card>

            {isInitialLoading ? (
              <DashboardSkeleton />
            ) : isUnavailable ? (
              <FeedbackState
                actionLabel="Спробувати знову"
                description="Не вдалося завантажити дані. Перевірте з'єднання з інтернетом або спробуйте ще раз."
                icon={AlertCircle}
                title="Щось пішло не так"
                tone="red"
                onAction={refreshDashboard}
              />
            ) : hasNoData ? (
              <FeedbackState
                actionLabel="Скинути фільтри"
                description={`Для ${displayedRegionName} за вибраний період даних недостатньо. Спробуйте інший регіон або ширший часовий діапазон.`}
                icon={Search}
                title="Даних не знайдено"
                onAction={resetFilters}
              />
            ) : (
              <>
                <section className="grid gap-6 md:grid-cols-2 2xl:grid-cols-4">
                  {summaryCards.map((metric) => (
                    <SummaryMetricCard key={metric.title} metric={metric} />
                  ))}
                </section>

                <DemandChart
                  averageDemand={averageDemand}
                  data={trajectory}
                  footnote={chartFootnote}
                  forecastStartMonth={forecastStartMonth}
                  onDownloadData={exportChartData}
                  peakMonth={peakMonth}
                  regionName={displayedRegionName}
                  updatedLabel={generatedAtLabel}
                  yDomain={yDomain}
                />

                <section className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(320px,550px)]">
                  <DashboardInsights insights={insights} />
                  <ReportBuilderPanel
                    dataRowsCount={trajectory.length}
                    format={reportFormat}
                    generatedAtLabel={generatedAtLabel}
                    isSaved={reportSettingsSaved}
                    period={displayedPeriodText}
                    regionName={displayedShortRegionName}
                    sections={reportSections}
                    onDownload={() => void exportSummary()}
                    onFormatChange={(format) => {
                      setReportFormat(format)
                      setReportSettingsSaved(false)
                    }}
                    onSave={() => void saveReportSettings()}
                    onSectionChange={updateReportSection}
                  />
                </section>
              </>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
