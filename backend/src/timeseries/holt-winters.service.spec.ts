import { HoltWintersService } from './holt-winters.service'
import { computeHoldoutRmse, generateTourismLikeSeries } from './test-helpers'

describe('HoltWintersService', () => {
  let service: HoltWintersService

  beforeEach(() => {
    service = new HoltWintersService()
  })

  describe('forecast()', () => {
    it('should return exactly horizon ForecastPoints', () => {
      const result = service.forecast(generateTourismLikeSeries(60), { alpha: 0.3, beta: 0.1, gamma: 0.3, m: 12 }, 6)
      expect(result.length).toBe(6)
    })

    it('each ForecastPoint should have ci95 wider than ci80', () => {
      const result = service.forecast(generateTourismLikeSeries(60), { alpha: 0.3, beta: 0.1, gamma: 0.3, m: 12 }, 6)
      result.forEach((point) => {
        expect(point.ci95Hi - point.ci95Lo).toBeGreaterThan(point.ci80Hi - point.ci80Lo)
      })
    })

    it('point estimate should be within ci80 bounds', () => {
      const result = service.forecast(generateTourismLikeSeries(60), { alpha: 0.3, beta: 0.1, gamma: 0.3, m: 12 }, 6)
      result.forEach((point) => {
        expect(point.point).toBeGreaterThanOrEqual(point.ci80Lo)
        expect(point.point).toBeLessThanOrEqual(point.ci80Hi)
      })
    })

    it('confidence intervals should widen as horizon increases', () => {
      const result = service.forecast(generateTourismLikeSeries(60), { alpha: 0.3, beta: 0.1, gamma: 0.3, m: 12 }, 12)
      const widths = result.map((point) => point.ci95Hi - point.ci95Lo)
      for (let index = 1; index < widths.length; index += 1) {
        expect(widths[index]).toBeGreaterThanOrEqual(widths[index - 1])
      }
    })

    it('should not return negative point estimates for tourism data', () => {
      const result = service.forecast(generateTourismLikeSeries(60), { alpha: 0.3, beta: 0.1, gamma: 0.3, m: 12 }, 12)
      result.forEach((point) => expect(point.point).toBeGreaterThanOrEqual(0))
    })

    it('should preserve seasonality — same month as last year should be similar direction', () => {
      const result = service.forecast(generateTourismLikeSeries(72), { alpha: 0.3, beta: 0.1, gamma: 0.3, m: 12 }, 12)
      expect(result[6].point).toBeGreaterThan(result[0].point)
    })

    it('should throw on series shorter than 2 seasons', () => {
      expect(() => service.forecast([100, 200, 300], { alpha: 0.3, beta: 0.1, gamma: 0.3, m: 12 }, 6)).toThrow(
        'Series must contain at least 2 full seasons',
      )
    })
  })

  describe('optimizeParams()', () => {
    it('should return valid alpha, beta, gamma in (0, 1)', () => {
      const params = service.optimizeParams(generateTourismLikeSeries(60))
      expect(params.alpha).toBeGreaterThan(0)
      expect(params.alpha).toBeLessThan(1)
      expect(params.beta).toBeGreaterThan(0)
      expect(params.beta).toBeLessThan(1)
      expect(params.gamma).toBeGreaterThan(0)
      expect(params.gamma).toBeLessThan(1)
    })

    it('optimized params should produce lower RMSE than default params', () => {
      const series = generateTourismLikeSeries(60)
      const optimized = service.optimizeParams(series)
      const defaultParams = { alpha: 0.5, beta: 0.2, gamma: 0.3, m: 12 }
      expect(computeHoldoutRmse(series, optimized)).toBeLessThanOrEqual(computeHoldoutRmse(series, defaultParams))
    })
  })
})
