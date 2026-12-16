export type Metric =
  | 'overnight_stays'
  | 'arrivals'
  | 'establishments'
  | 'bed_places'
  | 'rooms'
  | 'tourism_tax'
  | 'taxable_accommodation_nights'
  | 'tourism_index'
export type Granularity = 'annual' | 'quarterly' | 'monthly'
export type QualityStatus = 'OBSERVED' | 'ESTIMATED' | 'MISSING' | 'SUPPRESSED' | 'NOT_APPLICABLE'
export type AnalysisMode = 'historical' | 'forecast' | 'nowcast' | 'scenarios' | 'projection'
export interface AnalyticsRegion {
  id: string
  name: string
  code: string
}
export interface DataSource {
  upstreamLineage?: string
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
  upstreamLineage?: string
  isCumulative?: boolean
  qualityFlags?: string[]
}
export interface EvaluationMetrics {
  mae: number | null
  rmse: number | null
  mase: number | null
  wape: number | null
  smape: number | null
  bias: number | null
  intervalCoverage: number | null
  intervalWidth: number | null
}
export interface ModelEvaluation {
  modelId: string
  horizon: number
  folds: number
  metrics: EvaluationMetrics
  baselineMAE: number | null
  beatsBaseline: boolean
  periods: string[]
  disruptionMetrics: Record<string, EvaluationMetrics>
  errors: string[]
}
export interface Prediction {
  intervalOffsets?: [number, number]
  periodStart: string
  periodEnd: string
  value: number
  status: 'FORECAST' | 'ESTIMATED' | 'SCENARIO'
  lowerBound: number | null
  upperBound: number | null
  intervalLevel: number | null
  intervals?: Array<{ level: number; lowerBound: number; upperBound: number }>
  scenarioId: string | null
}
export interface Trajectory {
  id: 'pessimistic' | 'baseline' | 'optimistic'
  changePct: number
  points: Prediction[]
}
export interface Backtest {
  checks: number
  errorPct: number
  baselineErrorPct: number
  points: Array<{ period: string; actual: number; predicted: number }>
}
export interface ForecastResult {
  kind?: 'EXPLORATORY'
  trajectories?: Trajectory[]
  backtest?: Backtest | null
  regionalForecast?: Record<string, number>
  projectionMetadata?: {
    firstFuturePeriod: string
    leadFromLastObservation: number
    comparablePeriods: number
    selectionPeriods: string[]
    selectionHorizon?: number
    inputMetric: Metric
  }
  crossMetricExperiment?: {
    status: string
    usedMetrics: Metric[]
    usedFactors: string[]
    points: Prediction[]
    trainingPeriods: string[]
    validationFolds: number
    factorVersion: string | null
    limitations: string[]
    modelId?: string
    trainingRows?: number
  }
  relatedMetrics?: Array<{
    metric: Metric
    observations: number
    firstPeriod: string
    lastPeriod: string
    usedByModel: boolean
  }>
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
  overview?: Overview
  intelligence?: {
    historicalTotal: number | null
    historicalPeriod: [string, string] | null
    observedCount: number
    missingCount: number
    historicalTotalIsPartial: boolean
    forecastChangePct: number | null
    forecastPeak: { periodStart: string; value: number } | null
    forecastLowest: { periodStart: string; value: number } | null
    seasonality: Array<{ month: number; value: number; samples: number }>
    seasonalityLimitation: string | null
    insights: string[]
  }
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
    forecastLevel?: number | null
    forecastLevelPeriod?: string | null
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

export interface RegionalFactor {
  id: string
  regionId: string
  indicator: string
  granularity: Granularity
  periodStart: string
  periodEnd: string
  value: number | null
  status: QualityStatus
  unit: string
  sourceId: string
  sourceUrl: string
  availableAt: string
  publicationDate: string | null
  rawFile: string
  notes: string
  metadata: Record<string, unknown>
}
export interface FactorBundle {
  version: string
  definitions: Record<string, { name: string; unit: string; kind: string; aggregation: string }>
  sources: DataSource[]
  records: RegionalFactor[]
  limitations: string[]
}
export interface OverviewSeries {
  id: string
  name: string
  unit: string
  scope: 'region' | 'country'
  points: Array<{ periodStart: string; value: number; changePct: number | null; forecast: boolean }>
  latest: { periodStart: string; value: number; change: number | null; changeUnit: '%' | 'unit' }
}
/** Demand first, then context factors; `changePct` counts from the first shown period of the line. */
export type Overview = OverviewSeries[]
export interface MultifactorResult {
  version: string
  asOf: string
  generatedAt: string
  regionId: string
  factorVersion: string
  targetMetric: string
  limitations: string[]
  modes: Array<{
    mode: 'nowcast' | 'forecast'
    status: 'OK' | 'INSUFFICIENT_DATA'
    modelId: string | null
    point: (Omit<Prediction, 'scenarioId'> & { intervalOffsets?: [number, number] }) | null
    reasons: string[]
    evaluations: Array<{
      modelId: string
      folds: number
      wape?: number | null
      mase?: number | null
      intervalCoverage?: number | null
      mae: number | null
      rmse: number | null
      bias: number | null
      periods: string[]
    }>
    backtest: Array<{ periodStart: string; actual: number; predictions: Record<string, number> }>
    usedFactors: string[]
    selectionCandidates: string[]
    intervalMethod: string
    featureRecipe: Record<string, number>
  }>
}
