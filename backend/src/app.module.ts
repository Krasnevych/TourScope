import { TourismIndex1700000000004 } from './database/migrations/1700000000004-TourismIndex'
import { FactorQuality1700000000003 } from './database/migrations/1700000000003-FactorQuality'
import { FactorVersions1700000000002 } from './database/migrations/1700000000002-FactorVersions'
import { TaxableNights1700000000001 } from './database/migrations/1700000000001-TaxableNights'
import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { TypeOrmModule } from '@nestjs/typeorm'
import { AuthModule } from './auth/auth.module'
import { UsersModule } from './users/users.module'
import { UserEntity, SavedReportEntity } from './database/entities'
import { VerifiedAnalytics1700000000000 } from './database/migrations/1700000000000-VerifiedAnalytics'
import { AnalyticsModule } from './analytics/analytics.module'
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }),
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        type: 'postgres',
        url: process.env.DATABASE_URL,
        entities: [UserEntity, SavedReportEntity],
        synchronize: false,
        migrations: [
          VerifiedAnalytics1700000000000,
          TaxableNights1700000000001,
          FactorVersions1700000000002,
          FactorQuality1700000000003,
          TourismIndex1700000000004,
        ],
        migrationsRun: true,
      }),
    }),
    UsersModule,
    AuthModule,
    AnalyticsModule,
  ],
})
export class AppModule {}
