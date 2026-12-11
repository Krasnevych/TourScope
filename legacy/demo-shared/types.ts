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

export interface ForecastBreakPoint {
  index: number
  type: 'AO' | 'LS' | 'TC'
  magnitude: number
  delta?: number
}

export interface ForecastDecomposition {
  trend: number[]
  seasonal: number[]
  remainder: number[]
  seasonalIndices: Record<number, number>
  trendSlope: number
  trendSlopeOriginalUnits: number
  breakPoints: Array<{
    month: string
    type: 'AO' | 'LS' | 'TC'
    estimatedImpact: number
    percentImpact: number
    label: string
  }>
  exogenousFx: Record<
    string,
    {
      coefficient: number
      lastObservedEffect: number
      interpretation: string
    }
  >
  forecastAttribution: Array<{
    h: number
    trendComponent: number
    seasonalComponent: number
    exogenousTotal: number
    breakAdjustmentTotal: number
    ensembleMean: number
    modelA: number
    modelB: number
    modelC: number
    combinationMethod: 'equal_weights' | 'median_guard'
  }>
  olsRSquared: number
  olsResidualSigma: number
  hwAlpha: number
  hwBeta: number
  hwGamma: number
  hwPhi: number
  stlSeasonalWindow: number
  stlTrendWindow: number
  useLogTransform: boolean
  fourierK: number
}

export interface ForecastResponse {
  regionId: string
  modelType: 'HOLT_WINTERS' | 'MLR' | 'PROPHET_XGBOOST'
  generatedAt: string
  dataGapWarning: boolean
  gapNote: string | null
  points: ForecastPoint[]
  decomposition?: ForecastDecomposition
  modelForecasts?: {
    olsFourier: number[]
    dampedHW: number[]
    robustSTL: number[]
  }
  breakPoints?: ForecastBreakPoint[]
  engineVersion?: string
  useLogTransform?: boolean
  cvMASE?: number
  cvsMAPE?: number
  intervalCoverage?: number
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
