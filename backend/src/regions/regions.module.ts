import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import {
  HolidaySnapshotEntity,
  MacroSnapshotEntity,
  RegionEntity,
  TouristRecordEntity,
  TrendsSnapshotEntity,
  WeatherSnapshotEntity,
} from '../database/entities'
import { AuthModule } from '../auth/auth.module'
import { DashboardController } from './dashboard.controller'
import { RegionsController } from './regions.controller'
import { RegionsService } from './regions.service'

@Module({
  imports: [
    AuthModule,
    TypeOrmModule.forFeature([
      RegionEntity,
      TouristRecordEntity,
      TrendsSnapshotEntity,
      WeatherSnapshotEntity,
      MacroSnapshotEntity,
      HolidaySnapshotEntity,
    ]),
  ],
  controllers: [RegionsController, DashboardController],
  providers: [RegionsService],
  exports: [RegionsService],
})
export class RegionsModule {}
