import { Injectable, Logger } from '@nestjs/common'
import axios from 'axios'

export interface MonthlyRate {
  year: number
  month: number
  uahUsd: number
}

interface NbuRateRecord {
  r030: number
  txt: string
  rate: number
  cc: string
  exchangedate: string
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

@Injectable()
export class NbuFetcher {
  private readonly logger = new Logger(NbuFetcher.name)
  private readonly baseUrl =
    'https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange'

  async fetchHistoricalRates(startYear = 2015, endYear = new Date().getFullYear()): Promise<MonthlyRate[]> {
    const results: MonthlyRate[] = []
    const now = new Date()

    for (let year = startYear; year <= endYear; year++) {
      for (let month = 1; month <= 12; month++) {
        if (year > now.getFullYear()) break
        if (year === now.getFullYear() && month > now.getMonth() + 1) break

        // Use the 15th of the month — NBU returns the nearest business day's rate
        const dateStr = `${year}${String(month).padStart(2, '0')}15`
        try {
          const url = `${this.baseUrl}?valcode=USD&date=${dateStr}&json`
          const response = await axios.get<NbuRateRecord[]>(url, { timeout: 10_000 })
          if (response.data?.length > 0) {
            results.push({ year, month, uahUsd: response.data[0].rate })
          }
        } catch (err) {
          this.logger.warn(`NBU rate fetch failed for ${year}-${month}: ${(err as Error).message}`)
        }

        // Respect the public API — 250 ms between requests
        await sleep(250)
      }
    }

    return results
  }
}
