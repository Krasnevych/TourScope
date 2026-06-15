import { Injectable, Logger } from '@nestjs/common'

// google-trends-api is a JS-only package with no TypeScript types
// eslint-disable-next-line @typescript-eslint/no-require-imports
const googleTrends = require('google-trends-api') as {
  interestOverTime: (options: {
    keyword: string
    startTime?: Date
    endTime?: Date
    geo?: string
    hl?: string
  }) => Promise<string>
}

export interface WeeklyTrendsPoint {
  weekStart: string
  year: number
  month: number
  value: number
}

interface TrendsTimelineItem {
  time: string
  value: number[]
  hasData: boolean[]
}

interface TrendsApiResponse {
  default: {
    timelineData: TrendsTimelineItem[]
  }
}

@Injectable()
export class GoogleTrendsFetcher {
  private readonly logger = new Logger(GoogleTrendsFetcher.name)

  async fetchForKeyword(keyword: string, startYear = 2015): Promise<WeeklyTrendsPoint[]> {
    const startTime = new Date(`${startYear}-01-01`)
    const endTime = new Date()

    this.logger.debug(`Fetching Google Trends for keyword="${keyword}"`)

    const rawJson = await googleTrends.interestOverTime({
      keyword,
      startTime,
      endTime,
      geo: 'UA',
      hl: 'uk',
    })

    const parsed = JSON.parse(rawJson) as TrendsApiResponse
    const points: WeeklyTrendsPoint[] = []

    for (const item of parsed.default.timelineData) {
      if (!item.hasData[0]) continue
      const date = new Date(Number(item.time) * 1000)
      points.push({
        weekStart: date.toISOString(),
        year: date.getUTCFullYear(),
        month: date.getUTCMonth() + 1,
        value: item.value[0],
      })
    }

    return points
  }
}
