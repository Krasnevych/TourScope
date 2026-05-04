import { Injectable } from '@nestjs/common'
import { isMartialLawGapMonth } from '../common/tourcast.constants'
import { TimeSeriesPoint } from './timeseries.types'

@Injectable()
export class InterpolationService {
  interpolateGap(series: TimeSeriesPoint[], seasonalIndices: number[]): number[] {
    if (!series.some((point) => point.value === null || point.isMartialLawGap)) {
      return series.map((point) => point.value ?? 0)
    }

    const gapIndices = series
      .map((point, index) => ({ point, index }))
      .filter(({ point }) => point.isMartialLawGap || isMartialLawGapMonth(point.year, point.month))
      .map(({ index }) => index)

    const firstGap = gapIndices[0]
    const lastGap = gapIndices[gapIndices.length - 1]
    const preAnchorIndex = this.findAnchor(series, firstGap - 1, -1)
    const postAnchorIndex = this.findAnchor(series, lastGap + 1, 1)

    if (preAnchorIndex === -1) {
      throw new Error('Cannot interpolate: no pre-gap anchor')
    }
    if (postAnchorIndex === -1) {
      throw new Error('Cannot interpolate: no post-gap anchor')
    }

    const result = series.map((point) => point.value ?? 0)
    const preValue = series[preAnchorIndex].value
    const postValue = series[postAnchorIndex].value

    if (preValue === null || postValue === null) {
      throw new Error('Cannot interpolate: invalid anchor')
    }

    const seasonalAverage = this.mean(seasonalIndices.filter((value) => Number.isFinite(value)))
    const safeSeasonalAverage = Math.abs(seasonalAverage) < 1e-9 ? 1 : seasonalAverage
    const totalSteps = postAnchorIndex - preAnchorIndex

    for (const gapIndex of gapIndices) {
      const point = series[gapIndex]
      const progress = (gapIndex - preAnchorIndex) / totalSteps
      const linearTrend = preValue + (postValue - preValue) * progress
      const seasonal = seasonalIndices[(point.month - 1) % seasonalIndices.length] ?? safeSeasonalAverage
      const multiplier = seasonal / safeSeasonalAverage
      result[gapIndex] = Math.max(0, linearTrend * (Number.isFinite(multiplier) ? multiplier : 1))
    }

    return result
  }

  private findAnchor(series: TimeSeriesPoint[], start: number, direction: 1 | -1): number {
    for (let index = start; index >= 0 && index < series.length; index += direction) {
      const point = series[index]
      if (!point.isMartialLawGap && point.value !== null && Number.isFinite(point.value)) {
        return index
      }
    }
    return -1
  }

  private mean(values: number[]): number {
    if (values.length === 0) return 1
    return values.reduce((sum, value) => sum + value, 0) / values.length
  }
}
