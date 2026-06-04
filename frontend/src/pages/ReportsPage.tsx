import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bell,
  Calendar,
  ChevronDown,
  Download,
  FileText,
  MapPin,
  Moon,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import { AppBrandLink, AppSidebar } from '../components/layout/AppSidebar'
import { Card } from '../components/ui/card'
import { FeedbackState, ReportsSkeleton } from '../components/ui/feedback'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select'
import { cn } from '../lib/cn'
import { useAppStore } from '../store/useAppStore'
import { useAuthStore } from '../store/useAuthStore'
import {
  useReportsStore,
  type SavedReport,
  type SavedReportDataRow,
} from '../store/useReportsStore'
import { useToastStore } from '../store/useToastStore'

const FILTER_ALL = 'all'
function normalizeText(value: string): string {
  return value.toLocaleLowerCase('uk-UA')
}

function getInitials(name?: string, email?: string): string {
  const source = name?.trim() || email?.split('@')[0] || 'Користувач Tourscope'
  const parts = source.split(/\s+/).filter(Boolean)

  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase()
  }

  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function csvCell(value: string | number | undefined): string {
  const text = String(value ?? '')

  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function rowsToCsv(rows: Array<Array<string | number | undefined>>): string {
  return rows.map((row) => row.map(csvCell).join(',')).join('\n')
}

function filenamePart(value: string): string {
  return normalizeText(value)
    .replace(/[^a-zа-яіїєґ0-9]+/giu, '-')
    .replace(/^-|-$/g, '')
}

function formatCreatedAt(value: string): string {
  const createdAt = new Date(value)
  if (Number.isNaN(createdAt.getTime())) return 'невідомо'

  const diffDays = Math.max(
    0,
    Math.floor((Date.now() - createdAt.getTime()) / (24 * 60 * 60 * 1000)),
  )

  if (diffDays === 0) return 'сьогодні'
  if (diffDays === 1) return '1 день тому'
  if (diffDays < 5) return `${diffDays} дні тому`
  if (diffDays < 7) return `${diffDays} днів тому`

  const diffWeeks = Math.floor(diffDays / 7)
  if (diffWeeks === 1) return '1 тиждень тому'
  if (diffWeeks < 5) return `${diffWeeks} тижні тому`

  const diffMonths = Math.floor(diffDays / 30)
  if (diffMonths <= 1) return '1 місяць тому'

  return `${diffMonths} місяці тому`
}

function reportYears(report: SavedReport): string[] {
  return Array.from(new Set(report.period.match(/\d{4}/g) ?? []))
}

function reportRowsForDownload(report: SavedReport): SavedReportDataRow[] {
  return report.rows.length
    ? report.rows
    : [
        {
          confidence: '',
          forecast: '',
          historical: '',
          month: report.period,
        },
      ]
}

function reportTextContent(report: SavedReport): string {
  const rows = reportRowsForDownload(report)

  return [
    'Звіт прогнозу Tourscope',
    `Назва: ${report.title}`,
    `Регіон: ${report.regionName}`,
    `Період: ${report.period}`,
    `Формат: ${report.format.toUpperCase()}`,
    `Дата створення: ${new Intl.DateTimeFormat('uk-UA', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(report.createdAt))}`,
    `Секції: ${report.sections.join(', ') || 'не вибрано'}`,
    '',
    'Ключові показники',
    ...report.metrics.map((metric) =>
      [metric.title, metric.value, metric.detail, metric.status ? `(${metric.status})` : '']
        .filter(Boolean)
        .join(' - '),
    ),
    '',
    'Аналітичні висновки',
    ...report.insights.map((insight) => `${insight.title}: ${insight.description}`),
    '',
    'Дані за періодами',
    ...rows.map(
      (row) =>
        `${row.month}: факт ${row.historical || '-'}, прогноз ${row.forecast || '-'}, інтервал ${
          row.confidence || '-'
        }`,
    ),
  ].join('\n')
}

function reportCsvContent(report: SavedReport): string {
  const rows = reportRowsForDownload(report)

  return rowsToCsv([
    ['Звіт прогнозу Tourscope'],
    ['Назва', report.title],
    ['Регіон', report.regionName],
    ['Період', report.period],
    ['Формат', report.format.toUpperCase()],
    [],
    ['Показник', 'Значення', 'Деталі', 'Статус'],
    ...report.metrics.map((metric) => [
      metric.title,
      metric.value,
      metric.detail,
      metric.status ?? '',
    ]),
    [],
    ['Висновок', 'Коментар', 'Мітка'],
    ...report.insights.map((insight) => [insight.title, insight.description, insight.label]),
    [],
    ['Місяць', 'Історичні дані', 'Прогноз', 'Довірчий інтервал'],
    ...rows.map((row) => [row.month, row.historical, row.forecast, row.confidence]),
  ])
}

function downloadReport(report: SavedReport): void {
  const isSpreadsheet = report.format === 'xlsx'
  const content = isSpreadsheet ? `\uFEFF${reportCsvContent(report)}` : reportTextContent(report)
  const blob = new Blob([content], {
    type: isSpreadsheet ? 'text/csv;charset=utf-8' : 'text/plain;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')

  link.href = url
  link.download = `flowtrip-${filenamePart(report.title)}.${isSpreadsheet ? 'csv' : 'txt'}`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function ThemeIconButton() {
  const theme = useAppStore((state) => state.theme)
  const setTheme = useAppStore((state) => state.setTheme)

  return (
    <button
      aria-label="Перемкнути тему"
      className="flex h-9 w-9 items-center justify-center rounded-lg text-app-muted transition-colors hover:bg-app-surface-muted hover:text-app-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
      type="button"
      onClick={() => setTheme(theme === 'dark' ? 'white' : 'dark')}
    >
      <Moon className="h-[18px] w-[18px]" strokeWidth={2.2} />
    </button>
  )
}

function ReportsHeader() {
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
            <span className="truncate font-bold text-[#102145] dark:text-app-foreground">
              Мої звіти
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

function FormatBadge({ format }: { format: SavedReport['format'] }) {
  const isPdf = format === 'pdf'

  return (
    <span
      className={cn(
        'inline-flex rounded-md border px-3 py-1 text-xs font-bold uppercase',
        isPdf
          ? 'border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300'
          : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
      )}
    >
      {format}
    </span>
  )
}

function ReportIcon({ format }: { format: SavedReport['format'] }) {
  const isPdf = format === 'pdf'

  return (
    <span
      className={cn(
        'flex h-10 w-10 shrink-0 items-center justify-center rounded-[7px]',
        isPdf ? 'bg-amber-100 text-amber-500' : 'bg-emerald-50 text-emerald-600',
      )}
    >
      <FileText className="h-5 w-5" strokeWidth={2.25} />
    </span>
  )
}

function RegionPill({ name }: { name: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-app-border bg-app-surface-muted px-2.5 py-1 text-xs font-bold text-[#102145] dark:text-app-foreground">
      <MapPin className="h-3.5 w-3.5 text-amber-500" strokeWidth={2.15} />
      {name}
    </span>
  )
}

export default function ReportsPage() {
  const isReportsLoading = useReportsStore((state) => state.isLoading)
  const loadReports = useReportsStore((state) => state.loadReports)
  const reports = useReportsStore((state) => state.reports)
  const deleteReport = useReportsStore((state) => state.deleteReport)
  const showToast = useToastStore((state) => state.showToast)
  const [isBooting, setIsBooting] = useState(true)
  const [query, setQuery] = useState('')
  const [periodFilter, setPeriodFilter] = useState(FILTER_ALL)
  const [regionFilter, setRegionFilter] = useState(FILTER_ALL)
  const searchError =
    query.length > 80 ? 'Пошуковий запит має бути не довшим за 80 символів.' : null

  useEffect(() => {
    const timer = window.setTimeout(() => setIsBooting(false), 300)

    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    void loadReports()
  }, [loadReports])

  const regionOptions = useMemo(
    () =>
      Array.from(
        new Map(reports.map((report) => [report.regionId, report.regionName])).entries(),
      ).sort((a, b) => a[1].localeCompare(b[1], 'uk-UA')),
    [reports],
  )
  const periodOptions = useMemo(
    () => Array.from(new Set(reports.flatMap(reportYears))).sort((a, b) => Number(b) - Number(a)),
    [reports],
  )
  const filteredReports = useMemo(() => {
    if (searchError) return []

    const search = normalizeText(query.trim())

    return reports.filter((report) => {
      const matchesSearch =
        !search ||
        normalizeText(`${report.title} ${report.regionName} ${report.period}`).includes(search)
      const matchesRegion = regionFilter === FILTER_ALL || report.regionId === regionFilter
      const matchesPeriod = periodFilter === FILTER_ALL || report.period.includes(periodFilter)

      return matchesSearch && matchesRegion && matchesPeriod
    })
  }, [periodFilter, query, regionFilter, reports, searchError])

  function resetFilters(): void {
    setQuery('')
    setPeriodFilter(FILTER_ALL)
    setRegionFilter(FILTER_ALL)
  }

  async function confirmDelete(report: SavedReport): Promise<void> {
    if (window.confirm(`Видалити звіт "${report.title}"?`)) {
      await deleteReport(report.id)
      showToast({
        message: 'Звіт видалено зі списку збережених.',
        title: 'Успіх',
        tone: 'success',
      })
    }
  }

  function handleDownload(report: SavedReport): void {
    try {
      downloadReport(report)
      showToast({
        message: 'Звіт успішно завантажено.',
        title: 'Успіх',
        tone: 'success',
      })
    } catch {
      showToast({
        message: 'Не вдалося підготувати файл. Спробуйте ще раз.',
        title: 'Щось пішло не так',
        tone: 'error',
      })
    }
  }

  return (
    <main className="min-h-screen bg-app-surface-muted text-app-foreground">
      <div className="min-h-screen lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
        <AppSidebar />

        <div className="min-w-0">
          <ReportsHeader />

          <div className="grid w-full gap-8 px-4 py-8 sm:px-6 lg:px-10">
            <section className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h1 className="text-4xl font-extrabold leading-tight tracking-normal text-[#102145] dark:text-app-foreground">
                  Мої звіти
                </h1>
                <p className="mt-2 text-sm font-medium text-app-muted">
                  Раніше збережені аналітичні звіти
                </p>
              </div>

              <Link
                className="inline-flex h-10 items-center justify-center gap-2 rounded-[7px] bg-amber-500 px-5 text-sm font-bold text-white shadow-none transition-colors hover:bg-amber-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-app-background"
                to="/dashboard"
              >
                <Plus className="h-4 w-4" strokeWidth={2.4} />
                Новий звіт
              </Link>
            </section>

            {isBooting || isReportsLoading ? (
              <ReportsSkeleton />
            ) : (
              <>
                <Card className="rounded-[10px] p-4 shadow-none">
                  <div className="grid gap-3 xl:grid-cols-[minmax(260px,1fr)_192px_192px_auto] xl:items-start">
                    <div>
                      <label className="relative block">
                        <Search
                          className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-app-muted"
                          strokeWidth={2.2}
                        />
                        <input
                          aria-invalid={Boolean(searchError)}
                          className={cn(
                            'h-11 w-full rounded-[7px] border bg-app-surface-muted pl-10 pr-4 text-sm font-medium text-app-foreground outline-none transition placeholder:text-app-muted focus:ring-2',
                            searchError
                              ? 'border-red-300 focus:border-red-500 focus:ring-red-100 dark:focus:ring-red-500/20'
                              : 'border-app-border focus:border-amber-500 focus:ring-amber-100 dark:focus:ring-amber-500/20',
                          )}
                          placeholder="Пошук за назвою або регіоном..."
                          value={query}
                          onChange={(event) => setQuery(event.target.value)}
                        />
                      </label>
                      {searchError ? (
                        <p className="mt-2 text-xs font-semibold text-red-600 dark:text-red-300">
                          {searchError}
                        </p>
                      ) : null}
                    </div>

                    <Select value={regionFilter} onValueChange={setRegionFilter}>
                      <SelectTrigger className="h-11 rounded-[7px] bg-app-surface-muted shadow-none">
                        <MapPin className="mr-2 h-4 w-4 text-app-muted" strokeWidth={2.15} />
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={FILTER_ALL}>Регіон</SelectItem>
                        {regionOptions.map(([id, name]) => (
                          <SelectItem key={id} value={id}>
                            {name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Select value={periodFilter} onValueChange={setPeriodFilter}>
                      <SelectTrigger className="h-11 rounded-[7px] bg-app-surface-muted shadow-none">
                        <Calendar className="mr-2 h-4 w-4 text-app-muted" strokeWidth={2.15} />
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={FILTER_ALL}>Період</SelectItem>
                        {periodOptions.map((year) => (
                          <SelectItem key={year} value={year}>
                            {year}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <button
                      className="h-11 rounded-[7px] px-4 text-sm font-bold text-app-muted transition-colors hover:bg-app-surface-muted hover:text-app-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                      type="button"
                      onClick={resetFilters}
                    >
                      Скинути
                    </button>
                  </div>
                </Card>

                {filteredReports.length === 0 ? (
                  <FeedbackState
                    actionLabel="Скинути фільтри"
                    description="Для вибраних параметрів звітів не знайдено. Спробуйте інший регіон, період або коротший пошуковий запит."
                    icon={Search}
                    title="Даних не знайдено"
                    onAction={resetFilters}
                  />
                ) : (
                  <Card className="overflow-hidden rounded-[10px] shadow-none">
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[1040px] border-collapse text-left">
                        <thead>
                          <tr className="border-b border-app-border bg-app-surface-muted/50 text-xs font-extrabold uppercase tracking-normal text-app-muted">
                            <th className="px-6 py-4">Назва звіту</th>
                            <th className="px-6 py-4">Регіон</th>
                            <th className="px-6 py-4">Період</th>
                            <th className="px-6 py-4">Дата створення</th>
                            <th className="px-6 py-4">Формат</th>
                            <th className="px-6 py-4 text-right">Дії</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-app-border">
                          {filteredReports.map((report) => (
                            <tr
                              key={report.id}
                              className="bg-app-surface transition-colors hover:bg-app-surface-muted/55"
                            >
                              <td className="px-6 py-4">
                                <div className="flex min-w-0 items-center gap-3">
                                  <ReportIcon format={report.format} />
                                  <span className="min-w-0 truncate text-sm font-extrabold text-[#102145] dark:text-app-foreground">
                                    {report.title}
                                  </span>
                                </div>
                              </td>
                              <td className="px-6 py-4">
                                <RegionPill name={report.regionName} />
                              </td>
                              <td className="px-6 py-4 text-sm font-medium text-[#102145] dark:text-app-foreground">
                                {report.period}
                              </td>
                              <td className="px-6 py-4 text-sm font-medium text-app-muted">
                                {formatCreatedAt(report.createdAt)}
                              </td>
                              <td className="px-6 py-4">
                                <FormatBadge format={report.format} />
                              </td>
                              <td className="px-6 py-4">
                                <div className="flex justify-end gap-2">
                                  <button
                                    aria-label={`Завантажити ${report.title}`}
                                    className="flex h-9 w-9 items-center justify-center rounded-[7px] text-app-muted transition-colors hover:bg-app-surface-muted hover:text-app-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                                    type="button"
                                    onClick={() => handleDownload(report)}
                                  >
                                    <Download className="h-4 w-4" strokeWidth={2.25} />
                                  </button>
                                  <button
                                    aria-label={`Видалити ${report.title}`}
                                    className="flex h-9 w-9 items-center justify-center rounded-[7px] text-app-muted transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 dark:hover:bg-red-500/10"
                                    type="button"
                                    onClick={() => void confirmDelete(report)}
                                  >
                                    <Trash2 className="h-4 w-4" strokeWidth={2.25} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
