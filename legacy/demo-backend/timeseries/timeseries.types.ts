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

export interface WeatherRecordLike {
  year: number
  month: number
  avgTempC?: number | null
  precipMm?: number | null
}

export interface MacroRecordLike {
  year: number
  month: number
  uahUsd?: number | null
  cpiIndex?: number | null
}

export interface TrendsRecordLike {
  year: number
  month: number
  value: number
}

export interface HolidayRecordLike {
  year: number
  month: number
  isPublic?: boolean
}
