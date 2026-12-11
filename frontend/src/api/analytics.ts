import type {
  AnalysisMode,
  AnalysisResponse,
  AnalyticsRegion,
  DataSource,
  Granularity,
  Metric,
} from '@flowtrip/shared'
import apiClient from './client'
export interface AnalysisOptions {
  regionId: string
  metric: Metric
  granularity: Granularity
  mode: AnalysisMode
  horizon: number
  from?: string
  to?: string
  scenario?: string
}
export interface Registry {
  regions: AnalyticsRegion[]
  sources: DataSource[]
  datasetVersion: string
  metrics: Metric[]
  granularities: Granularity[]
}
export async function getRegistry(): Promise<Registry> {
  return (await apiClient.get<Registry>('/analytics/registry')).data
}
export async function analyze(options: AnalysisOptions): Promise<AnalysisResponse> {
  return (
    await apiClient.get<AnalysisResponse>('/analytics/analysis', {
      params: options,
      timeout: 90000,
    })
  ).data
}
export async function downloadRun(runId: string, format: 'csv' | 'pdf'): Promise<void> {
  const response = await apiClient.get(`/analytics/runs/${runId}/${format}`, {
    responseType: 'blob',
  })
  const url = URL.createObjectURL(response.data)
  const a = document.createElement('a')
  a.href = url
  a.download = `tourscope-${runId}.${format}`
  a.click()
  URL.revokeObjectURL(url)
}
export interface SavedAnalysis {
  id: string
  run_id: string
  title: string
  created_at: string
}
export async function savedReports(): Promise<SavedAnalysis[]> {
  return (await apiClient.get<SavedAnalysis[]>('/analytics/reports')).data
}
export async function saveReport(runId: string, title: string) {
  return apiClient.post('/analytics/reports', { runId, title })
}
export async function deleteReport(id: string) {
  return apiClient.delete(`/analytics/reports/${id}`)
}
export const metricLabels: Record<Metric, string> = {
  overnight_stays: 'Ночівлі',
  arrivals: 'Випадки прибуття',
  establishments: 'Заклади розміщення',
  bed_places: 'Ліжко-місця',
  rooms: 'Номери',
  tourism_tax: 'Туристичний збір (грн)',
}
export function formatNumber(value: number | null | undefined): string {
  return value === null || value === undefined
    ? '—'
    : new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 2 }).format(value)
}
