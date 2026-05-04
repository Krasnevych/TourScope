import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { ScheduleModule } from '@nestjs/schedule'
import { BullModule } from '@nestjs/bullmq'
import { TypeOrmModule } from '@nestjs/typeorm'
import { AuthModule } from './auth/auth.module'
import { UsersModule } from './users/users.module'
import { AdminModule } from './admin/admin.module'
import {
  HolidaySnapshotEntity,
  MacroSnapshotEntity,
  RegionEntity,
  SavedReportEntity,
  TouristRecordEntity,
  TrendsSnapshotEntity,
  UserEntity,
  WeatherSnapshotEntity,
} from './database/entities'
import { ForecastModule } from './forecast/forecast.module'
import { IngestionModule } from './ingestion/ingestion.module'
import { PrismaModule } from './prisma/prisma.module'
import { RegionsModule } from './regions/regions.module'
import { ReportsModule } from './reports/reports.module'

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: () => ({
        type: 'postgres',
        url: process.env.DATABASE_URL || 'postgresql://flowtrip:flowtrip@localhost:5432/flowtrip',
        entities: [
          UserEntity,
          RegionEntity,
          TouristRecordEntity,
          TrendsSnapshotEntity,
          WeatherSnapshotEntity,
          MacroSnapshotEntity,
          HolidaySnapshotEntity,
          SavedReportEntity,
        ],
        synchronize: process.env.TYPEORM_SYNCHRONIZE !== 'false',
      }),
    }),
    PrismaModule,
    ScheduleModule.forRoot(),
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: () => {
        const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379'
        const url = new URL(redisUrl)
        return {
          connection: {
            host: url.hostname,
            port: parseInt(url.port || '6379', 10),
          },
        }
      },
    }),
    UsersModule,
    AuthModule,
    RegionsModule,
    ForecastModule,
    ReportsModule,
    AdminModule,
    IngestionModule,
  ],
})
export class AppModule {}
