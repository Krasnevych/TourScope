import { Module } from '@nestjs/common'
import { BullModule } from '@nestjs/bullmq'
import { TypeOrmModule } from '@nestjs/typeorm'
import {
  HolidaySnapshotEntity,
  MacroSnapshotEntity,
  TrendsSnapshotEntity,
  WeatherSnapshotEntity,
} from '../database/entities'
import { RegionsModule } from '../regions/regions.module'
import { IngestionService } from './ingestion.service'
import { IngestionProcessor } from './ingestion.processor'
import { OpenMeteoFetcher } from './fetchers/open-meteo.fetcher'
import { NbuFetcher } from './fetchers/nbu.fetcher'
import { NagerDateFetcher } from './fetchers/nager-date.fetcher'
import { GoogleTrendsFetcher } from './fetchers/google-trends.fetcher'

@Module({
  imports: [
    BullModule.registerQueue({ name: 'ingestion' }),
    TypeOrmModule.forFeature([
      WeatherSnapshotEntity,
      MacroSnapshotEntity,
      HolidaySnapshotEntity,
      TrendsSnapshotEntity,
    ]),
    RegionsModule,
  ],
  providers: [
    IngestionService,
    IngestionProcessor,
    OpenMeteoFetcher,
    NbuFetcher,
    NagerDateFetcher,
    GoogleTrendsFetcher,
  ],
  exports: [IngestionService],
})
export class IngestionModule {}
