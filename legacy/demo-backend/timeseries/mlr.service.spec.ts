import { MetricsService } from './metrics.service'
import { MLRService } from './mlr.service'
import { buildTrainedModel, generateLinearData, generateSyntheticLinear } from './test-helpers'

describe('MLRService', () => {
  let service: MLRService
  let metricsService: MetricsService

  beforeEach(() => {
    service = new MLRService()
    metricsService = new MetricsService()
  })

  describe('fit()', () => {
    it('should return beta with length = features + 1 (bias term)', () => {
      const { X, y } = generateLinearData(50, 4)
      const { beta } = service.fit(X, y)
      expect(beta.length).toBe(5)
    })

    it('should recover known coefficients for synthetic linear data', () => {
      const { X, y, trueCoeffs } = generateSyntheticLinear([3, 2, 5], 100, 0.01)
      const { beta } = service.fit(X, y)
      expect(beta[0]).toBeCloseTo(trueCoeffs[0], 0)
      expect(beta[1]).toBeCloseTo(trueCoeffs[1], 0)
      expect(beta[2]).toBeCloseTo(trueCoeffs[2], 0)
    })

    it('predict() should have high R² on training data for linear relationship', () => {
      const { X, y } = generateSyntheticLinear([1, 3, -2, 4], 100, 0.05)
      const { beta } = service.fit(X, y)
      expect(metricsService.r2(y, service.predict(X, beta))).toBeGreaterThan(0.95)
    })
  })

  describe('predictWithIntervals()', () => {
    it('should return point within ci80 and ci80 within ci95', () => {
      const { trainingFeatures, trainingTargets, beta, forecastFeatures } = buildTrainedModel()
      const result = service.predictWithIntervals(
        trainingFeatures,
        trainingTargets,
        beta,
        forecastFeatures,
        1,
      )
      expect(result.point).toBeGreaterThanOrEqual(result.ci80Lo)
      expect(result.point).toBeLessThanOrEqual(result.ci80Hi)
      expect(result.ci80Lo).toBeGreaterThanOrEqual(result.ci95Lo)
      expect(result.ci80Hi).toBeLessThanOrEqual(result.ci95Hi)
    })
  })

  describe('factorContributions()', () => {
    it('should return contributions that sum to approximately total prediction', () => {
      const beta = [2, 0.5, -0.3, 1.2, 0.8]
      const x = [1, 10, 5, 8, 3]
      const contributions = service.factorContributions(beta, x, [
        'bias',
        'lag1',
        'uahUsd',
        'trendsIndex',
        'avgTempC',
      ])
      const totalContrib = contributions.reduce((sum, item) => sum + item.contribution, 0)
      const directPrediction = beta.reduce(
        (sum, coefficient, index) => sum + coefficient * x[index],
        0,
      )
      expect(totalContrib).toBeCloseTo(directPrediction, 5)
    })

    it('pctOfTotal values should sum to approximately 100', () => {
      const contributions = service.factorContributions(
        [2, 0.5, -0.3, 1.2],
        [1, 10, 5, 8],
        ['bias', 'lag1', 'uahUsd', 'temp'],
      )
      const sumPct = contributions.reduce((sum, item) => sum + Math.abs(item.pctOfTotal), 0)
      expect(sumPct).toBeCloseTo(100, 1)
    })

    it('should sort contributions by absolute value descending', () => {
      const contributions = service.factorContributions(
        [0.1, 5.0, 0.3, 2.0],
        [1, 1, 1, 1],
        ['a', 'b', 'c', 'd'],
      )
      const absValues = contributions.map((item) => Math.abs(item.contribution))
      for (let index = 1; index < absValues.length; index += 1) {
        expect(absValues[index]).toBeLessThanOrEqual(absValues[index - 1])
      }
    })
  })
})
