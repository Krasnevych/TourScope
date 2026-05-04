import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { AuthModule } from '../auth/auth.module'
import { RegionsModule } from '../regions/regions.module'
import { TimeSeriesModule } from '../timeseries/timeseries.module'
import { ForecastController } from './forecast.controller'
import { ForecastService } from './forecast.service'
import { MlForecastClient } from './ml-forecast.client'
import { ScenariosController } from './scenarios.controller'

@Module({
  imports: [AuthModule, ConfigModule, RegionsModule, TimeSeriesModule],
  controllers: [ForecastController, ScenariosController],
  providers: [ForecastService, MlForecastClient],
  exports: [ForecastService],
})
export class ForecastModule {}
