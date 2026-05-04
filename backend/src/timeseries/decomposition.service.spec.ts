import { DecompositionService } from './decomposition.service'
import { generateSinusoidalSeries, generateTourismLikeSeries } from './test-helpers'

describe('DecompositionService', () => {
  let service: DecompositionService

  beforeEach(() => {
    service = new DecompositionService()
  })

  describe('decompose()', () => {
    it('should return trend, seasonal, and residual arrays of correct length', () => {
      const series = generateSinusoidalSeries(60)
      const result = service.decompose(series, 12)
      expect(result.trend.length).toBe(series.length)
      expect(result.seasonal.length).toBe(12)
      expect(result.residual.length).toBe(series.length)
    })

    it('should produce null trend values at edges (< 6 and >= n-6)', () => {
      const series = generateSinusoidalSeries(60)
      const result = service.decompose(series, 12)
      for (let index = 0; index < 6; index += 1) expect(result.trend[index]).toBeNull()
      for (let index = series.length - 6; index < series.length; index += 1) expect(result.trend[index]).toBeNull()
    })

    it('seasonal indices should sum to approximately 0 (additive normalization)', () => {
      const result = service.decompose(generateSinusoidalSeries(72), 12)
      const sum = result.seasonal.reduce((total, value) => total + value, 0)
      expect(Math.abs(sum)).toBeLessThan(0.01)
    })

    it('should identify high season (Jul/Aug) as positive seasonal indices', () => {
      const result = service.decompose(generateTourismLikeSeries(60), 12)
      expect(result.seasonal[6]).toBeGreaterThan(0)
      expect(result.seasonal[7]).toBeGreaterThan(0)
    })

    it('should identify low season (Jan/Feb) as negative seasonal indices', () => {
      const result = service.decompose(generateTourismLikeSeries(60), 12)
      expect(result.seasonal[0]).toBeLessThan(0)
      expect(result.seasonal[1]).toBeLessThan(0)
    })

    it('residuals should have near-zero mean for clean sinusoidal input', () => {
      const result = service.decompose(generateSinusoidalSeries(72), 12)
      const residuals = result.residual.filter((value) => value !== null) as number[]
      const mean = residuals.reduce((sum, value) => sum + value, 0) / residuals.length
      expect(Math.abs(mean)).toBeLessThan(5)
    })

    it('should throw on series shorter than 2 full seasons (< 24 points)', () => {
      expect(() => service.decompose([1, 2, 3], 12)).toThrow('Series too short for decomposition')
    })
  })
})
