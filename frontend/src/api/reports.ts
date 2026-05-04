import apiClient from './client'
import type { NewSavedReport, SavedReport } from '../store/useReportsStore'

export async function getSavedReports(): Promise<SavedReport[]> {
  const { data } = await apiClient.get<SavedReport[]>('/reports')
  return data
}

export async function createSavedReport(report: NewSavedReport): Promise<SavedReport> {
  const { data } = await apiClient.post<SavedReport>('/reports', {
    format: report.format,
    insights: report.insights,
    metrics: report.metrics,
    period: report.period,
    regionId: report.regionId,
    regionName: report.regionName,
    rows: report.rows,
    sections: report.sections,
    title: report.title,
  })
  return data
}

export async function deleteSavedReport(id: string): Promise<{ success: true }> {
  const { data } = await apiClient.delete<{ success: true }>(`/reports/${id}`)
  return data
}
