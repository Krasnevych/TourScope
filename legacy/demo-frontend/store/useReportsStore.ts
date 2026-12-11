import { create } from 'zustand'
import { createSavedReport, deleteSavedReport, getSavedReports } from '../api/reports'

export type SavedReportFormat = 'pdf' | 'xlsx'

export interface SavedReportDataRow {
  confidence: string
  forecast: string
  historical: string
  month: string
}

export interface SavedReportMetric {
  detail: string
  status?: string
  title: string
  value: string
}

export interface SavedReportInsight {
  description: string
  label: string
  title: string
}

export interface SavedReport {
  createdAt: string
  format: SavedReportFormat
  id: string
  insights: SavedReportInsight[]
  metrics: SavedReportMetric[]
  period: string
  regionId: string
  regionName: string
  rows: SavedReportDataRow[]
  sections: string[]
  title: string
}

export type NewSavedReport = Omit<SavedReport, 'createdAt' | 'id'> & {
  createdAt?: string
  id?: string
}

interface ReportsState {
  error: string | null
  isLoading: boolean
  reports: SavedReport[]
  addReport: (report: NewSavedReport) => Promise<SavedReport>
  deleteReport: (id: string) => Promise<void>
  loadReports: () => Promise<void>
}

const REPORTS_STORAGE_KEY = 'flowtrip-saved-reports'
const CURRENT_YEAR = new Date().getFullYear()

function createReportId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }

  return `report-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
}

function sampleRows(): SavedReportDataRow[] {
  return [
    {
      confidence: '18.1-21.8 тис.',
      forecast: '19.9 тис.',
      historical: '18.6 тис.',
      month: 'Січ 25',
    },
    {
      confidence: '19.4-23.6 тис.',
      forecast: '21.5 тис.',
      historical: '20.1 тис.',
      month: 'Лют 25',
    },
    {
      confidence: '21.6-26.4 тис.',
      forecast: '24.0 тис.',
      historical: '22.8 тис.',
      month: 'Бер 25',
    },
  ]
}

function sampleMetrics(regionName: string): SavedReportMetric[] {
  return [
    {
      detail: `Середній прогноз для ${regionName}`,
      status: '+8,4% до історичного періоду',
      title: 'Середній очікуваний попит',
      value: '21 800',
    },
    {
      detail: 'Період найвищого навантаження',
      title: 'Очікуваний пік сезону',
      value: `Лип ${CURRENT_YEAR}`,
    },
  ]
}

function sampleInsights(regionName: string): SavedReportInsight[] {
  return [
    {
      description: `Попит у регіоні ${regionName} зростає в сезонні місяці, тому варто планувати місткість заздалегідь.`,
      label: '#Сезонність',
      title: 'Очікується сезонний пік',
    },
  ]
}

function buildSeedReports(): SavedReport[] {
  const seeds: Array<{
    days: number
    format: SavedReportFormat
    period: string
    regionId: string
    regionName: string
    title: string
  }> = [
    {
      days: 3,
      format: 'pdf',
      period: `${CURRENT_YEAR} рік`,
      regionId: 'lviv',
      regionName: 'Львівська обл.',
      title: 'Прогноз попиту - Львівська область',
    },
    {
      days: 7,
      format: 'xlsx',
      period: `Квартал 1, ${CURRENT_YEAR}`,
      regionId: 'zakarpattia',
      regionName: 'Закарпатська обл.',
      title: 'Аналіз сезонності - Закарпаття',
    },
    {
      days: 14,
      format: 'pdf',
      period: '2024 рік',
      regionId: 'odesa',
      regionName: 'Одеська обл.',
      title: 'Річний звіт - Одеська область',
    },
    {
      days: 21,
      format: 'pdf',
      period: `Червень-Серпень ${CURRENT_YEAR}`,
      regionId: 'ivano-frankivsk',
      regionName: 'Івано-Франківська обл.',
      title: 'Прогноз літнього сезону - Івано-Франківськ',
    },
    {
      days: 31,
      format: 'xlsx',
      period: '2024 рік',
      regionId: 'western-ukraine',
      regionName: 'Кілька регіонів',
      title: 'Порівняльний аналіз - Західна Україна',
    },
    {
      days: 42,
      format: 'pdf',
      period: 'Квартал 4, 2024',
      regionId: 'kyiv-oblast',
      regionName: 'Київська обл.',
      title: 'Квартальний огляд - Київська область',
    },
    {
      days: 62,
      format: 'xlsx',
      period: `Грудень ${CURRENT_YEAR - 1} - Лютий ${CURRENT_YEAR}`,
      regionId: 'zakarpattia',
      regionName: 'Закарпатська обл.',
      title: 'Зимовий сезон - Карпати',
    },
    {
      days: 72,
      format: 'pdf',
      period: `Березень-Травень ${CURRENT_YEAR}`,
      regionId: 'lviv',
      regionName: 'Львівська обл.',
      title: 'Прогноз весняного попиту - Львів',
    },
    {
      days: 91,
      format: 'xlsx',
      period: '2024 рік',
      regionId: 'chernivtsi',
      regionName: 'Чернівецька обл.',
      title: 'Річний підсумок - Чернівецька область',
    },
    {
      days: 104,
      format: 'pdf',
      period: 'Вересень-Листопад 2024',
      regionId: 'vinnytsia',
      regionName: 'Вінницька обл.',
      title: 'Осінній період - Вінницька область',
    },
  ]

  return seeds.map((report, index) => ({
    ...report,
    createdAt: daysAgo(report.days),
    id: `seed-${index + 1}`,
    insights: sampleInsights(report.regionName),
    metrics: sampleMetrics(report.regionName),
    rows: sampleRows(),
    sections: [
      'Графік динаміки попиту',
      'Прогнозна крива з довірчим інтервалом',
      'Ключові показники',
      'Аналітичні коментарі',
    ],
  }))
}

function sortReports(reports: SavedReport[]): SavedReport[] {
  return [...reports].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  )
}

function readStoredReports(): SavedReport[] | null {
  if (typeof window === 'undefined') return null

  const raw = window.localStorage.getItem(REPORTS_STORAGE_KEY)
  if (!raw) return null

  try {
    const parsed = JSON.parse(raw)

    return Array.isArray(parsed) ? sortReports(parsed as SavedReport[]) : null
  } catch {
    return null
  }
}

function persistReports(reports: SavedReport[]): void {
  if (typeof window === 'undefined') return

  window.localStorage.setItem(REPORTS_STORAGE_KEY, JSON.stringify(reports))
}

function readErrorMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const response = (error as { response?: { data?: { message?: unknown } } }).response
    const message = response?.data?.message

    if (Array.isArray(message)) {
      return message.join(' ')
    }

    if (typeof message === 'string') {
      return message
    }
  }

  return 'Не вдалося синхронізувати звіти. Локальні дані залишаються доступними.'
}

export const useReportsStore = create<ReportsState>((set, get) => ({
  error: null,
  isLoading: false,
  reports: readStoredReports() ?? buildSeedReports(),
  loadReports: async () => {
    set({ error: null, isLoading: true })

    try {
      const reports = sortReports(await getSavedReports())
      persistReports(reports)
      set({ reports, error: null, isLoading: false })
    } catch (error) {
      const fallbackReports = readStoredReports() ?? get().reports
      set({ reports: fallbackReports, error: readErrorMessage(error), isLoading: false })
    }
  },
  addReport: async (report) => {
    const savedReport: SavedReport = {
      ...report,
      createdAt: report.createdAt ?? new Date().toISOString(),
      id: report.id ?? createReportId(),
    }
    const reports = sortReports([
      savedReport,
      ...get().reports.filter((item) => item.id !== savedReport.id),
    ])

    persistReports(reports)
    set({ reports })

    try {
      const remoteReport = await createSavedReport(savedReport)
      const syncedReports = sortReports([
        remoteReport,
        ...get().reports.filter((item) => item.id !== savedReport.id),
      ])

      persistReports(syncedReports)
      set({ reports: syncedReports, error: null })

      return remoteReport
    } catch (error) {
      set({ error: readErrorMessage(error) })

      return savedReport
    }
  },
  deleteReport: async (id) => {
    const reports = get().reports.filter((report) => report.id !== id)

    persistReports(reports)
    set({ reports })

    try {
      await deleteSavedReport(id)
      set({ error: null })
    } catch (error) {
      set({ error: readErrorMessage(error) })
    }
  },
}))
