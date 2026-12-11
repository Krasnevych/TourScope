import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import {
  HolidaySnapshotEntity,
  MacroSnapshotEntity,
  RegionEntity,
  TouristRecordEntity,
  TrendsSnapshotEntity,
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

interface TourismDbPoint {
  arrivals: number
  nights: number | null
  foreigners: number | null
}

interface TourismProfile {
  base: number
  seasonal: number[]
  trendRate: number
  postWarBase: number
  postWarRecovery: number
  trendInterestBase: number
}

@Injectable()
export class RegionsService implements OnModuleInit {
  private readonly logger = new Logger(RegionsService.name)
  private readonly cache = new Map<string, CacheEntry<unknown>>()
  private readonly defaultFrom: YearMonth = { year: 2015, month: 1 }
  private readonly defaultTo: YearMonth = { year: 2024, month: 12 }
  private readonly seedSource = 'seed:v2'

  // In-memory lookup tables populated from DB; keys: 'regionCode:year:month'
  private dbTourism = new Map<string, TourismDbPoint>()
  // keys: 'regionCode:year:month'
  private dbTrends = new Map<string, TrendsPoint[]>()
  // keys: 'regionCode:year:month'
  private dbWeather = new Map<string, WeatherPoint>()
  // key: 'year:month'
  private dbMacroUahUsd = new Map<string, number>()
  // key: 'year:month'
  private dbHolidayMonths = new Set<string>()

  constructor(
    @InjectRepository(RegionEntity)
    private readonly regionRepo: Repository<RegionEntity>,
    @InjectRepository(TouristRecordEntity)
    private readonly touristRepo: Repository<TouristRecordEntity>,
    @InjectRepository(TrendsSnapshotEntity)
    private readonly trendsRepo: Repository<TrendsSnapshotEntity>,
    @InjectRepository(WeatherSnapshotEntity)
    private readonly weatherRepo: Repository<WeatherSnapshotEntity>,
    @InjectRepository(MacroSnapshotEntity)
    private readonly macroRepo: Repository<MacroSnapshotEntity>,
    @InjectRepository(HolidaySnapshotEntity)
    private readonly holidayRepo: Repository<HolidaySnapshotEntity>,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.ensureSeedData()
    await Promise.all([
      this.reloadTourismFromDb(),
      this.reloadTrendsFromDb(),
      this.reloadWeatherFromDb(),
      this.reloadMacroFromDb(),
      this.reloadHolidaysFromDb(),
    ])
    this.logger.log(
      `DB data loaded — tourism=${this.dbTourism.size} trends=${this.dbTrends.size} weather=${this.dbWeather.size} macro=${this.dbMacroUahUsd.size} holidays=${this.dbHolidayMonths.size}`,
    )
  }

  async reloadTourismFromDb(): Promise<void> {
    const rows = await this.touristRepo.find()
    const next = new Map<string, TourismDbPoint>()
    for (const row of rows) {
      const d = new Date(row.date)
      const year = d.getUTCFullYear()
      const month = d.getUTCMonth() + 1
      next.set(`${row.regionCode}:${year}:${month}`, {
        arrivals: row.arrivals,
        nights: row.nights,
        foreigners: row.foreigners,
      })
    }
    this.dbTourism = next
  }

  async reloadTrendsFromDb(): Promise<void> {
    const rows = await this.trendsRepo.find({ where: { metric: 'tourism-demand' } })
    const next = new Map<string, TrendsPoint[]>()
    for (const row of rows) {
      const d = new Date(row.snapshotDate)
      const year = d.getUTCFullYear()
      const month = d.getUTCMonth() + 1
      const rawPoints = Array.isArray(row.jsonData.points) ? row.jsonData.points : []
      const points = rawPoints
        .map((point) => this.toTrendsPoint(point, year, month))
        .filter((point): point is TrendsPoint => point !== null)
      if (points.length > 0) {
        next.set(`${row.regionCode}:${year}:${month}`, points)
      }
    }
    this.dbTrends = next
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
        avgTempC: row.tempAvg ?? ((row.tempMin ?? 0) + (row.tempMax ?? 0)) / 2,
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
    const currentYear = new Date().getFullYear()
    const latestTrainingYear = this.defaultTo.year
    const latest = this.getMetric(
      'lviv',
      'arrivals',
      `${latestTrainingYear}-01`,
      `${latestTrainingYear}-12`,
    ).data
    const totalArrivals = latest.reduce((sum, point) => sum + (point.value ?? 0), 0)
    return {
      regions: OBLASTS.length,
      latestYear: currentYear,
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

    const dbPoint = this.dbTourism.get(`${regionId}:${year}:${month}`)
    if (dbPoint) {
      const value =
        metric === 'nights'
          ? dbPoint.nights
          : metric === 'foreigners'
            ? dbPoint.foreigners
            : dbPoint.arrivals
      return { year, month, value: value ?? null, isMartialLawGap: false }
    }

    const regionIndex = OBLASTS.findIndex((region) => region.id === regionId)
    const value = this.syntheticTourismValue(regionIndex, regionId, year, month)
    const metricMultiplier = metric === 'nights' ? 2.55 : metric === 'foreigners' ? 0.18 : 1
    return { year, month, value: Math.round(value * metricMultiplier), isMartialLawGap: false }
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
      realUahUsd ?? Number((22 + monthsSince2015 * 0.13 + (year >= 2022 ? 8 : 0)).toFixed(2))

    return { year, month, uahUsd, cpiIndex }
  }

  private trendsPoints(regionId: string, year: number, month: number): TrendsPoint[] {
    const dbPoints = this.dbTrends.get(`${regionId}:${year}:${month}`)
    if (dbPoints) return dbPoints

    return this.syntheticTrendPoints(regionId, year, month)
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

  private async ensureSeedData(): Promise<void> {
    await this.ensureRegionRows()

    const [tourismCount, currentSeedCount, trendsCount, currentTrendSeed] = await Promise.all([
      this.touristRepo.count(),
      this.touristRepo.count({ where: { source: this.seedSource } }),
      this.trendsRepo.count({ where: { metric: 'tourism-demand' } }),
      this.trendsRepo.findOne({ where: { metric: 'tourism-demand' } }),
    ])

    if (tourismCount === 0) {
      await this.seedTourismRows()
    } else if (currentSeedCount === 0) {
      await this.touristRepo.delete({ source: 'seed' })
      if ((await this.touristRepo.count()) === 0) {
        await this.seedTourismRows()
      }
    }
    if (trendsCount === 0) {
      await this.seedTrendRows()
    } else if (currentTrendSeed?.jsonData.source !== this.seedSource) {
      await this.trendsRepo.delete({ metric: 'tourism-demand' })
      await this.seedTrendRows()
    }
  }

  private async ensureRegionRows(): Promise<void> {
    for (const [index, region] of OBLASTS.entries()) {
      await this.regionRepo.upsert(
        {
          id: region.id,
          code: region.id,
          name: region.nameEn,
          nameUk: region.nameUk,
          area: this.syntheticArea(index),
          population: this.syntheticPopulation(index),
        },
        { conflictPaths: ['id'], skipUpdateIfNoValuesChanged: true },
      )
    }
  }

  private async seedTourismRows(): Promise<void> {
    const rows: TouristRecordEntity[] = []
    for (const [regionIndex, region] of OBLASTS.entries()) {
      for (const date of monthsBetween(this.defaultFrom, this.defaultTo)) {
        if (isMartialLawGapMonth(date.year, date.month)) continue
        const arrivals = this.syntheticTourismValue(regionIndex, region.id, date.year, date.month)
        rows.push(
          this.touristRepo.create({
            regionCode: region.id,
            date: new Date(Date.UTC(date.year, date.month - 1, 1)),
            arrivals,
            nights: Math.round(arrivals * 2.55),
            foreigners: Math.round(arrivals * 0.18),
            revenue: null,
            source: this.seedSource,
          }),
        )
      }
    }
    await this.touristRepo.save(rows, { chunk: 500 })
    this.logger.log(`Seeded ${rows.length} tourism rows into tourist_records`)
  }

  private async seedTrendRows(): Promise<void> {
    const rows: TrendsSnapshotEntity[] = []
    for (const region of OBLASTS) {
      for (const date of monthsBetween(this.defaultFrom, this.defaultTo)) {
        rows.push(
          this.trendsRepo.create({
            regionCode: region.id,
            metric: 'tourism-demand',
            snapshotDate: new Date(Date.UTC(date.year, date.month - 1, 1)),
            jsonData: {
              points: this.syntheticTrendPoints(region.id, date.year, date.month),
              source: this.seedSource,
            },
          }),
        )
      }
    }
    await this.trendsRepo.save(rows, { chunk: 500 })
    this.logger.log(`Seeded ${rows.length} tourism trend rows into trends_snapshots`)
  }

  private syntheticTourismValue(
    regionIndex: number,
    regionId: string,
    year: number,
    month: number,
  ): number {
    const profile = this.tourismProfile(regionIndex, regionId)
    const yearsSince2015 = year - 2015
    const longRunTrend = 1 + yearsSince2015 * profile.trendRate
    const postWarAdjustment =
      year >= 2023
        ? profile.postWarBase + Math.min(0.28, (year - 2023) * profile.postWarRecovery)
        : 1
    const localCycle = 1 + Math.sin((year - 2015) * 0.87 + regionIndex * 0.61) * 0.025
    return Math.round(
      profile.base * profile.seasonal[month - 1] * longRunTrend * postWarAdjustment * localCycle,
    )
  }

  private syntheticTrendPoints(regionId: string, year: number, month: number): TrendsPoint[] {
    const regionIndex = OBLASTS.findIndex((region) => region.id === regionId)
    const profile = this.tourismProfile(regionIndex, regionId)
    const seasonal = profile.seasonal[month - 1]
    const base = profile.trendInterestBase + (year - 2015) * 0.45
    return [0, 1, 2, 3].map((week) => ({
      year,
      month,
      weekStart: new Date(Date.UTC(year, month - 1, 1 + week * 7)).toISOString(),
      value: Math.max(0, Math.min(100, Math.round(base * (0.72 + seasonal * 0.36) + week * 1.5))),
    }))
  }

  private tourismProfile(regionIndex: number, regionId: string): TourismProfile {
    const safeIndex = Math.max(0, regionIndex)
    const base =
      7800 +
      (safeIndex + 1) * 570 +
      (regionId === 'lviv' ? 8000 : 0) +
      (regionId === 'kyiv-city' ? 10000 : 0)
    const coastal = new Set(['odesa', 'mykolaiv', 'kherson'])
    const carpathian = new Set(['zakarpattia', 'ivano-frankivsk', 'lviv', 'chernivtsi'])
    const urbanBusiness = new Set(['kyiv-city', 'kyiv-oblast', 'dnipro', 'kharkiv'])
    const frontLine = new Set(['donetsk', 'luhansk', 'kharkiv', 'kherson', 'zaporizhzhia'])
    const westernRecovery = new Set([
      'lviv',
      'zakarpattia',
      'ivano-frankivsk',
      'chernivtsi',
      'ternopil',
      'rivne',
      'volyn',
    ])
    const baseSeasonal = [0.74, 0.78, 0.88, 0.96, 1.1, 1.27, 1.45, 1.42, 1.16, 1.02, 0.9, 0.82]
    const rawSeasonal = baseSeasonal.map((value, index) => {
      const month = index + 1
      let shaped = value
      if (coastal.has(regionId)) {
        shaped *= [6, 7, 8, 9].includes(month) ? 1.16 : [1, 2, 11, 12].includes(month) ? 0.9 : 0.98
      }
      if (carpathian.has(regionId)) {
        shaped *= [1, 2, 12].includes(month) ? 1.18 : [7, 8].includes(month) ? 1.08 : 0.98
      }
      if (urbanBusiness.has(regionId)) {
        shaped = 1 + (shaped - 1) * 0.62
        shaped *= [3, 4, 10, 11].includes(month) ? 1.06 : 1
      }
      if (frontLine.has(regionId)) {
        shaped *= [6, 7, 8].includes(month) ? 0.92 : [4, 5, 9].includes(month) ? 1.04 : 1
      }
      const localTexture = 1 + Math.sin((safeIndex + 2) * (month + 1) * 1.137) * 0.045
      return shaped * localTexture
    })
    const seasonal = this.normalizeSeasonality(rawSeasonal)
    const trendRate =
      0.038 +
      (safeIndex % 5) * 0.004 +
      (westernRecovery.has(regionId) ? 0.01 : 0) -
      (frontLine.has(regionId) ? 0.012 : 0)

    return {
      base,
      seasonal,
      trendRate,
      postWarBase: frontLine.has(regionId) ? 0.58 : westernRecovery.has(regionId) ? 0.88 : 0.76,
      postWarRecovery: frontLine.has(regionId)
        ? 0.045
        : westernRecovery.has(regionId)
          ? 0.075
          : 0.06,
      trendInterestBase: 34 + (safeIndex % 7) * 4 + (westernRecovery.has(regionId) ? 8 : 0),
    }
  }

  private normalizeSeasonality(values: number[]): number[] {
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length
    return values.map((value) => value / mean)
  }

  private toTrendsPoint(
    value: unknown,
    fallbackYear: number,
    fallbackMonth: number,
  ): TrendsPoint | null {
    if (typeof value !== 'object' || value === null) return null
    const point = value as Partial<TrendsPoint>
    if (!Number.isFinite(point.value)) return null
    return {
      year: Number.isFinite(point.year) ? Number(point.year) : fallbackYear,
      month: Number.isFinite(point.month) ? Number(point.month) : fallbackMonth,
      weekStart:
        typeof point.weekStart === 'string'
          ? point.weekStart
          : new Date(Date.UTC(fallbackYear, fallbackMonth - 1, 1)).toISOString(),
      value: Number(point.value),
    }
  }

  private syntheticArea(index: number): number {
    return 8000 + index * 650
  }

  private syntheticPopulation(index: number): number {
    return 900_000 + index * 45_000
  }
}
