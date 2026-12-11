export type Metric =
  | 'overnight_stays'
  | 'arrivals'
  | 'establishments'
  | 'bed_places'
  | 'rooms'
  | 'tourism_tax'
export type Granularity = 'annual' | 'quarterly' | 'monthly'
export type QualityStatus = 'OBSERVED' | 'ESTIMATED' | 'MISSING' | 'SUPPRESSED' | 'NOT_APPLICABLE'
export type AnalysisMode = 'historical' | 'forecast' | 'nowcast' | 'scenarios'
export interface AnalyticsRegion {
  id: string
  name: string
  code: string
}
export interface DataSource {
  id: string
  name: string
  url: string
  datasetId: string
  retrievedAt: string
  publicationDate: string | null
  license: string
  methodology: string
  limitations: string[]
  rawFiles: Array<{ path: string; sha256: string; url: string }>
}
export interface Observation {
  id: string
  regionId: string
  metric: Metric
  unit: string
  periodStart: string
  periodEnd: string
  granularity: Granularity
  value: number | null
  status: QualityStatus
  sourceId: string
  sourceUrl: string
  publicationDate: string | null
  ingestedAt: string
  coverage: string
  methodologicalVersion: string
  notes: string
  rawFile: string
  rawRow: number
}
export interface EvaluationMetrics {
  mae: number
  rmse: number
  mase: number | null
  wape: number | null
  smape: number | null
  bias: number
  intervalCoverage: number | null
  intervalWidth: number | null
}
export interface ModelEvaluation {
  modelId: string
  horizon: number
  folds: number
  metrics: EvaluationMetrics
  baselineMAE: number
  beatsBaseline: boolean
  periods: string[]
  disruptionMetrics: Record<string, EvaluationMetrics>
  errors: string[]
}
export interface Prediction {
  periodStart: string
  periodEnd: string
  value: number
  status: 'FORECAST' | 'ESTIMATED' | 'SCENARIO'
  lowerBound: number | null
  upperBound: number | null
  intervalLevel: number | null
  scenarioId: string | null
}
export interface ForecastResult {
  status: 'OK' | 'INSUFFICIENT_DATA' | 'UNSUPPORTED'
  reasons: string[]
  modelId: string | null
  modelVersion: string
  generatedAt: string
  origin: string | null
  horizon: number
  trainingPeriod: [string, string] | null
  points: Prediction[]
  evaluations: ModelEvaluation[]
  limitations: string[]
  intervalMethod: string | null
  selectedModelReason: string | null
  scenarioAssumptions: Record<string, unknown> | null
}
export interface ActivityPoint {
  periodStart: string
  value: number | null
  reason: string | null
}
export interface AnalysisResponse {
  runId: string
  datasetVersion: string
  region: AnalyticsRegion
  metric: Metric
  unit: string
  granularity: Granularity
  mode: AnalysisMode
  observations: Observation[]
  sources: DataSource[]
  latestObservedPeriod: string | null
  latestPublicationDate: string | null
  forecast: ForecastResult
  summary: {
    latestValuePeriod: string | null
    latestValue: number | null
    yoyChangePct: number | null
    forecastTotal: number | null
    forecastAverage: number | null
  }
  activityIndex: { baseline: string; points: ActivityPoint[]; limitation: string | null }
  events: Array<{ date: string; label: string; sourceUrl: string }>
  limitations: string[]
}
export interface DatasetBundle {
  version: string
  regions: AnalyticsRegion[]
  sources: DataSource[]
  observations: Observation[]
}
