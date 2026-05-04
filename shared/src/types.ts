export interface TourCastRegionMeta {
  id: string
  nameUk: string
  nameEn: string
  capitalCity: string
  latitude: number
  longitude: number
}

export interface TimeSeriesPoint {
  year: number
  month: number
  value: number | null
  isMartialLawGap: boolean
}

export interface ForecastPoint {
  year: number
  month: number
  point: number
  ci80Lo: number
  ci80Hi: number
  ci95Lo: number
  ci95Hi: number
}

export interface ForecastResponse {
  regionId: string
  modelType: 'HOLT_WINTERS' | 'MLR' | 'PROPHET_XGBOOST'
  generatedAt: string
  dataGapWarning: boolean
  gapNote: string | null
  points: ForecastPoint[]
}

export interface DecompositionResult {
  trend: (number | null)[]
  seasonal: number[]
  residual: (number | null)[]
}

export interface ModelMetrics {
  mae: number
  rmse: number
  mape: number
  r2: number
}

export interface FeatureRow {
  guestsTotal: number
  lag1: number
  lag3: number
  lag6: number
  lag12: number
  rolling3Avg: number
  rolling6Avg: number
  uahUsd: number
  trendsIndex: number
  avgTempC: number
  precipMm: number
  monthSin: number
  monthCos: number
  isHolidayMonth: number
}

export interface ScenarioRequest {
  regionId: string
  horizonMonths: number
  overrides: {
    uahUsd?: number
    trendsIndex?: number
    avgTempC?: number
    isHolidayMonth?: number
  }
}

export interface DataHealthItem {
  source: string
  lastRun: string | null
  status: 'fresh' | 'stale' | 'failed' | 'never'
  rowsIngested: number
  nextRun: string
}
