import { GAP_NOTE, MARTIAL_LAW_GAP } from './tourcast.constants'

export interface YearMonth {
  year: number
  month: number
}

export interface DateRangeEnvelope<T> {
  data: T
  dataGapWarning: boolean
  gapNote: string | null
}

export function parseYearMonth(value: string | undefined, fallback: YearMonth): YearMonth {
  if (!value) return fallback
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value)
  if (!match) return fallback
  return { year: Number(match[1]), month: Number(match[2]) }
}

export function yearMonthToDate({ year, month }: YearMonth): Date {
  return new Date(Date.UTC(year, month - 1, 1))
}

export function compareYearMonth(a: YearMonth, b: YearMonth): number {
  return a.year === b.year ? a.month - b.month : a.year - b.year
}

export function addMonths({ year, month }: YearMonth, count: number): YearMonth {
  const zeroBased = year * 12 + month - 1 + count
  return {
    year: Math.floor(zeroBased / 12),
    month: (zeroBased % 12) + 1,
  }
}

export function monthsBetween(from: YearMonth, to: YearMonth): YearMonth[] {
  const months: YearMonth[] = []
  let cursor = from
  while (compareYearMonth(cursor, to) <= 0) {
    months.push(cursor)
    cursor = addMonths(cursor, 1)
  }
  return months
}

export function overlapsMartialLawGap(from: YearMonth, to: YearMonth): boolean {
  const fromDate = yearMonthToDate(from)
  const toDate = new Date(Date.UTC(to.year, to.month, 28))
  return fromDate <= MARTIAL_LAW_GAP.end && toDate >= MARTIAL_LAW_GAP.start
}

export function withGapEnvelope<T>(data: T, from: YearMonth, to: YearMonth): DateRangeEnvelope<T> {
  const dataGapWarning = overlapsMartialLawGap(from, to)
  return {
    data,
    dataGapWarning,
    gapNote: dataGapWarning ? GAP_NOTE : null,
  }
}

export function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`
}
