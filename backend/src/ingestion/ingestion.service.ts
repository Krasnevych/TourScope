import { BadRequestException, Injectable, Logger } from '@nestjs/common'
import { InjectQueue } from '@nestjs/bullmq'
import { Cron } from '@nestjs/schedule'
import { Queue } from 'bullmq'
import { OBLASTS } from '../common/tourcast.constants'

export type IngestionSource = 'derzhstat' | 'google-trends' | 'open-meteo' | 'nbu' | 'nager-date'

export interface QueuedIngestionJob {
  source: IngestionSource | 'retrain'
  status: 'PENDING'
  jobId: string | number | null
}

@Injectable()
export class IngestionService {
  private readonly logger = new Logger(IngestionService.name)
  private readonly sourceAliases: Record<string, IngestionSource> = {
    derzhstat: 'derzhstat',
    DERZHSTAT: 'derzhstat',
    google_trends: 'google-trends',
    googleTrends: 'google-trends',
    'google-trends': 'google-trends',
    GOOGLE_TRENDS: 'google-trends',
    open_meteo: 'open-meteo',
    openMeteo: 'open-meteo',
    'open-meteo': 'open-meteo',
    OPEN_METEO: 'open-meteo',
    nbu: 'nbu',
    NBU: 'nbu',
    nager_date: 'nager-date',
    nagerDate: 'nager-date',
    'nager-date': 'nager-date',
    NAGER_DATE: 'nager-date',
  }

  constructor(@InjectQueue('ingestion') private readonly queue: Queue) {}

  @Cron('0 2 * * *')
  async triggerNightlyIngestion(): Promise<void> {
    await this.enqueueSource('derzhstat')
    await this.enqueueSource('open-meteo')
    await this.enqueueSource('nbu')
    await this.enqueueSource('nager-date')
    for (const region of OBLASTS) {
      await this.enqueueSource('google-trends', region.id, OBLASTS.indexOf(region) * 60_000)
    }
    this.logger.log('Nightly ingestion jobs queued')
  }

  async enqueueSource(
    sourceInput: string,
    regionId?: string,
    delay = 0,
  ): Promise<QueuedIngestionJob> {
    const source = this.normalizeSource(sourceInput)
    const attempts = source === 'google-trends' || source === 'nager-date' ? 2 : 3
    const job = await this.queue.add(source, regionId ? { regionId } : {}, {
      attempts,
      delay,
      backoff: { type: 'fixed', delay: source === 'nager-date' ? 10_000 : 30_000 },
    })
    return { source, status: 'PENDING', jobId: job.id ?? null }
  }

  async enqueueRetrain(): Promise<QueuedIngestionJob> {
    const job = await this.queue.add('retrain', {}, { attempts: 1 })
    return { source: 'retrain', status: 'PENDING', jobId: job.id ?? null }
  }

  private normalizeSource(source: string): IngestionSource {
    const normalized = this.sourceAliases[source]
    if (!normalized) {
      throw new BadRequestException(`Unsupported ingestion source: ${source}`)
    }
    return normalized
  }
}
