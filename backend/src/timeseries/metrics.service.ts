import { Injectable } from '@nestjs/common'
import { ModelMetrics } from './timeseries.types'

@Injectable()
export class MetricsService {
  mae(actual: number[], predicted: number[]): number {
    const pairs = this.validPairs(actual, predicted)
    if (pairs.length === 0) return 0
    return pairs.reduce((sum, [a, p]) => sum + Math.abs(a - p), 0) / pairs.length
  }

  rmse(actual: number[], predicted: number[]): number {
    const pairs = this.validPairs(actual, predicted)
    if (pairs.length === 0) return 0
    return Math.sqrt(pairs.reduce((sum, [a, p]) => sum + (a - p) ** 2, 0) / pairs.length)
  }

  mape(actual: number[], predicted: number[]): number {
    const pairs = this.validPairs(actual, predicted).filter(([a]) => a !== 0)
    if (pairs.length === 0) return 0
    return (pairs.reduce((sum, [a, p]) => sum + Math.abs((a - p) / a), 0) / pairs.length) * 100
  }

  r2(actual: number[], predicted: number[]): number {
    const pairs = this.validPairs(actual, predicted)
    if (pairs.length === 0) return 0
    const actualValues = pairs.map(([a]) => a)
    const mean = actualValues.reduce((sum, value) => sum + value, 0) / actualValues.length
    const ssRes = pairs.reduce((sum, [a, p]) => sum + (a - p) ** 2, 0)
    const ssTot = actualValues.reduce((sum, value) => sum + (value - mean) ** 2, 0)
    if (ssTot === 0) return ssRes === 0 ? 1 : 0
    return 1 - ssRes / ssTot
  }

  evaluate(series: number[], modelFn: (train: number[]) => number[]): ModelMetrics {
    if (series.length < 13) {
      throw new Error('Series too short for evaluation')
    }
    const train = series.slice(0, -12)
    const actual = series.slice(-12)
    const predicted = modelFn(train)
    return {
      mae: this.mae(actual, predicted),
      rmse: this.rmse(actual, predicted),
      mape: this.mape(actual, predicted),
      r2: this.r2(actual, predicted),
    }
  }

  private validPairs(actual: number[], predicted: number[]): Array<[number, number]> {
    const count = Math.min(actual.length, predicted.length)
    const pairs: Array<[number, number]> = []
    for (let index = 0; index < count; index += 1) {
      const a = actual[index]
      const p = predicted[index]
      if (Number.isFinite(a) && Number.isFinite(p)) {
        pairs.push([a, p])
      }
    }
    return pairs
  }
}
