import { Injectable, NotFoundException } from '@nestjs/common'
import { addMonths, overlapsMartialLawGap } from '../common/date-range'
import { GAP_NOTE } from '../common/tourcast.constants'
import { RegionsService } from '../regions/regions.service'
import { DecompositionService } from '../timeseries/decomposition.service'
import {
  DetectedBreakPoint,
  DeterministicForecastService,
  ForecastDecomposition,
} from '../timeseries/deterministic-forecast.service'
import { FeatureService } from '../timeseries/feature.service'
import { HoltWintersService } from '../timeseries/holt-winters.service'
import { InterpolationService } from '../timeseries/interpolation.service'
import { MetricsService } from '../timeseries/metrics.service'
import { MLRService } from '../timeseries/mlr.service'
import {
  DecompositionResult,
  ForecastPoint,
  ModelMetrics,
  TimeSeriesPoint,
} from '../timeseries/timeseries.types'
import { MlForecastClient } from './ml-forecast.client'

export type ModelType = 'HOLT_WINTERS' | 'MLR' | 'PROPHET_XGBOOST'

export interface ForecastResponse {
  regionId: string
  modelType: ModelType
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
  breakPoints?: DetectedBreakPoint[]
  engineVersion?: string
  useLogTransform?: boolean
  cvMASE?: number
  cvsMAPE?: number
  intervalCoverage?: number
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

export interface FactorContribution {
  feature: string
  contribution: number
  pctOfTotal: number
}

export interface FactorResponse {
  regionId: string
  factors: FactorContribution[]
}

export interface ModelMetricSummary extends ModelMetrics {
  regionId: string
  modelType: ModelType
  trainedAt: string
  windowDesc: string
}

interface FeatureMatrix {
  X: number[][]
  y: number[]
  featureNames: string[]
}

@Injectable()
export class ForecastService {
  private readonly cache = new Map<string, { expiresAt: number; response: ForecastResponse }>()
  private readonly multiplicativeSeasonal = [
    0.74, 0.78, 0.88, 0.96, 1.1, 1.27, 1.45, 1.42, 1.16, 1.02, 0.9, 0.82,
  ]

  constructor(
    private readonly regionsService: RegionsService,
    private readonly interpolationService: InterpolationService,
    private readonly decompositionService: DecompositionService,
    private readonly deterministicForecastService: DeterministicForecastService,
    private readonly holtWintersService: HoltWintersService,
    private readonly featureService: FeatureService,
    private readonly mlrService: MLRService,
    private readonly metricsService: MetricsService,
    private readonly mlForecastClient: MlForecastClient,
  ) {}

  async getForecast(
    regionId: string,
    horizon = 6,
    model: ModelType = 'HOLT_WINTERS',
  ): Promise<ForecastResponse> {
    if (!['HOLT_WINTERS', 'MLR', 'PROPHET_XGBOOST'].includes(model)) {
      throw new NotFoundException(`Model ${model} not found`)
    }
    this.regionsService.findOne(regionId)
    const safeHorizon = Math.max(1, Math.min(60, horizon))
    const cacheKey = `${regionId}:${model}:${safeHorizon}`
    const cached = this.cache.get(cacheKey)
    if (cached && cached.expiresAt > Date.now()) return cached.response

    if (model === 'PROPHET_XGBOOST') {
      const response = await this.mlForecastClient.forecast(regionId, safeHorizon)
      this.cache.set(cacheKey, { response, expiresAt: Date.now() + 24 * 60 * 60 * 1000 })
      return response
    }

    const trainingSeries = this.regionsService.getRawTrainingSeries(regionId)
    const filled = this.filledSeries(trainingSeries)
    if (model === 'HOLT_WINTERS') {
      const deterministic = this.deterministicForecastService.forecast(filled, safeHorizon)
      const response = {
        ...this.withMetadata(regionId, model, this.dateForecastPoints(deterministic.points)),
        decomposition: deterministic.decomposition,
        modelForecasts: deterministic.modelForecasts,
        breakPoints: deterministic.breakPoints,
        engineVersion: deterministic.engineVersion,
        useLogTransform: deterministic.useLogTransform,
        cvMASE: deterministic.cvMASE,
        cvsMAPE: deterministic.cvsMAPE,
        intervalCoverage: deterministic.intervalCoverage,
      }
      this.cache.set(cacheKey, { response, expiresAt: Date.now() + 24 * 60 * 60 * 1000 })
      return response
    }

    const points = this.mlrForecast(regionId, trainingSeries, filled, safeHorizon)
    const response = this.withMetadata(regionId, model, this.dateForecastPoints(points))
    this.cache.set(cacheKey, { response, expiresAt: Date.now() + 24 * 60 * 60 * 1000 })
    return response
  }

  getDecomposition(regionId: string): DecompositionResult {
    this.regionsService.findOne(regionId)
    return this.decompositionService.decompose(
      this.filledSeries(this.regionsService.getRawTrainingSeries(regionId)),
      12,
    )
  }

  getFactors(regionId: string, _month?: string): FactorResponse {
    const { X, y, featureNames } = this.trainingMatrix(regionId)
    const { beta } = this.mlrService.fit(X, y)
    const x = X[X.length - 1] ?? []
    return {
      regionId,
      factors: this.mlrService.factorContributions(beta, x, ['bias', ...featureNames]),
    }
  }

  getModelMetrics(regionId?: string): ModelMetricSummary[] {
    const regions = regionId
      ? [this.regionsService.findOne(regionId)]
      : this.regionsService.findAll()
    return regions.flatMap((region) => this.modelMetricsForRegion(region.id))
  }

  async compare(ids: string, horizon = 3): Promise<Record<string, ForecastResponse>> {
    const forecasts = await Promise.all(
      ids
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean)
        .map(async (id) => [id, await this.getForecast(id, horizon, 'HOLT_WINTERS')] as const),
    )

    return Object.fromEntries(forecasts)
  }

  getMlHealth(): Promise<{ status: string }> {
    return this.mlForecastClient.health()
  }

  async trainMlModel(): Promise<Record<string, unknown>> {
    const result = await this.mlForecastClient.train()
    this.cache.clear()
    return result
  }

  scenario(request: ScenarioRequest): ForecastResponse {
    const safeHorizon = Math.max(1, Math.min(60, request.horizonMonths))
    const { X, y } = this.trainingMatrix(request.regionId)
    const { beta } = this.mlrService.fit(X, y)
    const base = X[X.length - 1] ?? Array(beta.length - 1).fill(0)
    const adjusted = [...base]
    if (request.overrides.uahUsd !== undefined) adjusted[6] = request.overrides.uahUsd
    if (request.overrides.trendsIndex !== undefined) adjusted[8] = request.overrides.trendsIndex
    if (request.overrides.avgTempC !== undefined) adjusted[9] = request.overrides.avgTempC
    if (request.overrides.isHolidayMonth !== undefined)
      adjusted[13] = request.overrides.isHolidayMonth

    const points = Array.from({ length: safeHorizon }, (_, index) =>
      this.mlrService.predictWithIntervals(X, y, beta, adjusted, index + 1),
    )
    return this.withMetadata(request.regionId, 'MLR', this.dateForecastPoints(points))
  }

  private holtWintersForecast(series: number[], horizon: number): ForecastPoint[] {
    const params = this.holtWintersService.optimizeParams(series)
    return this.holtWintersService.forecast(series, params, horizon)
  }

  private mlrForecast(
    regionId: string,
    trainingSeries: TimeSeriesPoint[],
    filled: number[],
    horizon: number,
  ): ForecastPoint[] {
    const inputs = this.regionsService.buildFeatureInputs(regionId)
    const guests = trainingSeries.map((point, index) => ({
      ...point,
      value: filled[index],
      isMartialLawGap: false,
    }))
    const { X, y } = this.featureService.buildFeatureMatrix(
      guests,
      inputs.weather,
      inputs.macro,
      inputs.trends,
      inputs.holidays,
    )
    const { beta } = this.mlrService.fit(X, y)
    const base = X[X.length - 1] ?? Array(beta.length - 1).fill(0)
    return Array.from({ length: horizon }, (_, index) =>
      this.mlrService.predictWithIntervals(X, y, beta, base, index + 1),
    )
  }

  private trainingMatrix(regionId: string): FeatureMatrix {
    const trainingSeries = this.regionsService.getRawTrainingSeries(regionId)
    const filled = this.filledSeries(trainingSeries)
    const inputs = this.regionsService.buildFeatureInputs(regionId)
    const guests = trainingSeries.map((point, index) => ({
      ...point,
      value: filled[index],
      isMartialLawGap: false,
    }))
    return this.featureService.buildFeatureMatrix(
      guests,
      inputs.weather,
      inputs.macro,
      inputs.trends,
      inputs.holidays,
    )
  }

  private filledSeries(trainingSeries: TimeSeriesPoint[]): number[] {
    return this.interpolationService.interpolateGap(trainingSeries, this.multiplicativeSeasonal)
  }

  private dateForecastPoints(points: ForecastPoint[]): ForecastPoint[] {
    const start = this.regionsService.nextMonthAfterTraining()
    return points.map((point, index) => {
      const date = addMonths(start, index)
      return { ...point, year: date.year, month: date.month, point: Math.max(0, point.point) }
    })
  }

  private withMetadata(
    regionId: string,
    modelType: ModelType,
    points: ForecastPoint[],
  ): ForecastResponse {
    const dataGapWarning = overlapsMartialLawGap(
      { year: 2015, month: 1 },
      { year: 2024, month: 12 },
    )
    return {
      regionId,
      modelType,
      generatedAt: new Date().toISOString(),
      dataGapWarning,
      gapNote: dataGapWarning ? GAP_NOTE : null,
      points,
    }
  }

  private modelMetricsForRegion(regionId: string): ModelMetricSummary[] {
    const trainedAt = new Date().toISOString()
    return [
      {
        regionId,
        modelType: 'HOLT_WINTERS',
        trainedAt,
        windowDesc: '2015-01..2024-12, deterministic ensemble v2 holdout',
        ...this.holtWintersMetrics(regionId),
      },
      {
        regionId,
        modelType: 'MLR',
        trainedAt,
        windowDesc: '2016-01..2024-12, in-sample normalized feature fit',
        ...this.mlrMetrics(regionId),
      },
    ]
  }

  private holtWintersMetrics(regionId: string): ModelMetrics {
    const series = this.filledSeries(this.regionsService.getRawTrainingSeries(regionId))
    return this.metricsService.evaluate(series, (train) => {
      return this.deterministicForecastService
        .forecast(train, 12)
        .points.map((point) => point.point)
    })
  }

  private mlrMetrics(regionId: string): ModelMetrics {
    const { X, y } = this.trainingMatrix(regionId)
    const { beta } = this.mlrService.fit(X, y)
    const predicted = this.mlrService.predict(X, beta)
    return {
      mae: this.metricsService.mae(y, predicted),
      rmse: this.metricsService.rmse(y, predicted),
      mape: this.metricsService.mape(y, predicted),
      r2: this.metricsService.r2(y, predicted),
    }
  }
}
