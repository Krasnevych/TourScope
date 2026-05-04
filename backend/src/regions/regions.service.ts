import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import {
  HolidaySnapshotEntity,
  MacroSnapshotEntity,
  WeatherSnapshotEntity,
} from '../database/entities'
import {
  addMonths,
  DateRangeEnvelope,
  monthsBetween,
  parseYearMonth,
  withGapEnvelope,
  YearMonth,
} from '../common/date-range'
import { isMartialLawGapMonth, OblastMeta, OBLASTS } from '../common/tourcast.constants'
import {
  HolidayRecordLike,
  MacroRecordLike,
  TimeSeriesPoint,
  TrendsRecordLike,
  WeatherRecordLike,
} from '../timeseries/timeseries.types'

export type TourismMetric = 'arrivals' | 'nights' | 'foreigners'

export interface WeatherPoint {
  year: number
  month: number
  avgTempC: number
  precipMm: number
}

export interface MacroPoint {
  year: number
  month: number
  uahUsd: number
  cpiIndex: number
}

export interface TrendsPoint {
  year: number
  month: number
  weekStart: string
  value: number
}

export type TourismMetricResponse = DateRangeEnvelope<TimeSeriesPoint[]>
export type WeatherResponse = DateRangeEnvelope<WeatherPoint[]>
export type MacroResponse = DateRangeEnvelope<MacroPoint[]>
export type TrendsResponse = DateRangeEnvelope<TrendsPoint[]>

export interface DashboardSummary {
  regions: number
  latestYear: number
  totalArrivals: number
  dataGapStart: string
  dataGapEnd: string
}

export interface FeatureInputs {
  guests: TimeSeriesPoint[]
  weather: WeatherRecordLike[]
  macro: MacroRecordLike[]
  trends: TrendsRecordLike[]
  holidays: HolidayRecordLike[]
}

interface CacheEntry<T> {
  expiresAt: number
  value: T
}

@Injectable()
export class RegionsService implements OnModuleInit {
  private readonly logger = new Logger(RegionsService.name)
  private readonly cache = new Map<string, CacheEntry<unknown>>()
  private readonly defaultFrom: YearMonth = { year: 2015, month: 1 }
  private readonly defaultTo: YearMonth = { year: 2025, month: 12 }

  // In-memory lookup tables populated from DB; keys: 'regionCode:year:month'
  private dbWeather = new Map<string, WeatherPoint>()
  // key: 'year:month'
  private dbMacroUahUsd = new Map<string, number>()
  // key: 'year:month'
  private dbHolidayMonths = new Set<string>()

  constructor(
    @InjectRepository(WeatherSnapshotEntity)
    private readonly weatherRepo: Repository<WeatherSnapshotEntity>,
    @InjectRepository(MacroSnapshotEntity)
    private readonly macroRepo: Repository<MacroSnapshotEntity>,
    @InjectRepository(HolidaySnapshotEntity)
    private readonly holidayRepo: Repository<HolidaySnapshotEntity>,
  ) {}

  async onModuleInit(): Promise<void> {
    await Promise.all([
      this.reloadWeatherFromDb(),
      this.reloadMacroFromDb(),
      this.reloadHolidaysFromDb(),
    ])
    this.logger.log(
      `DB data loaded — weather=${this.dbWeather.size} macro=${this.dbMacroUahUsd.size} holidays=${this.dbHolidayMonths.size}`,
    )
  }

  async reloadWeatherFromDb(): Promise<void> {
    const rows = await this.weatherRepo.find()
    const next = new Map<string, WeatherPoint>()
    for (const row of rows) {
      if (row.tempAvg === null && row.precipitation === null) continue
      const d = new Date(row.date)
      const year = d.getUTCFullYear()
      const month = d.getUTCMonth() + 1
      next.set(`${row.regionCode}:${year}:${month}`, {
        year,
        month,
        avgTempC: row.tempAvg ?? (((row.tempMin ?? 0) + (row.tempMax ?? 0)) / 2),
        precipMm: row.precipitation ?? 0,
      })
    }
    this.dbWeather = next
  }

  async reloadMacroFromDb(): Promise<void> {
    const rows = await this.macroRepo.find({ where: { indicator: 'UAH_USD' } })
    const next = new Map<string, number>()
    for (const row of rows) {
      const d = new Date(row.date)
      const year = d.getUTCFullYear()
      const month = d.getUTCMonth() + 1
      next.set(`${year}:${month}`, row.value)
    }
    this.dbMacroUahUsd = next
  }

  async reloadHolidaysFromDb(): Promise<void> {
    const rows = await this.holidayRepo.find({ where: { isPublicHolidayMonth: true } })
    const next = new Set<string>()
    for (const row of rows) {
      next.add(`${row.year}:${row.month}`)
    }
    this.dbHolidayMonths = next
  }

  findAll(): OblastMeta[] {
    return OBLASTS
  }

  findOne(id: string): OblastMeta {
    const region = OBLASTS.find((item) => item.id === id)
    if (!region) throw new NotFoundException(`Region ${id} not found`)
    return region
  }

  getMetric(id: string, metric: TourismMetric, from?: string, to?: string): TourismMetricResponse {
    this.findOne(id)
    const range = this.range(from, to)
    const cacheKey = `region:${id}:${metric}:${from ?? 'default'}:${to ?? 'default'}`
    const cached = this.getCached<TourismMetricResponse>(cacheKey)
    if (cached) return cached

    const data = monthsBetween(range.from, range.to).map((date) =>
      this.tourismPoint(id, date.year, date.month, metric),
    )
    const response = withGapEnvelope(data, range.from, range.to)
    this.setCached(cacheKey, response)
    return response
  }

  getRawTrainingSeries(id: string): TimeSeriesPoint[] {
    this.findOne(id)
    return monthsBetween(this.defaultFrom, this.defaultTo).map((date) =>
      this.tourismPoint(id, date.year, date.month, 'arrivals'),
    )
  }

  getWeather(id: string, from?: string, to?: string): WeatherResponse {
    const region = this.findOne(id)
    const range = this.range(from, to)
    const data = monthsBetween(range.from, range.to).map((date) =>
      this.weatherPoint(region, date.year, date.month),
    )
    return withGapEnvelope(data, range.from, range.to)
  }

  getMacro(_id: string, from?: string, to?: string): MacroResponse {
    const range = this.range(from, to)
    const data = monthsBetween(range.from, range.to).map((date) =>
      this.macroPoint(date.year, date.month),
    )
    return withGapEnvelope(data, range.from, range.to)
  }

  getTrends(id: string, from?: string, to?: string): TrendsResponse {
    this.findOne(id)
    const range = this.range(from, to)
    const data = monthsBetween(range.from, range.to).flatMap((date) =>
      this.trendsPoints(id, date.year, date.month),
    )
    return withGapEnvelope(data, range.from, range.to)
  }

  compare(ids: string, from?: string, to?: string): Record<string, TimeSeriesPoint[]> {
    return ids
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean)
      .reduce<Record<string, TimeSeriesPoint[]>>((accumulator, id) => {
        accumulator[id] = this.getMetric(id, 'arrivals', from, to).data
        return accumulator
      }, {})
  }

  summary(): DashboardSummary {
    const latest = this.getMetric('lviv', 'arrivals', '2025-01', '2025-12').data
    const totalArrivals = latest.reduce((sum, point) => sum + (point.value ?? 0), 0)
    return {
      regions: OBLASTS.length,
      latestYear: 2025,
      totalArrivals,
      dataGapStart: '2021-01',
      dataGapEnd: '2022-12',
    }
  }

  buildFeatureInputs(id: string): FeatureInputs {
    const region = this.findOne(id)
    const months = monthsBetween(this.defaultFrom, this.defaultTo)
    return {
      guests: this.getRawTrainingSeries(id),
      weather: months.map((date) => this.weatherPoint(region, date.year, date.month)),
      macro: months.map((date) => this.macroPoint(date.year, date.month)),
      trends: months.flatMap((date) =>
        this.trendsPoints(id, date.year, date.month).map((point) => ({
          year: point.year,
          month: point.month,
          value: point.value,
        })),
      ),
      holidays: months.map((date) => ({
        year: date.year,
        month: date.month,
        isPublic: this.isHolidayMonth(date.year, date.month),
      })),
    }
  }

  invalidateCache(): void {
    this.cache.clear()
  }

  nextMonthAfterTraining(): YearMonth {
    return addMonths(this.defaultTo, 1)
  }

  private isHolidayMonth(year: number, month: number): boolean {
    if (this.dbHolidayMonths.size > 0) {
      return this.dbHolidayMonths.has(`${year}:${month}`)
    }
    // Fallback: well-known Ukrainian public holiday months
    return [1, 3, 4, 5, 6, 8, 12].includes(month)
  }

  private tourismPoint(
    regionId: string,
    year: number,
    month: number,
    metric: TourismMetric,
  ): TimeSeriesPoint {
    if (isMartialLawGapMonth(year, month)) {
      return { year, month, value: null, isMartialLawGap: true }
    }

    const base = this.regionBase(regionId)
    const yearsSince2015 = year - 2015
    const trend = base + yearsSince2015 * base * 0.055
    const seasonal = [0.74, 0.78, 0.88, 0.96, 1.1, 1.27, 1.45, 1.42, 1.16, 1.02, 0.9, 0.82][
      month - 1
    ]
    const postWarAdjustment = year >= 2023 ? 0.78 + Math.min(0.24, (year - 2023) * 0.08) : 1
    const metricMultiplier = metric === 'nights' ? 2.55 : metric === 'foreigners' ? 0.18 : 1
    const value = Math.round(trend * seasonal * postWarAdjustment * metricMultiplier)
    return { year, month, value, isMartialLawGap: false }
  }

  private weatherPoint(region: OblastMeta, year: number, month: number): WeatherPoint {
    const dbKey = `${region.id}:${year}:${month}`
    if (this.dbWeather.has(dbKey)) {
      return this.dbWeather.get(dbKey)!
    }
    // Synthetic fallback
    const seasonalTemp = [-3, -1, 4, 11, 17, 21, 24, 23, 18, 11, 5, 0][month - 1]
    const longitudeEffect = (region.longitude - 30) * 0.08
    const precipSeasonal = [38, 34, 42, 50, 67, 82, 74, 62, 51, 45, 43, 41][month - 1]
    return {
      year,
      month,
      avgTempC: Number((seasonalTemp - longitudeEffect + (year - 2015) * 0.03).toFixed(1)),
      precipMm: Number((precipSeasonal * (1 + ((region.latitude % 3) - 1) * 0.04)).toFixed(1)),
    }
  }

  private macroPoint(year: number, month: number): MacroPoint {
    const uahUsdKey = `${year}:${month}`
    const realUahUsd = this.dbMacroUahUsd.get(uahUsdKey)

    const monthsSince2015 = (year - 2015) * 12 + month - 1
    // CPI remains synthetic (no public JSON API available for monthly Ukraine CPI)
    const cpiIndex = Number((100 + monthsSince2015 * 0.35 + (year >= 2022 ? 12 : 0)).toFixed(2))

    const uahUsd =
      realUahUsd ??
      Number((22 + monthsSince2015 * 0.13 + (year >= 2022 ? 8 : 0)).toFixed(2))

    return { year, month, uahUsd, cpiIndex }
  }

  private trendsPoints(regionId: string, year: number, month: number): TrendsPoint[] {
    const base = 35 + (this.regionBase(regionId) % 30)
    const seasonal = [0.72, 0.75, 0.84, 0.92, 1.05, 1.24, 1.38, 1.34, 1.08, 0.98, 0.86, 0.8][
      month - 1
    ]
    return [0, 1, 2, 3].map((week) => ({
      year,
      month,
      weekStart: new Date(Date.UTC(year, month - 1, 1 + week * 7)).toISOString(),
      value: Math.max(0, Math.min(100, Math.round(base * seasonal + week))),
    }))
  }

  private range(from?: string, to?: string): { from: YearMonth; to: YearMonth } {
    return {
      from: parseYearMonth(from, this.defaultFrom),
      to: parseYearMonth(to, this.defaultTo),
    }
  }

  private regionBase(regionId: string): number {
    const index = OBLASTS.findIndex((region) => region.id === regionId)
    return (
      7800 +
      (index + 1) * 570 +
      (regionId === 'lviv' ? 8000 : 0) +
      (regionId === 'kyiv-city' ? 10000 : 0)
    )
  }

  private getCached<T>(key: string): T | null {
    const cached = this.cache.get(key)
    if (!cached || cached.expiresAt < Date.now()) return null
    return cached.value as T
  }

  private setCached(key: string, value: unknown): void {
    this.cache.set(key, { value, expiresAt: Date.now() + 24 * 60 * 60 * 1000 })
  }
}
