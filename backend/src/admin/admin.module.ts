import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { ForecastModule } from '../forecast/forecast.module'
import { IngestionModule } from '../ingestion/ingestion.module'
import { UsersModule } from '../users/users.module'
import { AdminController } from './admin.controller'

@Module({
  imports: [AuthModule, UsersModule, ForecastModule, IngestionModule],
  controllers: [AdminController],
})
export class AdminModule {}
