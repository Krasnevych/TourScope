import { Injectable, Logger } from '@nestjs/common'
import axios from 'axios'

export interface HolidayMonth {
  year: number
  month: number
}

interface NagerHoliday {
  date: string
  localName: string
  name: string
  countryCode: string
  fixed: boolean
  global: boolean
  types: string[]
}

@Injectable()
export class NagerDateFetcher {
  private readonly logger = new Logger(NagerDateFetcher.name)
  private readonly baseUrl = 'https://date.nager.at/api/v3/PublicHolidays'

  async fetchHolidayMonths(
    startYear = 2015,
    endYear = new Date().getFullYear() + 1,
  ): Promise<HolidayMonth[]> {
    const results: HolidayMonth[] = []

    for (let year = startYear; year <= endYear; year++) {
      try {
        const url = `${this.baseUrl}/${year}/UA`
        const response = await axios.get<NagerHoliday[]>(url, { timeout: 10_000 })
        const holidays = response.data.filter((h) => h.global)

        const months = new Set<number>()
        for (const holiday of holidays) {
          const month = new Date(holiday.date).getMonth() + 1
          months.add(month)
        }

        for (const month of months) {
          results.push({ year, month })
        }

        this.logger.debug(`Nager.Date: fetched ${months.size} holiday months for ${year}`)
      } catch (err) {
        this.logger.warn(`Nager.Date fetch failed for ${year}: ${(err as Error).message}`)
      }
    }

    return results
  }
}
