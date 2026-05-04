import { InterpolationService } from './interpolation.service'
import {
  buildSeries,
  buildSeriesWithGap,
  flatSeasonalIndices,
  getGapIndices,
  getIndex,
  mockSeasonalIndices,
} from './test-helpers'

describe('InterpolationService', () => {
  let service: InterpolationService

  beforeEach(() => {
    service = new InterpolationService()
  })

  describe('interpolateGap()', () => {
    it('should return unchanged array when no null values present', () => {
      const series = buildSeries(2018, 2020, () => 1000)
      const result = service.interpolateGap(series, flatSeasonalIndices())
      expect(result.every((value) => value !== null)).toBe(true)
      expect(result[0]).toBe(1000)
    })

    it('should fill 2021-2022 gap with non-null numbers', () => {
      const series = buildSeriesWithGap()
      const result = service.interpolateGap(series, mockSeasonalIndices())
      getGapIndices(series).forEach((index) => {
        expect(result[index]).not.toBeNull()
        expect(typeof result[index]).toBe('number')
        expect(result[index]).toBeGreaterThan(0)
      })
    })

    it('should never produce negative interpolated values', () => {
      const result = service.interpolateGap(buildSeriesWithGap(), mockSeasonalIndices())
      result.forEach((value) => expect(value).toBeGreaterThanOrEqual(0))
    })

    it('should preserve pre-gap and post-gap values exactly', () => {
      const series = buildSeriesWithGap()
      const result = service.interpolateGap(series, mockSeasonalIndices())
      series
        .filter((point) => !point.isMartialLawGap && point.value !== null)
        .forEach((point) => {
          const index = getIndex(series, point.year, point.month)
          expect(result[index]).toBeCloseTo(point.value!, 5)
        })
    })

    it('should apply seasonal pattern to interpolated months', () => {
      const series = buildSeriesWithGap({ dec2020: 500, jan2023: 600 })
      const result = service.interpolateGap(series, mockSeasonalIndices())
      const july2021 = result[getIndex(series, 2021, 7)]
      const jan2021 = result[getIndex(series, 2021, 1)]
      expect(july2021).toBeGreaterThan(jan2021)
    })

    it('should throw if series has no pre-gap anchor point', () => {
      expect(() => service.interpolateGap(buildSeriesWithGap({ startYear: 2021 }), mockSeasonalIndices())).toThrow(
        'Cannot interpolate: no pre-gap anchor',
      )
    })

    it('should throw if series has no post-gap anchor point', () => {
      expect(() => service.interpolateGap(buildSeriesWithGap({ endYear: 2022 }), mockSeasonalIndices())).toThrow(
        'Cannot interpolate: no post-gap anchor',
      )
    })
  })
})
