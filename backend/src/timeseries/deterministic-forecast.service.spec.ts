import { DeterministicForecastService } from './deterministic-forecast.service'
import { generateTourismLikeSeries } from './test-helpers'

describe('DeterministicForecastService', () => {
  let service: DeterministicForecastService

  beforeEach(() => {
    service = new DeterministicForecastService()
  })

  it('returns ensemble forecasts with optional diagnostics', () => {
    const result = service.forecast(generateTourismLikeSeries(96), 12)

    expect(result.engineVersion).toBe('2.0')
    expect(result.points).toHaveLength(12)
    expect(result.modelForecasts.olsFourier).toHaveLength(12)
    expect(result.modelForecasts.dampedHW).toHaveLength(12)
    expect(result.modelForecasts.robustSTL).toHaveLength(12)
    expect(result.decomposition.forecastAttribution).toHaveLength(12)
  })

  it('keeps point forecasts inside prediction intervals', () => {
    const result = service.forecast(generateTourismLikeSeries(96), 12)

    result.points.forEach((point) => {
      expect(point.point).toBeGreaterThanOrEqual(point.ci80Lo)
      expect(point.point).toBeLessThanOrEqual(point.ci80Hi)
      expect(point.point).toBeGreaterThanOrEqual(point.ci95Lo)
      expect(point.point).toBeLessThanOrEqual(point.ci95Hi)
      expect(point.ci95Hi - point.ci95Lo).toBeGreaterThanOrEqual(point.ci80Hi - point.ci80Lo)
    })
  })

  it('uses deterministic fallbacks for short series', () => {
    const result = service.forecast(generateTourismLikeSeries(18), 6)

    expect(result.points).toHaveLength(6)
    expect(result.breakPoints).toHaveLength(0)
    result.points.forEach((point) => expect(point.point).toBeGreaterThanOrEqual(0))
  })
})
