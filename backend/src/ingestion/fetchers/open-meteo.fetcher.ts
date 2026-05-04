import { Injectable, Logger } from '@nestjs/common'
import axios from 'axios'

export interface MonthlyWeather {
  year: number
  month: number
  tempAvg: number
  precipMm: number
}

interface OpenMeteoResponse {
  monthly: {
    time: string[]
    temperature_2m_mean: (number | null)[]
    precipitation_sum: (number | null)[]
  }
}

@Injectable()
export class OpenMeteoFetcher {
  private readonly logger = new Logger(OpenMeteoFetcher.name)
  private readonly baseUrl = 'https://archive-api.open-meteo.com/v1/archive'

  async fetch(
    latitude: number,
    longitude: number,
    startYear = 2015,
    endYear = new Date().getFullYear(),
  ): Promise<MonthlyWeather[]> {
    const startDate = `${startYear}-01-01`
    // Open-Meteo archive has ~5-day lag; clamp to previous month
    const now = new Date()
    const endYearSafe = Math.min(endYear, now.getFullYear())
    const endMonth = endYearSafe < now.getFullYear() ? 12 : now.getMonth() // getMonth() = previous month (0-based)
    const endDate = endMonth === 0
      ? `${endYearSafe - 1}-12-31`
      : `${endYearSafe}-${String(endMonth).padStart(2, '0')}-28`

    const url =
      `${this.baseUrl}?latitude=${latitude}&longitude=${longitude}` +
      `&start_date=${startDate}&end_date=${endDate}` +
      `&monthly=temperature_2m_mean,precipitation_sum&timezone=Europe%2FKyiv`

    this.logger.debug(`Fetching Open-Meteo weather lat=${latitude} lon=${longitude}`)

    const response = await axios.get<OpenMeteoResponse>(url, { timeout: 30_000 })
    const { monthly } = response.data

    return monthly.time
      .map((timeStr, i) => {
        const [year, month] = timeStr.split('-').map(Number)
        const tempAvg = monthly.temperature_2m_mean[i]
        const precipMm = monthly.precipitation_sum[i]
        if (tempAvg === null || precipMm === null) return null
        return { year, month, tempAvg, precipMm }
      })
      .filter((point): point is MonthlyWeather => point !== null)
  }
}
