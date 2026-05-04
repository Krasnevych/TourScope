import { Injectable } from '@nestjs/common'
import { ForecastPoint } from './timeseries.types'

@Injectable()
export class MLRService {
  fit(features: number[][], targets: number[]): { beta: number[]; featureNames: string[] } {
    if (features.length === 0 || features.length !== targets.length) {
      throw new Error('Invalid training data')
    }
    const withBias = features.map((row) => [1, ...row])
    const xt = this.transpose(withBias)
    const xtx = this.multiply(xt, withBias)
    const xtxInv = this.invertWithRidge(xtx)
    const xty = this.multiplyVector(xt, targets)
    const beta = this.multiplyVector(xtxInv, xty)
    return {
      beta,
      featureNames: ['bias', ...features[0].map((_, index) => `feature${index + 1}`)],
    }
  }

  predict(features: number[][], beta: number[]): number[] {
    return features.map((row) => this.dot(this.ensureBias(row, beta.length), beta))
  }

  predictWithIntervals(
    trainingFeatures: number[][],
    trainingTargets: number[],
    beta: number[],
    xForecast: number[],
    horizonStep: number,
  ): ForecastPoint {
    const trainWithBias = trainingFeatures.map((row) => this.ensureBias(row, beta.length))
    const predictions = trainWithBias.map((row) => this.dot(row, beta))
    const residuals = trainingTargets
      .map((value, index) => value - predictions[index])
      .filter(Number.isFinite)
    const n = trainingTargets.length
    const k = beta.length - 1
    const dof = Math.max(1, n - k - 1)
    const rss = residuals.reduce((sum, value) => sum + value ** 2, 0)
    const se2 = rss / dof
    const xtxInv = this.invertWithRidge(this.multiply(this.transpose(trainWithBias), trainWithBias))
    const x0 = this.ensureBias(xForecast, beta.length)
    const x0Variance = this.dot(x0, this.multiplyVector(xtxInv, x0))
    const intervalScale = Math.sqrt(Math.max(0, se2 * (1 + x0Variance)))
    const point = this.dot(x0, beta)

    return {
      year: 0,
      month: horizonStep,
      point,
      ci80Lo: point - 1.282 * intervalScale,
      ci80Hi: point + 1.282 * intervalScale,
      ci95Lo: point - 1.96 * intervalScale,
      ci95Hi: point + 1.96 * intervalScale,
    }
  }

  factorContributions(
    beta: number[],
    x: number[],
    featureNames: string[],
  ): Array<{ feature: string; contribution: number; pctOfTotal: number }> {
    const values = this.ensureBias(x, beta.length)
    const contributions = beta.map((coefficient, index) => ({
      feature: featureNames[index] ?? `feature${index}`,
      contribution: coefficient * (values[index] ?? 0),
      pctOfTotal: 0,
    }))
    const totalAbs = contributions.reduce((sum, item) => sum + Math.abs(item.contribution), 0)
    return contributions
      .map((item) => ({
        ...item,
        pctOfTotal: totalAbs === 0 ? 0 : (item.contribution / totalAbs) * 100,
      }))
      .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
  }

  private ensureBias(row: number[], betaLength: number): number[] {
    return row.length === betaLength ? row : [1, ...row]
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

  private invertWithRidge(matrix: number[][]): number[][] {
    for (const lambda of [0, 1e-8, 1e-6, 1e-4, 1e-2]) {
      try {
        const adjusted = matrix.map((row, rowIndex) =>
          row.map((value, columnIndex) => value + (rowIndex === columnIndex ? lambda : 0)),
        )
        return this.invert(adjusted)
      } catch {
        continue
      }
    }
    throw new Error('Matrix is singular')
  }

  private invert(matrix: number[][]): number[][] {
    const size = matrix.length
    const augmented = matrix.map((row, rowIndex) => [
      ...row,
      ...Array.from({ length: size }, (_, columnIndex) => (rowIndex === columnIndex ? 1 : 0)),
    ])

    for (let pivotIndex = 0; pivotIndex < size; pivotIndex += 1) {
      let bestRow = pivotIndex
      for (let rowIndex = pivotIndex + 1; rowIndex < size; rowIndex += 1) {
        if (Math.abs(augmented[rowIndex][pivotIndex]) > Math.abs(augmented[bestRow][pivotIndex])) {
          bestRow = rowIndex
        }
      }
      if (Math.abs(augmented[bestRow][pivotIndex]) < 1e-12) {
        throw new Error('Matrix is singular')
      }
      ;[augmented[pivotIndex], augmented[bestRow]] = [augmented[bestRow], augmented[pivotIndex]]
      const pivot = augmented[pivotIndex][pivotIndex]
      for (let columnIndex = 0; columnIndex < size * 2; columnIndex += 1) {
        augmented[pivotIndex][columnIndex] /= pivot
      }
      for (let rowIndex = 0; rowIndex < size; rowIndex += 1) {
        if (rowIndex === pivotIndex) continue
        const factor = augmented[rowIndex][pivotIndex]
        for (let columnIndex = 0; columnIndex < size * 2; columnIndex += 1) {
          augmented[rowIndex][columnIndex] -= factor * augmented[pivotIndex][columnIndex]
        }
      }
    }

    return augmented.map((row) => row.slice(size))
  }
}
