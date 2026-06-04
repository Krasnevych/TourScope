import type {
  ForecastResponse,
  ModelMetrics,
  TimeSeriesPoint,
  TourCastRegionMeta,
} from '@flowtrip/shared'
import apiClient from './client'

export type ForecastModel = ForecastResponse['modelType']

export interface DateRangeEnvelope<T> {
  data: T
  dataGapWarning: boolean
  gapNote: string | null
}

export interface ModelMetricSummary extends ModelMetrics {
  regionId: string
  modelType: ForecastModel
  trainedAt: string
  windowDesc: string
}

export async function getRegions(): Promise<TourCastRegionMeta[]> {
  const { data } = await apiClient.get<TourCastRegionMeta[]>('/regions')
  return data
}

export async function getArrivals(
  regionId: string,
  from: string,
  to: string,
): Promise<DateRangeEnvelope<TimeSeriesPoint[]>> {
  const { data } = await apiClient.get<DateRangeEnvelope<TimeSeriesPoint[]>>(
    `/regions/${regionId}/arrivals`,
    {
      params: { from, to },
    },
  )
  return data
}

export async function getNights(
  regionId: string,
  from: string,
  to: string,
): Promise<DateRangeEnvelope<TimeSeriesPoint[]>> {
  const { data } = await apiClient.get<DateRangeEnvelope<TimeSeriesPoint[]>>(
    `/regions/${regionId}/nights`,
    {
      params: { from, to },
    },
  )
  return data
}

export async function getForecast(
  regionId: string,
  horizon: number,
  model: ForecastModel,
): Promise<ForecastResponse> {
  const { data } = await apiClient.get<ForecastResponse>(`/forecasts/${regionId}`, {
    params: { horizon, model },
  })
  return data
}

export async function getForecastMetrics(regionId: string): Promise<ModelMetricSummary[]> {
  const { data } = await apiClient.get<ModelMetricSummary[]>(`/forecasts/${regionId}/metrics`)
  return data
}
