import { Injectable } from '@nestjs/common'
import { ForecastPoint } from './timeseries.types'

export interface HWParams {
  alpha: number
  beta: number
  gamma: number
  m: number
}

interface HWState {
  levels: number[]
  trends: number[]
  seasonals: number[]
  residuals: number[]
}

@Injectable()
export class HoltWintersService {
  forecast(series: number[], params: HWParams, horizon: number): ForecastPoint[] {
    if (series.length < params.m * 2) {
      throw new Error('Series must contain at least 2 full seasons')
    }
    if (horizon < 1) return []

    const state = this.fitState(series, params)
    const lastIndex = series.length - 1
    const sigma2 = this.variance(state.residuals)

    return Array.from({ length: horizon }, (_, index) => {
      const h = index + 1
      const seasonalIndex = series.length - params.m + ((h - 1) % params.m)
      const seasonal = state.seasonals[seasonalIndex] ?? 1
      const point = Math.max(0, (state.levels[lastIndex] + h * state.trends[lastIndex]) * seasonal)
      const horizonVariance =
        sigma2 *
        (1 + (h - 1) * (params.alpha ** 2 + params.alpha * params.beta * h + (params.beta ** 2 * h * (2 * h - 1)) / 6))
      const sd = Math.sqrt(Math.max(0, horizonVariance))
      return {
        year: 0,
        month: h,
        point,
        ci80Lo: point - 1.282 * sd,
        ci80Hi: point + 1.282 * sd,
        ci95Lo: point - 1.96 * sd,
        ci95Hi: point + 1.96 * sd,
      }
    })
  }

  optimizeParams(series: number[]): HWParams {
    if (series.length < 36) {
      return { alpha: 0.3, beta: 0.1, gamma: 0.3, m: 12 }
    }

    const train = series.slice(0, -12)
    const holdout = series.slice(-12)
    const alphas = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]
    const betas = [0.1, 0.2, 0.3, 0.4]
    const gammas = [0.1, 0.2, 0.3, 0.4, 0.5]
    let best: HWParams = { alpha: 0.5, beta: 0.2, gamma: 0.3, m: 12 }
    let bestRmse = Number.POSITIVE_INFINITY

    for (const alpha of alphas) {
      for (const beta of betas) {
        for (const gamma of gammas) {
          const params = { alpha, beta, gamma, m: 12 }
          const predicted = this.forecast(train, params, 12).map((point) => point.point)
          const rmse = this.rmse(holdout, predicted)
          if (rmse < bestRmse) {
            best = params
            bestRmse = rmse
          }
        }
      }
    }

    return best
  }

  private fitState(series: number[], params: HWParams): HWState {
    const { alpha, beta, gamma, m } = params
    const levels = Array(series.length).fill(0) as number[]
    const trends = Array(series.length).fill(0) as number[]
    const seasonals = Array(series.length).fill(1) as number[]
    const residuals: number[] = []
    const firstSeasonMean = this.mean(series.slice(0, m))
    const secondSeasonMean = this.mean(series.slice(m, 2 * m))
    const safeFirstSeasonMean = Math.abs(firstSeasonMean) < 1e-9 ? 1 : firstSeasonMean

    levels[m - 1] = safeFirstSeasonMean
    trends[m - 1] = (secondSeasonMean - firstSeasonMean) / m

    for (let index = 0; index < m; index += 1) {
      seasonals[index] = Math.max(1e-9, series[index] / safeFirstSeasonMean)
    }

    for (let index = m; index < series.length; index += 1) {
      const previousSeasonal = Math.max(1e-9, seasonals[index - m])
      const predicted = (levels[index - 1] + trends[index - 1]) * previousSeasonal
      residuals.push(series[index] - predicted)
      levels[index] = alpha * (series[index] / previousSeasonal) + (1 - alpha) * (levels[index - 1] + trends[index - 1])
      trends[index] = beta * (levels[index] - levels[index - 1]) + (1 - beta) * trends[index - 1]
      seasonals[index] = Math.max(1e-9, gamma * (series[index] / Math.max(1e-9, levels[index])) + (1 - gamma) * previousSeasonal)
    }

    return { levels, trends, seasonals, residuals }
  }

  private mean(values: number[]): number {
    if (values.length === 0) return 0
    return values.reduce((sum, value) => sum + value, 0) / values.length
  }

  private variance(values: number[]): number {
    if (values.length === 0) return 1
    const mean = this.mean(values)
    return values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length
  }

  private rmse(actual: number[], predicted: number[]): number {
    const count = Math.min(actual.length, predicted.length)
    const mse = actual.slice(0, count).reduce((sum, value, index) => sum + (value - predicted[index]) ** 2, 0) / count
    return Math.sqrt(mse)
  }
}
