import { Injectable } from '@nestjs/common'
import { DecompositionResult } from './timeseries.types'

@Injectable()
export class DecompositionService {
  decompose(series: number[], period = 12): DecompositionResult {
    if (series.length < period * 2) {
      throw new Error('Series too short for decomposition')
    }

    const trend = this.centeredMovingAverage(series, period)
    const detrended = series.map((value, index) => (trend[index] === null ? null : value - trend[index]!))
    const seasonal = Array.from({ length: period }, (_, monthIndex) => {
      const values = detrended.filter((value, index) => index % period === monthIndex && value !== null) as number[]
      return this.mean(values)
    })

    const seasonalMean = this.mean(seasonal)
    const normalizedSeasonal = seasonal.map((value) => value - seasonalMean)
    const residual = series.map((value, index) => {
      if (trend[index] === null) return null
      return value - trend[index]! - normalizedSeasonal[index % period]
    })

    return {
      trend,
      seasonal: normalizedSeasonal,
      residual,
    }
  }

  private centeredMovingAverage(series: number[], period: number): (number | null)[] {
    const half = period / 2
    return series.map((_, index) => {
      if (index < half || index >= series.length - half) return null

      if (period % 2 === 1) {
        const start = index - Math.floor(half)
        const end = index + Math.floor(half)
        return this.mean(series.slice(start, end + 1))
      }

      const left = series.slice(index - half, index + half)
      const right = series.slice(index - half + 1, index + half + 1)
      return (this.mean(left) + this.mean(right)) / 2
    })
  }

  private mean(values: number[]): number {
    if (values.length === 0) return 0
    return values.reduce((sum, value) => sum + value, 0) / values.length
  }
}
