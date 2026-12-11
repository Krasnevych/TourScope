import { Injectable } from '@nestjs/common'

import { ForecastPoint } from './timeseries.types'

export type BreakType = 'AO' | 'LS' | 'TC'
export type CombinationMethod = 'equal_weights' | 'median_guard'

export interface DetectedBreakPoint {
  index: number
  type: BreakType
  magnitude: number
  delta?: number
}

export interface ForecastAttribution {
  h: number
  trendComponent: number
  seasonalComponent: number
  exogenousTotal: number
  breakAdjustmentTotal: number
  ensembleMean: number
  modelA: number
  modelB: number
  modelC: number
  combinationMethod: CombinationMethod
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
    type: BreakType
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
  forecastAttribution: ForecastAttribution[]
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

export interface DeterministicForecastResult {
  points: ForecastPoint[]
  modelForecasts: {
    olsFourier: number[]
    dampedHW: number[]
    robustSTL: number[]
  }
  breakPoints: DetectedBreakPoint[]
  engineVersion: string
  useLogTransform: boolean
  cvMASE: number
  cvsMAPE: number
  intervalCoverage: number
  decomposition: ForecastDecomposition
}

interface Intervention {
  index: number
  type: BreakType
  delta: number
}

interface OlsFit {
  beta: number[]
  residuals: number[]
  fitted: number[]
  sigma: number
  r2: number
  keptColumns: number[]
}

interface OlsModel {
  fit: OlsFit
  k: number
  interventions: Intervention[]
}

interface HWParams {
  alpha: number
  beta: number
  gamma: number
  phi: number
}

interface HWState {
  level: number
  trend: number
  seasonals: number[]
  params: HWParams
}

interface STLResult {
  trend: number[]
  seasonal: number[]
  remainder: number[]
}

interface CoreForecast {
  final: number[]
  zEnsemble: number[]
  zModelA: number[]
  zModelB: number[]
  zModelC: number[]
  zTrendForecast: number[]
  zSeasonalForecast: number[]
  breakAdjustments: number[]
  methods: CombinationMethod[]
  breakPoints: DetectedBreakPoint[]
  useLogTransform: boolean
  decomposition: ForecastDecomposition
}

@Injectable()
export class DeterministicForecastService {
  private readonly period = 12
  private readonly tcDelta = 0.7

  forecast(history: number[], horizon: number): DeterministicForecastResult {
    const safeHorizon = Math.max(1, Math.min(60, Math.floor(horizon)))
    const cleanHistory = history.map((value) => (Number.isFinite(value) ? Math.max(0, value) : NaN))
    const core = this.fitCore(cleanHistory, safeHorizon)
    const cv = this.rollingOriginResiduals(cleanHistory, safeHorizon)
    const intervals = this.empiricalIntervals(core.final, cv.residuals, cleanHistory)
    const coverage = this.coverage(cv.actuals, cv.forecasts, cv.lowers, cv.uppers)

    return {
      points: core.final.map((point, index) => ({
        year: 0,
        month: index + 1,
        point: Math.max(0, point),
        ci80Lo: Math.max(0, intervals.lower80[index] ?? point),
        ci80Hi: Math.max(0, intervals.upper80[index] ?? point),
        ci95Lo: Math.max(0, intervals.lower95[index] ?? point),
        ci95Hi: Math.max(0, intervals.upper95[index] ?? point),
      })),
      modelForecasts: {
        olsFourier: core.zModelA.map((value) => this.backTransform(value, core.useLogTransform)),
        dampedHW: core.zModelB.map((value) => this.backTransform(value, core.useLogTransform)),
        robustSTL: core.zModelC.map((value) => this.backTransform(value, core.useLogTransform)),
      },
      breakPoints: core.breakPoints,
      engineVersion: '2.0',
      useLogTransform: core.useLogTransform,
      cvMASE: this.maseFromResiduals(cv.actuals, cv.forecasts, cleanHistory),
      cvsMAPE: this.smape(cv.actuals, cv.forecasts),
      intervalCoverage: coverage,
      decomposition: core.decomposition,
    }
  }

  private fitCore(history: number[], horizon: number): CoreForecast {
    const imputed = this.imputeMissing(history)
    const useLogTransform = this.shouldUseLogTransform(imputed)
    const z = imputed.map((value) => (useLogTransform ? Math.log1p(Math.max(0, value)) : value))

    if (z.length < 24) {
      return this.seasonalNaiveCore(z, horizon, useLogTransform)
    }

    const breakIndices = this.detectBreakIndices(z)
    const outlierFlags = this.detectOutliers(z, breakIndices)
    const ols = this.fitOlsModel(z, breakIndices)
    const zModelA = this.forecastOls(ols, z.length, horizon)

    let zModelB = zModelA
    let zModelC = zModelA
    let hwState: HWState | null = null
    let stl: STLResult = this.simpleDecomposition(z)
    let zTrendForecast = zModelA
    let zSeasonalForecast = Array(horizon).fill(0) as number[]

    if (z.length >= 48) {
      const hwMask = this.hwImputedMask(z.length, breakIndices, outlierFlags)
      const zHw = this.imputeShocksForHW(z, breakIndices, outlierFlags)
      hwState = this.fitDampedHW(zHw, hwMask)
      zModelB = this.forecastDampedHW(hwState, horizon)

      stl = this.robustSTL(z)
      const stlForecast = this.forecastSTL(stl, horizon)
      zModelC = stlForecast.forecast
      zTrendForecast = stlForecast.trend
      zSeasonalForecast = stlForecast.seasonal
    }

    const combined = this.combineForecasts(zModelA, zModelB, zModelC)
    const final = combined.forecast.map((value) => this.backTransform(value, useLogTransform))
    const selectedBreaks = ols.interventions.map((intervention) => ({
      index: intervention.index,
      type: intervention.type,
      magnitude: this.estimateBreakMagnitude(ols, intervention),
      delta: intervention.type === 'TC' ? intervention.delta : undefined,
    }))
    const breakAdjustments = this.forecastBreakAdjustments(ols, z.length, horizon)
    const decomposition = this.buildDecomposition({
      z,
      stl,
      ols,
      hwState,
      zModelA,
      zModelB,
      zModelC,
      zEnsemble: combined.forecast,
      zTrendForecast,
      zSeasonalForecast,
      breakAdjustments,
      methods: combined.methods,
      breakPoints: selectedBreaks,
      useLogTransform,
    })

    return {
      final,
      zEnsemble: combined.forecast,
      zModelA,
      zModelB,
      zModelC,
      zTrendForecast,
      zSeasonalForecast,
      breakAdjustments,
      methods: combined.methods,
      breakPoints: selectedBreaks,
      useLogTransform,
      decomposition,
    }
  }

  private imputeMissing(history: number[]): number[] {
    const values = [...history]
    const finiteValues = values.filter(Number.isFinite)
    const fallback = finiteValues.length === 0 ? 0 : this.mean(finiteValues)

    for (let index = 0; index < values.length; index += 1) {
      if (Number.isFinite(values[index])) continue
      const previous = this.findFinite(values, index - 1, -1)
      const next = this.findFinite(values, index + 1, 1)
      if (previous !== -1 && next !== -1) {
        const progress = (index - previous) / (next - previous)
        const linear = values[previous] + (values[next] - values[previous]) * progress
        const seasonal = [index - this.period, index + this.period]
          .filter((seasonalIndex) => Number.isFinite(values[seasonalIndex]))
          .map((seasonalIndex) => values[seasonalIndex])
        const seasonalMedian = seasonal.length > 0 ? this.median(seasonal) : linear
        values[index] = linear + 0.5 * (seasonalMedian - linear)
      } else if (
        index + this.period < values.length &&
        Number.isFinite(values[index + this.period])
      ) {
        values[index] = values[index + this.period]
      } else if (index - this.period >= 0 && Number.isFinite(values[index - this.period])) {
        values[index] = values[index - this.period]
      } else {
        values[index] = fallback
      }
    }

    return values.map((value) => Math.max(0, Number.isFinite(value) ? value : fallback))
  }

  private shouldUseLogTransform(values: number[]): boolean {
    if (values.length < this.period * 2 || Math.min(...values) <= 0) return false
    const ranges = Array.from({ length: this.period }, (_, monthIndex) => {
      const monthValues = values.filter((_, index) => index % this.period === monthIndex)
      return Math.max(...monthValues) - Math.min(...monthValues)
    }).filter(Number.isFinite)
    const meanRange = this.mean(ranges)
    if (meanRange <= 1e-9) return false
    return this.stdev(ranges) / meanRange > 0.3
  }

  private detectOutliers(z: number[], breakIndices: number[]): boolean[] {
    const firstBreak = breakIndices[0] ?? z.length
    const baselineEnd = Math.max(this.period, firstBreak)
    const baselines = Array.from({ length: this.period }, (_, monthIndex) => {
      const values = z.filter(
        (_, index) => index < baselineEnd && index % this.period === monthIndex,
      )
      return values.length > 0 ? this.mean(values) : this.mean(z)
    })
    const residuals = z.map((value, index) => value - baselines[index % this.period])
    const sigma = this.robustSigma(residuals.slice(0, baselineEnd))
    if (sigma <= 1e-9) return z.map(() => false)
    return residuals.map((value) => Math.abs(value) > 4 * sigma)
  }

  private detectBreakIndices(z: number[]): number[] {
    if (z.length < 36) return []
    const diff = z.slice(this.period).map((value, index) => value - z[index])
    const breakPoints: number[] = []
    let offset = this.period
    let remaining = diff

    for (let pass = 0; pass < 3; pass += 1) {
      if (remaining.length < 24) break
      const result = this.pettittTest(remaining)
      if (result.pValue >= 0.05) break
      const originalIndex = offset + result.changePoint
      if (originalIndex > 0 && originalIndex < z.length - 1) breakPoints.push(originalIndex)
      remaining = remaining.slice(result.changePoint)
      offset = originalIndex
    }

    return Array.from(new Set(breakPoints)).sort((a, b) => a - b)
  }

  private pettittTest(series: number[]): { changePoint: number; pValue: number } {
    const n = series.length
    let bestIndex = 1
    let bestAbs = 0

    for (let t = 1; t < n; t += 1) {
      let u = 0
      for (let i = 0; i < t; i += 1) {
        for (let j = t; j < n; j += 1) {
          u += Math.sign(series[i] - series[j])
        }
      }
      const abs = Math.abs(u)
      if (abs > bestAbs) {
        bestAbs = abs
        bestIndex = t
      }
    }

    const pValue = Math.min(1, 2 * Math.exp((-6 * bestAbs * bestAbs) / (n ** 3 + n ** 2)))
    return { changePoint: bestIndex, pValue }
  }

  private fitOlsModel(z: number[], breakIndices: number[]): OlsModel {
    const interventions = this.selectInterventions(z, breakIndices)
    const k = this.selectFourierK(z, interventions)
    const fit = this.solveDesign(this.buildOlsRows(z.length, k, interventions), z)
    return { fit, k, interventions }
  }

  private selectInterventions(z: number[], breakIndices: number[]): Intervention[] {
    if (breakIndices.length === 0) return []
    const candidates = this.interventionCombinations(breakIndices.slice(0, 3))
    const k = Math.min(3, this.maxFourierK(z.length))
    let best = candidates[0] ?? []
    let bestAicc = Number.POSITIVE_INFINITY

    for (const interventions of candidates) {
      const rows = this.buildOlsRows(z.length, k, interventions)
      const fit = this.solveDesign(rows, z)
      const aicc = this.aicc(fit.residuals, fit.beta.length, z.length)
      if (aicc < bestAicc) {
        bestAicc = aicc
        best = interventions
      }
    }

    return best
  }

  private interventionCombinations(indices: number[]): Intervention[][] {
    const types: BreakType[] = ['AO', 'LS', 'TC']
    const combinations: Intervention[][] = [[]]
    for (const index of indices) {
      const next: Intervention[][] = []
      for (const existing of combinations) {
        for (const type of types) {
          next.push([...existing, { index, type, delta: this.tcDelta }])
        }
      }
      combinations.splice(0, combinations.length, ...next)
    }
    return combinations
  }

  private selectFourierK(z: number[], interventions: Intervention[]): number {
    let bestK = 1
    let bestAicc = Number.POSITIVE_INFINITY
    for (let k = 1; k <= this.maxFourierK(z.length); k += 1) {
      const p = 2 + 2 * k + interventions.length
      if (p > Math.floor(z.length / 4)) break
      const fit = this.solveDesign(this.buildOlsRows(z.length, k, interventions), z)
      const aicc = this.aicc(fit.residuals, fit.beta.length, z.length)
      if (aicc < bestAicc) {
        bestAicc = aicc
        bestK = k
      }
    }
    return bestK
  }

  private maxFourierK(n: number): number {
    return n < 48 ? 2 : 6
  }

  private buildOlsRows(length: number, k: number, interventions: Intervention[]): number[][] {
    return Array.from({ length }, (_, index) => this.olsRow(index, k, interventions))
  }

  private olsRow(index: number, k: number, interventions: Intervention[]): number[] {
    const t = index + 1
    const row = [1, t]
    for (let pair = 1; pair <= k; pair += 1) {
      row.push(Math.sin((2 * Math.PI * pair * t) / this.period))
      row.push(Math.cos((2 * Math.PI * pair * t) / this.period))
    }
    for (const intervention of interventions) {
      row.push(this.interventionValue(index, intervention))
    }
    return row
  }

  private interventionValue(index: number, intervention: Intervention): number {
    if (intervention.type === 'AO') return index === intervention.index ? 1 : 0
    if (intervention.type === 'LS') return index >= intervention.index ? 1 : 0
    return index >= intervention.index ? intervention.delta ** (index - intervention.index) : 0
  }

  private solveDesign(rows: number[][], y: number[]): OlsFit {
    const keptColumns = this.keptColumns(rows)
    const x = rows.map((row) => keptColumns.map((columnIndex) => row[columnIndex]))
    const xt = this.transpose(x)
    const xtx = this.multiply(xt, x)
    const xty = this.multiplyVector(xt, y)
    const beta = this.solveLinearWithRidge(xtx, xty)
    const fitted = x.map((row) => this.dot(row, beta))
    const residuals = y.map((value, index) => value - fitted[index])
    const rss = residuals.reduce((sum, value) => sum + value ** 2, 0)
    const dof = Math.max(1, y.length - beta.length)
    const sigma = Math.sqrt(rss / dof)
    const meanY = this.mean(y)
    const tss = y.reduce((sum, value) => sum + (value - meanY) ** 2, 0)
    const r2 = tss <= 1e-12 ? 1 : 1 - rss / tss

    return { beta, residuals, fitted, sigma, r2, keptColumns }
  }

  private keptColumns(rows: number[][]): number[] {
    const kept: number[] = []
    const columns = rows[0]?.length ?? 0

    for (let column = 0; column < columns; column += 1) {
      const values = rows.map((row) => row[column])
      if (Math.max(...values.map(Math.abs)) < 1e-10) continue
      let collinear = false
      for (const keptColumn of kept) {
        const correlation = Math.abs(
          this.correlation(
            values,
            rows.map((row) => row[keptColumn]),
          ),
        )
        if (correlation > 0.999) {
          collinear = true
          break
        }
      }
      if (!collinear) kept.push(column)
    }

    return kept
  }

  private forecastOls(model: OlsModel, length: number, horizon: number): number[] {
    return Array.from({ length: horizon }, (_, index) => {
      const fullRow = this.olsRow(length + index, model.k, model.interventions)
      const row = model.fit.keptColumns.map((columnIndex) => fullRow[columnIndex])
      return this.dot(row, model.fit.beta)
    })
  }

  private fitDampedHW(z: number[], imputedMask: boolean[]): HWState {
    const grid = [0.1, 0.3, 0.5, 0.7, 0.9]
    const phis = [0.8, 0.88, 0.96]
    let best: HWParams = { alpha: 0.3, beta: 0.1, gamma: 0.3, phi: 0.88 }
    let bestSse = Number.POSITIVE_INFINITY

    for (const alpha of grid) {
      for (const beta of grid) {
        for (const gamma of grid) {
          for (const phi of phis) {
            const params = { alpha, beta, gamma, phi }
            const sse = this.hwSse(z, imputedMask, params)
            if (sse < bestSse) {
              bestSse = sse
              best = params
            }
          }
        }
      }
    }

    for (let outer = 0; outer < 10; outer += 1) {
      const previous = bestSse
      ;(['alpha', 'beta', 'gamma', 'phi'] as const).forEach((key) => {
        const lower = key === 'phi' ? 0.8 : 0.05
        const upper = key === 'phi' ? 0.98 : 0.99
        const spanLower = Math.max(lower, best[key] - 0.15)
        const spanUpper = Math.min(upper, best[key] + 0.15)
        const result = this.goldenSection(spanLower, spanUpper, (value) =>
          this.hwSse(z, imputedMask, { ...best, [key]: value }),
        )
        best = { ...best, [key]: result.x }
        bestSse = result.fx
      })
      if (Math.abs(previous - bestSse) < 1e-8) break
    }

    return { ...this.runDampedHW(z, best).state, params: best }
  }

  private hwSse(z: number[], imputedMask: boolean[], params: HWParams): number {
    const result = this.runDampedHW(z, params)
    return result.errors.reduce(
      (sum, error, index) => (imputedMask[index] ? sum : sum + error ** 2),
      0,
    )
  }

  private runDampedHW(
    z: number[],
    params: HWParams,
  ): { state: Omit<HWState, 'params'>; errors: number[] } {
    const m = this.period
    const firstMean = this.mean(z.slice(0, m))
    const secondMean = this.mean(z.slice(m, 2 * m))
    let trend = (secondMean - firstMean) / m
    let level = firstMean - ((m + 1) / 2) * trend
    let seasonals = z.slice(0, m).map((value, index) => value - level - (index + 1) * trend)
    const seasonalMean = this.mean(seasonals)
    seasonals = seasonals.map((value) => value - seasonalMean)
    const errors = Array(z.length).fill(0) as number[]

    for (let index = m; index < z.length; index += 1) {
      const seasonal = seasonals[index - m] ?? 0
      const predicted = level + params.phi * trend + seasonal
      errors[index] = z[index] - predicted
      const previousLevel = level
      level =
        params.alpha * (z[index] - seasonal) + (1 - params.alpha) * (level + params.phi * trend)
      trend = params.beta * (level - previousLevel) + (1 - params.beta) * params.phi * trend
      seasonals[index] =
        params.gamma * (z[index] - previousLevel - params.phi * trend) +
        (1 - params.gamma) * seasonal
    }

    return { state: { level, trend, seasonals }, errors }
  }

  private forecastDampedHW(state: HWState, horizon: number): number[] {
    return Array.from({ length: horizon }, (_, index) => {
      const h = index + 1
      const dampedTrend = Array.from({ length: h }, (_, j) => state.params.phi ** (j + 1)).reduce(
        (sum, value) => sum + value,
        0,
      )
      const seasonalIndex = state.seasonals.length - this.period + ((h - 1) % this.period)
      return state.level + state.trend * dampedTrend + (state.seasonals[seasonalIndex] ?? 0)
    })
  }

  private imputeShocksForHW(
    z: number[],
    breakIndices: number[],
    outlierFlags: boolean[],
  ): number[] {
    return z.map((value, index) => {
      if (!this.isHwImputedIndex(index, breakIndices, outlierFlags)) return value
      const previous = index - this.period >= 0 ? z[index - this.period] : NaN
      const next = index + this.period < z.length ? z[index + this.period] : NaN
      if (Number.isFinite(previous) && Number.isFinite(next)) return 0.5 * previous + 0.5 * next
      if (Number.isFinite(previous)) return previous
      if (Number.isFinite(next)) return next
      return value
    })
  }

  private hwImputedMask(
    length: number,
    breakIndices: number[],
    outlierFlags: boolean[],
  ): boolean[] {
    return Array.from({ length }, (_, index) =>
      this.isHwImputedIndex(index, breakIndices, outlierFlags),
    )
  }

  private isHwImputedIndex(
    index: number,
    breakIndices: number[],
    outlierFlags: boolean[],
  ): boolean {
    return (
      outlierFlags[index] || breakIndices.some((breakIndex) => Math.abs(index - breakIndex) <= 2)
    )
  }

  private robustSTL(z: number[]): STLResult {
    const n = z.length
    const nS = 13
    const nT = this.nearestOdd(Math.ceil((1.5 * this.period) / (1 - 1.5 / nS)))
    let trend = this.loessSeries(
      Array.from({ length: n }, (_, index) => index),
      z,
      Array(n).fill(1) as number[],
      nT,
    )
    let seasonal = Array(n).fill(0) as number[]
    let robustWeights = Array(n).fill(1) as number[]

    for (let outer = 0; outer < 5; outer += 1) {
      for (let inner = 0; inner < 2; inner += 1) {
        const detrended = z.map((value, index) => value - trend[index])
        const cycle = Array(n).fill(0) as number[]
        for (let month = 0; month < this.period; month += 1) {
          const xs: number[] = []
          const ys: number[] = []
          const ws: number[] = []
          for (let index = month; index < n; index += this.period) {
            xs.push(index)
            ys.push(detrended[index])
            ws.push(robustWeights[index])
          }
          const q = Math.min(nS, xs.length)
          const smoothed = xs.map((x0) => this.loessPoint(xs, ys, ws, x0, q))
          xs.forEach((x, localIndex) => {
            cycle[x] = smoothed[localIndex]
          })
        }
        const lowPass = this.loessSeries(
          Array.from({ length: n }, (_, index) => index),
          cycle,
          robustWeights,
          Math.min(nT, n),
        )
        seasonal = cycle.map((value, index) => value - lowPass[index])
        const seasonallyAdjusted = z.map((value, index) => value - seasonal[index])
        trend = this.loessSeries(
          Array.from({ length: n }, (_, index) => index),
          seasonallyAdjusted,
          robustWeights,
          Math.min(nT, n),
        )
      }

      const remainder = z.map((value, index) => value - trend[index] - seasonal[index])
      const mad = this.median(remainder.map((value) => Math.abs(value)))
      if (mad <= 1e-12) break
      robustWeights = remainder.map((value) => {
        const u = value / (6 * mad)
        return Math.abs(u) < 1 ? (1 - u * u) ** 2 : 0
      })
    }

    return {
      trend,
      seasonal,
      remainder: z.map((value, index) => value - trend[index] - seasonal[index]),
    }
  }

  private forecastSTL(
    stl: STLResult,
    horizon: number,
  ): { forecast: number[]; trend: number[]; seasonal: number[] } {
    const last = stl.trend.slice(-24)
    const x = last.map((_, index) => stl.trend.length - last.length + index)
    const line = this.theilSen(x, last)
    const trend = Array.from(
      { length: horizon },
      (_, index) => line.intercept + line.slope * (stl.trend.length + index),
    )
    const seasonal = Array.from({ length: horizon }, (_, index) => {
      const seasonalIndex = stl.seasonal.length - this.period + (index % this.period)
      return stl.seasonal[seasonalIndex] ?? 0
    })
    return { forecast: trend.map((value, index) => value + seasonal[index]), trend, seasonal }
  }

  private combineForecasts(
    a: number[],
    b: number[],
    c: number[],
  ): { forecast: number[]; methods: CombinationMethod[] } {
    const forecast: number[] = []
    const methods: CombinationMethod[] = []
    for (let index = 0; index < a.length; index += 1) {
      const values = [a[index], b[index], c[index]]
      const mean = this.mean(values)
      const iqr = this.quantile(values, 0.75) - this.quantile(values, 0.25)
      const guarded = iqr > 1e-12 && values.some((value) => Math.abs(value - mean) > 3 * iqr)
      forecast.push(guarded ? this.median(values) : mean)
      methods.push(guarded ? 'median_guard' : 'equal_weights')
    }
    return { forecast, methods }
  }

  private rollingOriginResiduals(
    history: number[],
    horizon: number,
  ): {
    residuals: Record<number, number[]>
    actuals: number[]
    forecasts: number[]
    lowers: number[]
    uppers: number[]
  } {
    const residuals: Record<number, number[]> = {}
    const actuals: number[] = []
    const forecasts: number[] = []
    const lowers: number[] = []
    const uppers: number[] = []
    const maxStart = history.length - horizon

    for (let trainEnd = Math.max(48, this.period * 4); trainEnd <= maxStart; trainEnd += 2) {
      const train = history.slice(0, trainEnd)
      const actual = history.slice(trainEnd, trainEnd + horizon)
      const predicted = this.fitCore(train, horizon).final
      for (let index = 0; index < actual.length; index += 1) {
        if (!Number.isFinite(actual[index]) || !Number.isFinite(predicted[index])) continue
        const h = index + 1
        residuals[h] = [...(residuals[h] ?? []), actual[index] - predicted[index]]
        actuals.push(actual[index])
        forecasts.push(predicted[index])
      }
    }

    const allResiduals = Object.values(residuals).flat()
    for (let index = 0; index < actuals.length; index += 1) {
      const sigma = this.stdev(allResiduals)
      lowers.push(forecasts[index] - 1.645 * sigma)
      uppers.push(forecasts[index] + 1.645 * sigma)
    }

    return { residuals, actuals, forecasts, lowers, uppers }
  }

  private empiricalIntervals(
    forecast: number[],
    residualsByHorizon: Record<number, number[]>,
    history: number[],
  ): { lower80: number[]; upper80: number[]; lower95: number[]; upper95: number[] } {
    const all = Object.values(residualsByHorizon).flat()
    const finiteHistory = history.filter(Number.isFinite)
    const naiveResiduals = finiteHistory
      .slice(1)
      .map((value, index) => value - finiteHistory[index])
    const shortSeriesSigma = Math.min(
      this.stdev(naiveResiduals),
      this.median(finiteHistory.map((value) => Math.abs(value))) * 0.05,
    )
    const fallbackSigma = Math.max(1, all.length > 0 ? this.stdev(all) : shortSeriesSigma)
    const lower80: number[] = []
    const upper80: number[] = []
    const lower95: number[] = []
    const upper95: number[] = []
    let minHalf80 = 0
    let minHalf95 = 0

    forecast.forEach((point, index) => {
      const h = index + 1
      const residuals = residualsByHorizon[h] ?? []
      const enough = residuals.length >= 6
      const lo80 = enough
        ? point + this.quantile(residuals, 0.1)
        : point - 1.645 * fallbackSigma * Math.sqrt(h)
      const hi80 = enough
        ? point + this.quantile(residuals, 0.9)
        : point + 1.645 * fallbackSigma * Math.sqrt(h)
      const lo95 = enough
        ? point + this.quantile(residuals, 0.025)
        : point - 1.96 * fallbackSigma * Math.sqrt(h)
      const hi95 = enough
        ? point + this.quantile(residuals, 0.975)
        : point + 1.96 * fallbackSigma * Math.sqrt(h)
      minHalf80 = Math.max(minHalf80, (hi80 - lo80) / 2)
      minHalf95 = Math.max(minHalf95, (hi95 - lo95) / 2, minHalf80)
      lower80.push(point - minHalf80)
      upper80.push(point + minHalf80)
      lower95.push(point - minHalf95)
      upper95.push(point + minHalf95)
    })

    return { lower80, upper80, lower95, upper95 }
  }

  private buildDecomposition(input: {
    z: number[]
    stl: STLResult
    ols: OlsModel
    hwState: HWState | null
    zModelA: number[]
    zModelB: number[]
    zModelC: number[]
    zEnsemble: number[]
    zTrendForecast: number[]
    zSeasonalForecast: number[]
    breakAdjustments: number[]
    methods: CombinationMethod[]
    breakPoints: DetectedBreakPoint[]
    useLogTransform: boolean
  }): ForecastDecomposition {
    const seasonalIndices: Record<number, number> = {}
    for (let month = 1; month <= this.period; month += 1) {
      const values = input.stl.seasonal.filter((_, index) => index % this.period === month - 1)
      seasonalIndices[month] = this.backTransformComponent(this.mean(values), input.useLogTransform)
    }
    const trendColumn = input.ols.fit.keptColumns.indexOf(1)
    const trendSlope = trendColumn >= 0 ? input.ols.fit.beta[trendColumn] : 0
    const latestLevel = this.backTransform(input.z[input.z.length - 1] ?? 0, input.useLogTransform)
    const trendSlopeOriginalUnits = input.useLogTransform
      ? Math.expm1(Math.log1p(Math.max(0, latestLevel)) + trendSlope) - latestLevel
      : trendSlope

    return {
      trend: input.stl.trend.map((value) => this.backTransform(value, input.useLogTransform)),
      seasonal: input.stl.seasonal.map((value) =>
        this.backTransformComponent(value, input.useLogTransform),
      ),
      remainder: input.stl.remainder.map((value) =>
        this.backTransformComponent(value, input.useLogTransform),
      ),
      seasonalIndices,
      trendSlope,
      trendSlopeOriginalUnits,
      breakPoints: input.breakPoints.map((point) => {
        const impact = this.backTransformComponent(point.magnitude, input.useLogTransform)
        return {
          month: this.monthLabel(point.index),
          type: point.type,
          estimatedImpact: impact,
          percentImpact: latestLevel <= 1e-9 ? 0 : (impact / latestLevel) * 100,
          label: `Detected ${point.type} structural break`,
        }
      }),
      exogenousFx: {},
      forecastAttribution: input.zEnsemble.map((value, index) => ({
        h: index + 1,
        trendComponent: this.backTransform(
          input.zTrendForecast[index] ?? value,
          input.useLogTransform,
        ),
        seasonalComponent: this.backTransformComponent(
          input.zSeasonalForecast[index] ?? 0,
          input.useLogTransform,
        ),
        exogenousTotal: 0,
        breakAdjustmentTotal: this.backTransformComponent(
          input.breakAdjustments[index] ?? 0,
          input.useLogTransform,
        ),
        ensembleMean: this.backTransform(value, input.useLogTransform),
        modelA: this.backTransform(input.zModelA[index], input.useLogTransform),
        modelB: this.backTransform(input.zModelB[index], input.useLogTransform),
        modelC: this.backTransform(input.zModelC[index], input.useLogTransform),
        combinationMethod: input.methods[index] ?? 'equal_weights',
      })),
      olsRSquared: input.ols.fit.r2,
      olsResidualSigma: input.ols.fit.sigma,
      hwAlpha: input.hwState?.params.alpha ?? 0,
      hwBeta: input.hwState?.params.beta ?? 0,
      hwGamma: input.hwState?.params.gamma ?? 0,
      hwPhi: input.hwState?.params.phi ?? 0,
      stlSeasonalWindow: 13,
      stlTrendWindow: 23,
      useLogTransform: input.useLogTransform,
      fourierK: input.ols.k,
    }
  }

  private simpleDecomposition(z: number[]): STLResult {
    const trend = this.loessSeries(
      Array.from({ length: z.length }, (_, index) => index),
      z,
      Array(z.length).fill(1) as number[],
      Math.min(23, z.length),
    )
    const detrended = z.map((value, index) => value - trend[index])
    const seasonalByMonth = Array.from({ length: this.period }, (_, month) =>
      this.mean(detrended.filter((_, index) => index % this.period === month)),
    )
    const seasonalMean = this.mean(seasonalByMonth)
    const seasonal = z.map((_, index) => seasonalByMonth[index % this.period] - seasonalMean)
    return {
      trend,
      seasonal,
      remainder: z.map((value, index) => value - trend[index] - seasonal[index]),
    }
  }

  private seasonalNaiveCore(z: number[], horizon: number, useLogTransform: boolean): CoreForecast {
    const forecast = Array.from({ length: horizon }, (_, index) => {
      const seasonalIndex = z.length - this.period + (index % this.period)
      return z[seasonalIndex] ?? z[z.length - 1] ?? 0
    })
    const final = forecast.map((value) => this.backTransform(value, useLogTransform))
    const stl = this.simpleDecomposition(z)
    const dummyOls: OlsModel = {
      fit: {
        beta: [this.mean(z)],
        residuals: z.map((value) => value - this.mean(z)),
        fitted: z.map(() => this.mean(z)),
        sigma: this.stdev(z),
        r2: 0,
        keptColumns: [0],
      },
      k: 0,
      interventions: [],
    }
    const decomposition = this.buildDecomposition({
      z,
      stl,
      ols: dummyOls,
      hwState: null,
      zModelA: forecast,
      zModelB: forecast,
      zModelC: forecast,
      zEnsemble: forecast,
      zTrendForecast: forecast,
      zSeasonalForecast: Array(horizon).fill(0) as number[],
      breakAdjustments: Array(horizon).fill(0) as number[],
      methods: Array(horizon).fill('equal_weights') as CombinationMethod[],
      breakPoints: [],
      useLogTransform,
    })
    return {
      final,
      zEnsemble: forecast,
      zModelA: forecast,
      zModelB: forecast,
      zModelC: forecast,
      zTrendForecast: forecast,
      zSeasonalForecast: Array(horizon).fill(0) as number[],
      breakAdjustments: Array(horizon).fill(0) as number[],
      methods: Array(horizon).fill('equal_weights') as CombinationMethod[],
      breakPoints: [],
      useLogTransform,
      decomposition,
    }
  }

  private forecastBreakAdjustments(model: OlsModel, length: number, horizon: number): number[] {
    return Array.from({ length: horizon }, (_, index) => {
      const fullRow = this.olsRow(length + index, model.k, model.interventions)
      return model.interventions.reduce((sum, _, interventionIndex) => {
        const originalColumn = 2 + 2 * model.k + interventionIndex
        const keptIndex = model.fit.keptColumns.indexOf(originalColumn)
        return keptIndex === -1 ? sum : sum + fullRow[originalColumn] * model.fit.beta[keptIndex]
      }, 0)
    })
  }

  private estimateBreakMagnitude(model: OlsModel, intervention: Intervention): number {
    const interventionIndex = model.interventions.indexOf(intervention)
    const originalColumn = 2 + 2 * model.k + interventionIndex
    const keptIndex = model.fit.keptColumns.indexOf(originalColumn)
    return keptIndex === -1 ? 0 : model.fit.beta[keptIndex]
  }

  private loessSeries(x: number[], y: number[], weights: number[], q: number): number[] {
    const safeQ = Math.max(2, Math.min(q, x.length))
    return x.map((x0) => this.loessPoint(x, y, weights, x0, safeQ))
  }

  private loessPoint(
    x: number[],
    y: number[],
    robustWeights: number[],
    x0: number,
    q: number,
  ): number {
    const neighbors = x
      .map((xi, index) => ({ index, distance: Math.abs(xi - x0) }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, Math.max(1, q))
    const maxDistance = (neighbors[neighbors.length - 1]?.distance ?? 0) + 1e-10
    let sw = 0
    let swx = 0
    let swx2 = 0
    let swy = 0
    let swxy = 0

    neighbors.forEach(({ index, distance }) => {
      const u = distance / maxDistance
      const tricubic = (1 - u ** 3) ** 3
      const weight = tricubic * (robustWeights[index] ?? 1)
      const xi = x[index]
      const yi = y[index]
      sw += weight
      swx += weight * xi
      swx2 += weight * xi * xi
      swy += weight * yi
      swxy += weight * xi * yi
    })

    const det = sw * swx2 - swx * swx
    if (Math.abs(det) < 1e-12) return sw === 0 ? this.mean(y) : swy / sw
    const a = (swy * swx2 - swxy * swx) / det
    const b = (sw * swxy - swx * swy) / det
    return a + b * x0
  }

  private theilSen(x: number[], y: number[]): { slope: number; intercept: number } {
    const slopes: number[] = []
    for (let i = 0; i < x.length; i += 1) {
      for (let j = i + 1; j < x.length; j += 1) {
        if (x[j] !== x[i]) slopes.push((y[j] - y[i]) / (x[j] - x[i]))
      }
    }
    const slope = slopes.length > 0 ? this.median(slopes) : 0
    return { slope, intercept: this.median(y) - slope * this.median(x) }
  }

  private goldenSection(
    lower: number,
    upper: number,
    fn: (value: number) => number,
  ): { x: number; fx: number } {
    const gr = (Math.sqrt(5) - 1) / 2
    let a = lower
    let b = upper
    let c = b - gr * (b - a)
    let d = a + gr * (b - a)
    let fc = fn(c)
    let fd = fn(d)
    for (let index = 0; index < 20; index += 1) {
      if (fc < fd) {
        b = d
        d = c
        fd = fc
        c = b - gr * (b - a)
        fc = fn(c)
      } else {
        a = c
        c = d
        fc = fd
        d = a + gr * (b - a)
        fd = fn(d)
      }
    }
    return fc < fd ? { x: c, fx: fc } : { x: d, fx: fd }
  }

  private solveLinearWithRidge(matrix: number[][], vector: number[]): number[] {
    for (const lambda of [0, 1e-8, 1e-6, 1e-4, 1e-2]) {
      try {
        const adjusted = matrix.map((row, rowIndex) =>
          row.map((value, columnIndex) => value + (rowIndex === columnIndex ? lambda : 0)),
        )
        return this.solveLinear(adjusted, vector)
      } catch {
        continue
      }
    }
    return Array(vector.length).fill(0) as number[]
  }

  private solveLinear(matrix: number[][], vector: number[]): number[] {
    const size = matrix.length
    const augmented = matrix.map((row, index) => [...row, vector[index]])
    for (let pivot = 0; pivot < size; pivot += 1) {
      let best = pivot
      for (let row = pivot + 1; row < size; row += 1) {
        if (Math.abs(augmented[row][pivot]) > Math.abs(augmented[best][pivot])) best = row
      }
      if (Math.abs(augmented[best][pivot]) < 1e-12) throw new Error('Matrix is singular')
      ;[augmented[pivot], augmented[best]] = [augmented[best], augmented[pivot]]
      const divisor = augmented[pivot][pivot]
      for (let column = pivot; column <= size; column += 1) augmented[pivot][column] /= divisor
      for (let row = 0; row < size; row += 1) {
        if (row === pivot) continue
        const factor = augmented[row][pivot]
        for (let column = pivot; column <= size; column += 1) {
          augmented[row][column] -= factor * augmented[pivot][column]
        }
      }
    }
    return augmented.map((row) => row[size])
  }

  private aicc(residuals: number[], p: number, n: number): number {
    const rss = Math.max(
      1e-12,
      residuals.reduce((sum, value) => sum + value ** 2, 0),
    )
    const denominator = n - p - 2
    const correction = denominator > 0 ? (2 * (p + 1) * (p + 2)) / denominator : 0
    return n * Math.log(rss / n) + 2 * (p + 1) + correction
  }

  private backTransform(value: number, useLogTransform: boolean): number {
    return useLogTransform ? Math.max(0, Math.expm1(value)) : value
  }

  private backTransformComponent(value: number, useLogTransform: boolean): number {
    return useLogTransform ? Math.expm1(value) : value
  }

  private maseFromResiduals(actual: number[], predicted: number[], history: number[]): number {
    if (actual.length === 0) return 0
    const mae =
      actual.reduce((sum, value, index) => sum + Math.abs(value - predicted[index]), 0) /
      actual.length
    const seasonalErrors = history
      .slice(this.period)
      .map((value, index) => Math.abs(value - history[index]))
      .filter(Number.isFinite)
    const scale = this.mean(seasonalErrors)
    return scale <= 1e-9 ? 0 : mae / scale
  }

  private smape(actual: number[], predicted: number[]): number {
    if (actual.length === 0) return 0
    return (
      actual.reduce((sum, value, index) => {
        const denominator = Math.abs(value) + Math.abs(predicted[index])
        return denominator <= 1e-9
          ? sum
          : sum + (200 * Math.abs(value - predicted[index])) / denominator
      }, 0) / actual.length
    )
  }

  private coverage(
    actual: number[],
    _predicted: number[],
    lower: number[],
    upper: number[],
  ): number {
    if (actual.length === 0 || _predicted.length === 0) return 0
    const covered = actual.filter(
      (value, index) => value >= lower[index] && value <= upper[index],
    ).length
    return (covered / actual.length) * 100
  }

  private monthLabel(index: number): string {
    const date = new Date(Date.UTC(2015, index, 1))
    return new Intl.DateTimeFormat('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(date)
  }

  private robustSigma(values: number[]): number {
    const median = this.median(values)
    const mad = this.median(values.map((value) => Math.abs(value - median)))
    return mad / 0.6745
  }

  private quantile(values: number[], q: number): number {
    if (values.length === 0) return 0
    const sorted = [...values].sort((a, b) => a - b)
    const position = (sorted.length - 1) * q
    const lower = Math.floor(position)
    const upper = Math.ceil(position)
    if (lower === upper) return sorted[lower]
    return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower)
  }

  private median(values: number[]): number {
    return this.quantile(values, 0.5)
  }

  private mean(values: number[]): number {
    if (values.length === 0) return 0
    return values.reduce((sum, value) => sum + value, 0) / values.length
  }

  private stdev(values: number[]): number {
    if (values.length < 2) return 0
    const mean = this.mean(values)
    return Math.sqrt(
      values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1),
    )
  }

  private correlation(a: number[], b: number[]): number {
    const meanA = this.mean(a)
    const meanB = this.mean(b)
    const numerator = a.reduce((sum, value, index) => sum + (value - meanA) * (b[index] - meanB), 0)
    const denomA = Math.sqrt(a.reduce((sum, value) => sum + (value - meanA) ** 2, 0))
    const denomB = Math.sqrt(b.reduce((sum, value) => sum + (value - meanB) ** 2, 0))
    const denominator = denomA * denomB
    return denominator <= 1e-12 ? 0 : numerator / denominator
  }

  private nearestOdd(value: number): number {
    const rounded = Math.max(3, Math.round(value))
    return rounded % 2 === 0 ? rounded + 1 : rounded
  }

  private findFinite(values: number[], start: number, direction: 1 | -1): number {
    for (let index = start; index >= 0 && index < values.length; index += direction) {
      if (Number.isFinite(values[index])) return index
    }
    return -1
  }

  private transpose(matrix: number[][]): number[][] {
    return matrix[0].map((_, columnIndex) => matrix.map((row) => row[columnIndex]))
  }

  private multiply(a: number[][], b: number[][]): number[][] {
    return a.map((row) =>
      b[0].map((_, columnIndex) =>
        row.reduce((sum, value, index) => sum + value * b[index][columnIndex], 0),
      ),
    )
  }

  private multiplyVector(matrix: number[][], vector: number[]): number[] {
    return matrix.map((row) => this.dot(row, vector))
  }

  private dot(a: number[], b: number[]): number {
    return a.reduce((sum, value, index) => sum + value * (b[index] ?? 0), 0)
  }
}
