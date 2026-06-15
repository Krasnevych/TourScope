import { Logger } from '@nestjs/common'
import { Processor, WorkerHost } from '@nestjs/bullmq'
import { InjectRepository } from '@nestjs/typeorm'
import { Job } from 'bullmq'
import { Repository } from 'typeorm'
import {
  HolidaySnapshotEntity,
  MacroSnapshotEntity,
  TrendsSnapshotEntity,
  WeatherSnapshotEntity,
} from '../database/entities'
import { OBLASTS } from '../common/tourcast.constants'
import { RegionsService } from '../regions/regions.service'
import { OpenMeteoFetcher } from './fetchers/open-meteo.fetcher'
import { NbuFetcher } from './fetchers/nbu.fetcher'
import { NagerDateFetcher } from './fetchers/nager-date.fetcher'
import { GoogleTrendsFetcher, WeeklyTrendsPoint } from './fetchers/google-trends.fetcher'

@Processor('ingestion')
export class IngestionProcessor extends WorkerHost {
  private readonly logger = new Logger(IngestionProcessor.name)

  constructor(
    private readonly openMeteoFetcher: OpenMeteoFetcher,
    private readonly nbuFetcher: NbuFetcher,
    private readonly nagerDateFetcher: NagerDateFetcher,
    private readonly googleTrendsFetcher: GoogleTrendsFetcher,
    @InjectRepository(WeatherSnapshotEntity)
    private readonly weatherRepo: Repository<WeatherSnapshotEntity>,
    @InjectRepository(MacroSnapshotEntity)
    private readonly macroRepo: Repository<MacroSnapshotEntity>,
    @InjectRepository(HolidaySnapshotEntity)
    private readonly holidayRepo: Repository<HolidaySnapshotEntity>,
    @InjectRepository(TrendsSnapshotEntity)
    private readonly trendsRepo: Repository<TrendsSnapshotEntity>,
    private readonly regionsService: RegionsService,
  ) {
    super()
  }

  async process(job: Job): Promise<void> {
    this.logger.log(`Processing job: ${job.name} (id=${job.id})`)
    switch (job.name) {
      case 'open-meteo':
        await this.handleOpenMeteo(job.data?.regionId as string | undefined)
        break
      case 'nbu':
        await this.handleNbu()
        break
      case 'nager-date':
        await this.handleNagerDate()
        break
      case 'derzhstat':
        this.logger.log('Derzhstat ingestion skipped — no public API available')
        break
      case 'google-trends':
        await this.handleGoogleTrends(job.data?.regionId as string | undefined)
        break
      case 'retrain':
        this.regionsService.invalidateCache()
        this.logger.log('Forecast cache cleared for retraining')
        break
      default:
        this.logger.warn(`Unknown job name: ${job.name}`)
    }
  }

  private async handleOpenMeteo(regionId?: string): Promise<void> {
    const regions = regionId
      ? [OBLASTS.find((r) => r.id === regionId)].filter(Boolean)
      : OBLASTS

    let saved = 0
    for (const region of regions) {
      if (!region) continue
      try {
        const points = await this.openMeteoFetcher.fetch(region.latitude, region.longitude)

        for (const point of points) {
          const date = new Date(Date.UTC(point.year, point.month - 1, 1))
          await this.weatherRepo.upsert(
            {
              regionCode: region.id,
              date,
              tempAvg: point.tempAvg,
              precipitation: point.precipMm,
              tempMin: null,
              tempMax: null,
            },
            { conflictPaths: ['regionCode', 'date'], skipUpdateIfNoValuesChanged: true },
          )
          saved++
        }

        this.logger.log(`Open-Meteo: saved ${points.length} records for ${region.id}`)
      } catch (err) {
        this.logger.error(`Open-Meteo failed for ${region.id}: ${(err as Error).message}`)
      }
    }

    if (saved > 0) {
      await this.regionsService.reloadWeatherFromDb()
    }
  }

  private async handleNbu(): Promise<void> {
    try {
      const rates = await this.nbuFetcher.fetchHistoricalRates()

      for (const rate of rates) {
        const date = new Date(Date.UTC(rate.year, rate.month - 1, 1))
        await this.macroRepo.upsert(
          {
            indicator: 'UAH_USD',
            date,
            value: rate.uahUsd,
            unit: 'UAH',
            source: 'nbu',
          },
          { conflictPaths: ['indicator', 'date'], skipUpdateIfNoValuesChanged: true },
        )
      }

      this.logger.log(`NBU: saved ${rates.length} exchange rate records`)
      await this.regionsService.reloadMacroFromDb()
    } catch (err) {
      this.logger.error(`NBU ingestion failed: ${(err as Error).message}`)
    }
  }

  private async handleNagerDate(): Promise<void> {
    try {
      const holidayMonths = await this.nagerDateFetcher.fetchHolidayMonths()

      for (const hm of holidayMonths) {
        await this.holidayRepo.upsert(
          {
            id: `${hm.year}:${hm.month}`,
            year: hm.year,
            month: hm.month,
            isPublicHolidayMonth: true,
            source: 'nager-date',
          },
          { conflictPaths: ['year', 'month'], skipUpdateIfNoValuesChanged: true },
        )
      }

      this.logger.log(`Nager.Date: saved ${holidayMonths.length} holiday-month records`)
      await this.regionsService.reloadHolidaysFromDb()
    } catch (err) {
      this.logger.error(`Nager.Date ingestion failed: ${(err as Error).message}`)
    }
  }

  private async handleGoogleTrends(regionId?: string): Promise<void> {
    const regions = regionId
      ? [OBLASTS.find((r) => r.id === regionId)].filter(Boolean)
      : OBLASTS

    let totalSaved = 0
    for (const region of regions) {
      if (!region) continue
      try {
        const keyword = `${region.nameEn} tourism`
        const points = await this.googleTrendsFetcher.fetchForKeyword(keyword)

        if (points.length === 0) {
          this.logger.warn(`Google Trends: no data returned for ${region.id}`)
          continue
        }

        // Group weekly points by year-month
        const byMonth = new Map<string, WeeklyTrendsPoint[]>()
        for (const point of points) {
          const key = `${point.year}:${point.month}`
          byMonth.set(key, [...(byMonth.get(key) ?? []), point])
        }

        let regionSaved = 0
        for (const [key, monthPoints] of byMonth) {
          const [year, month] = key.split(':').map(Number)
          const snapshotDate = new Date(Date.UTC(year, month - 1, 1))

          const existing = await this.trendsRepo.findOne({
            where: { regionCode: region.id, metric: 'tourism-demand', snapshotDate },
          })

          const jsonData = { points: monthPoints, source: 'google-trends-api' }

          if (existing) {
            await this.trendsRepo.update(existing.id, { jsonData })
          } else {
            await this.trendsRepo.save(
              this.trendsRepo.create({
                regionCode: region.id,
                metric: 'tourism-demand',
                snapshotDate,
                jsonData,
              }),
            )
          }
          regionSaved++
        }

        totalSaved += regionSaved
        this.logger.log(`Google Trends: upserted ${regionSaved} month records for ${region.id}`)
      } catch (err) {
        this.logger.error(`Google Trends failed for ${region.id}: ${(err as Error).message}`)
      }
    }

    if (totalSaved > 0) {
      await this.regionsService.reloadTrendsFromDb()
      this.logger.log(`Google Trends: reloaded in-memory cache (${totalSaved} total records saved)`)
    }
  }
}
