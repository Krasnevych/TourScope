import { Injectable } from '@nestjs/common'
import {
  HolidayRecordLike,
  MacroRecordLike,
  TimeSeriesPoint,
  TrendsRecordLike,
  WeatherRecordLike,
} from './timeseries.types'

@Injectable()
export class FeatureService {
  readonly featureNames = [
    'lag1',
    'lag3',
    'lag6',
    'lag12',
    'rolling3Avg',
    'rolling6Avg',
    'uahUsd',
    'cpiIndex',
    'trendsIndex',
    'avgTempC',
    'precipMm',
    'monthSin',
    'monthCos',
    'isHolidayMonth',
  ]

  buildFeatureMatrix(
    guests: TimeSeriesPoint[],
    weather: WeatherRecordLike[],
    macro: MacroRecordLike[],
    trends: TrendsRecordLike[],
    holidays: HolidayRecordLike[],
  ): { X: number[][]; y: number[]; featureNames: string[] } {
    const values = guests.map((point) => point.value ?? 0)
    const rows: number[][] = []
    const y: number[] = []
    const weatherByMonth = this.mapByMonth(weather)
    const macroByMonth = this.mapByMonth(macro)
    const trendsByMonth = this.groupTrends(trends)
    const holidaysByMonth = new Set(holidays.filter((holiday) => holiday.isPublic !== false).map((holiday) => this.key(holiday.year, holiday.month)))

    for (let index = 12; index < guests.length; index += 1) {
      const point = guests[index]
      const key = this.key(point.year, point.month)
      const weatherPoint = weatherByMonth.get(key)
      const macroPoint = macroByMonth.get(key)
      rows.push([
        values[index - 1],
        values[index - 3],
        values[index - 6],
        values[index - 12],
        this.mean(values.slice(index - 3, index)),
        this.mean(values.slice(index - 6, index)),
        macroPoint?.uahUsd ?? 0,
        macroPoint?.cpiIndex ?? 0,
        trendsByMonth.get(key) ?? 0,
        weatherPoint?.avgTempC ?? 0,
        weatherPoint?.precipMm ?? 0,
        Math.sin((2 * Math.PI * point.month) / 12),
        Math.cos((2 * Math.PI * point.month) / 12),
        holidaysByMonth.has(key) ? 1 : 0,
      ])
      y.push(values[index])
    }

    return { X: this.normalizeColumns(rows), y, featureNames: this.featureNames }
  }

  normalizeColumns(rows: number[][]): number[][] {
    if (rows.length === 0) return []
    const columns = rows[0].length
    const mins = Array(columns).fill(Number.POSITIVE_INFINITY) as number[]
    const maxes = Array(columns).fill(Number.NEGATIVE_INFINITY) as number[]

    rows.forEach((row) => {
      row.forEach((value, index) => {
        mins[index] = Math.min(mins[index], value)
        maxes[index] = Math.max(maxes[index], value)
      })
    })

    return rows.map((row) =>
      row.map((value, index) => {
        const range = maxes[index] - mins[index]
        return range === 0 ? 0 : (value - mins[index]) / range
      }),
    )
  }

  private mapByMonth<T extends { year: number; month: number }>(rows: T[]): Map<string, T> {
    return new Map(rows.map((row) => [this.key(row.year, row.month), row]))
  }

  private groupTrends(rows: TrendsRecordLike[]): Map<string, number> {
    const grouped = new Map<string, number[]>()
    rows.forEach((row) => {
      const key = this.key(row.year, row.month)
      grouped.set(key, [...(grouped.get(key) ?? []), row.value])
    })
    return new Map(Array.from(grouped.entries()).map(([key, values]) => [key, this.mean(values)]))
  }

  private key(year: number, month: number): string {
    return `${year}-${month}`
  }

  private mean(values: number[]): number {
    if (values.length === 0) return 0
    return values.reduce((sum, value) => sum + value, 0) / values.length
  }
}
