import { HWParams, HoltWintersService } from './holt-winters.service'
import { MLRService } from './mlr.service'
import { TimeSeriesPoint } from './timeseries.types'

export function buildSeries(
  startYear: number,
  endYear: number,
  valueFn: (year: number, month: number) => number,
): TimeSeriesPoint[] {
  const points: TimeSeriesPoint[] = []
  for (let year = startYear; year <= endYear; year += 1) {
    for (let month = 1; month <= 12; month += 1) {
      points.push({ year, month, value: valueFn(year, month), isMartialLawGap: false })
    }
  }
  return points
}

export function buildSeriesWithGap(
  options: { startYear?: number; endYear?: number; dec2020?: number; jan2023?: number } = {},
): TimeSeriesPoint[] {
  const startYear = options.startYear ?? 2015
  const endYear = options.endYear ?? 2023
  const points: TimeSeriesPoint[] = []
  for (let year = startYear; year <= endYear; year += 1) {
    for (let month = 1; month <= 12; month += 1) {
      const isGap = year >= 2021 && year <= 2022
      let value = 500 + (year - 2015) * 30 + month * 2
      if (year === 2020 && month === 12 && options.dec2020 !== undefined) value = options.dec2020
      if (year === 2023 && month === 1 && options.jan2023 !== undefined) value = options.jan2023
      points.push({ year, month, value: isGap ? null : value, isMartialLawGap: isGap })
    }
  }
  return points
}

export function flatSeasonalIndices(): number[] {
  return Array(12).fill(1)
}

export function mockSeasonalIndices(): number[] {
  return [0.72, 0.78, 0.86, 0.95, 1.1, 1.26, 1.42, 1.38, 1.14, 1.02, 0.9, 0.82]
}

export function getIndex(series: TimeSeriesPoint[], year: number, month: number): number {
  return series.findIndex((point) => point.year === year && point.month === month)
}

export function getGapIndices(series: TimeSeriesPoint[]): number[] {
  return series
    .map((point, index) => (point.isMartialLawGap ? index : -1))
    .filter((index) => index >= 0)
}

export function generateSinusoidalSeries(length: number): number[] {
  return Array.from(
    { length },
    (_, index) => 1000 + index * 4 + Math.sin((2 * Math.PI * index) / 12) * 100,
  )
}

export function generateTourismLikeSeries(length: number): number[] {
  const seasonal = [0.72, 0.76, 0.86, 0.95, 1.1, 1.24, 1.48, 1.43, 1.16, 1.02, 0.9, 0.8]
  return Array.from({ length }, (_, index) => {
    const trend = 1000 + index * 8
    return trend * seasonal[index % 12]
  })
}

export function generateLinearData(rows: number, features: number): { X: number[][]; y: number[] } {
  const X = Array.from({ length: rows }, (_, rowIndex) =>
    Array.from(
      { length: features },
      (_, featureIndex) => ((rowIndex + 1) * (featureIndex + 2)) % 17,
    ),
  )
  const y = X.map((row) => 1 + row.reduce((sum, value, index) => sum + value * (index + 1), 0))
  return { X, y }
}

export function generateSyntheticLinear(
  coefficients: number[],
  rows: number,
  noise = 0,
): { X: number[][]; y: number[]; trueCoeffs: number[] } {
  const featureCount = coefficients.length - 1
  const X = Array.from({ length: rows }, (_, rowIndex) =>
    Array.from({ length: featureCount }, (_, featureIndex) => {
      return (
        ((rowIndex * (featureIndex + 3) + featureIndex * 7) % 29) / 5 +
        Math.sin(rowIndex + featureIndex) * 0.05
      )
    }),
  )
  const y = X.map((row, rowIndex) => {
    const clean =
      coefficients[0] + row.reduce((sum, value, index) => sum + coefficients[index + 1] * value, 0)
    return clean + Math.sin(rowIndex) * noise
  })
  return { X, y, trueCoeffs: coefficients }
}

export function buildTrainedModel(): {
  trainingFeatures: number[][]
  trainingTargets: number[]
  beta: number[]
  forecastFeatures: number[]
} {
  const service = new MLRService()
  const { X, y } = generateSyntheticLinear([2, 1.5, -0.5, 0.25], 80, 0.05)
  const { beta } = service.fit(X, y)
  return { trainingFeatures: X, trainingTargets: y, beta, forecastFeatures: X[10] }
}

export function computeHoldoutRmse(series: number[], params: HWParams): number {
  const service = new HoltWintersService()
  const train = series.slice(0, -12)
  const actual = series.slice(-12)
  const predicted = service.forecast(train, params, 12).map((point) => point.point)
  const mse =
    actual.reduce((sum, value, index) => sum + (value - predicted[index]) ** 2, 0) / actual.length
  return Math.sqrt(mse)
}
