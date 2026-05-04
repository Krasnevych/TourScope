import { MetricsService } from './metrics.service'
import { generateTourismLikeSeries } from './test-helpers'

describe('MetricsService', () => {
  let service: MetricsService

  beforeEach(() => {
    service = new MetricsService()
  })

  it('MAE: should return 0 for perfect predictions', () => {
    const values = [100, 200, 300, 400]
    expect(service.mae(values, values)).toBe(0)
  })

  it('MAE: should be symmetric — order of actual/predicted does not matter', () => {
    const a = [100, 200, 300]
    const b = [110, 190, 310]
    expect(service.mae(a, b)).toBeCloseTo(service.mae(b, a), 10)
  })

  it('MAE: known values', () => {
    expect(service.mae([100, 200], [120, 180])).toBeCloseTo(20, 5)
  })

  it('RMSE: should be ≥ MAE for any set of predictions', () => {
    const actual = [100, 200, 300, 150, 250]
    const predicted = [110, 180, 320, 160, 230]
    expect(service.rmse(actual, predicted)).toBeGreaterThanOrEqual(service.mae(actual, predicted))
  })

  it('RMSE: should penalize large errors more than MAE', () => {
    const actual = [100, 100, 100, 100]
    const small = [110, 110, 110, 110]
    const large = [200, 100, 100, 100]
    expect(service.rmse(actual, large) / service.rmse(actual, small)).toBeGreaterThan(
      service.mae(actual, large) / service.mae(actual, small),
    )
  })

  it('MAPE: should return 0 for perfect predictions', () => {
    const values = [100, 200, 300]
    expect(service.mape(values, values)).toBe(0)
  })

  it('MAPE: known value — 10% uniform error', () => {
    expect(service.mape([100, 200, 300], [110, 220, 330])).toBeCloseTo(10, 1)
  })

  it('MAPE: should skip zero actual values without throwing', () => {
    expect(() => service.mape([100, 0, 200], [110, 500, 210])).not.toThrow()
  })

  it('R²: should return 1.0 for perfect predictions', () => {
    const values = [100, 200, 300, 400, 500]
    expect(service.r2(values, values)).toBeCloseTo(1.0, 5)
  })

  it('R²: should return ≤ 0 when model is worse than mean prediction', () => {
    expect(service.r2([100, 200, 300, 400, 500], [500, 400, 300, 200, 100])).toBeLessThanOrEqual(0)
  })

  it('R²: should be between 0 and 1 for reasonable predictions', () => {
    const r = service.r2([100, 120, 110, 130, 140, 135, 150], [105, 115, 112, 128, 142, 133, 148])
    expect(r).toBeGreaterThan(0)
    expect(r).toBeLessThanOrEqual(1)
  })

  it('evaluate() should return all four metrics as numbers', () => {
    const metrics = service.evaluate(generateTourismLikeSeries(36), (train) => Array(12).fill(train[train.length - 1]))
    expect(typeof metrics.mae).toBe('number')
    expect(typeof metrics.rmse).toBe('number')
    expect(typeof metrics.mape).toBe('number')
    expect(typeof metrics.r2).toBe('number')
    expect(Number.isNaN(metrics.mape)).toBe(false)
  })
})
