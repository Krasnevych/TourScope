import { Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common'
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard'
import { RolesGuard } from '../auth/guards/roles.guard'
import { Role } from '../auth/role.enum'
import { Roles } from '../auth/roles.decorator'
import { DecompositionResult } from '../timeseries/timeseries.types'
import {
  FactorResponse,
  ForecastResponse,
  ForecastService,
  ModelMetricSummary,
  ModelType,
} from './forecast.service'

@UseGuards(JwtAuthGuard)
@Controller('forecasts')
export class ForecastController {
  constructor(private readonly forecastService: ForecastService) {}

  @Get('compare')
  compare(
    @Query('ids') ids = '',
    @Query('horizon') horizon = '3',
  ): Promise<Record<string, ForecastResponse>> {
    return this.forecastService.compare(ids, Number(horizon))
  }

  @Get('ml/health')
  mlHealth(): Promise<{ status: string }> {
    return this.forecastService.getMlHealth()
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.ANALYST)
  @Post('ml/train')
  trainMlModel(): Promise<Record<string, unknown>> {
    return this.forecastService.trainMlModel()
  }

  @Get(':regionId/factors')
  factors(@Param('regionId') regionId: string, @Query('month') month?: string): FactorResponse {
    return this.forecastService.getFactors(regionId, month)
  }

  @Get(':regionId/metrics')
  metrics(@Param('regionId') regionId: string): ModelMetricSummary[] {
    return this.forecastService.getModelMetrics(regionId)
  }

  @Get(':regionId/decomposition')
  decomposition(@Param('regionId') regionId: string): DecompositionResult {
    return this.forecastService.getDecomposition(regionId)
  }

  @Get(':regionId')
  forecast(
    @Param('regionId') regionId: string,
    @Query('horizon') horizon = '6',
    @Query('model') model: ModelType = 'HOLT_WINTERS',
  ): Promise<ForecastResponse> {
    return this.forecastService.getForecast(regionId, Number(horizon), model)
  }
}
