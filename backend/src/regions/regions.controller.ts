import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common'
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard'
import { OblastMeta } from '../common/tourcast.constants'
import { TimeSeriesPoint } from '../timeseries/timeseries.types'
import {
  MacroResponse,
  RegionsService,
  TourismMetricResponse,
  TrendsResponse,
  WeatherResponse,
} from './regions.service'

@UseGuards(JwtAuthGuard)
@Controller('regions')
export class RegionsController {
  constructor(private readonly regionsService: RegionsService) {}

  @Get()
  findAll(): OblastMeta[] {
    return this.regionsService.findAll()
  }

  @Get('compare')
  compare(
    @Query('ids') ids = '',
    @Query('from') from?: string,
    @Query('to') to?: string,
  ): Record<string, TimeSeriesPoint[]> {
    return this.regionsService.compare(ids, from, to)
  }

  @Get(':id/arrivals')
  arrivals(
    @Param('id') id: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ): TourismMetricResponse {
    return this.regionsService.getMetric(id, 'arrivals', from, to)
  }

  @Get(':id/nights')
  nights(
    @Param('id') id: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ): TourismMetricResponse {
    return this.regionsService.getMetric(id, 'nights', from, to)
  }

  @Get(':id/foreigners')
  foreigners(
    @Param('id') id: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ): TourismMetricResponse {
    return this.regionsService.getMetric(id, 'foreigners', from, to)
  }

  @Get(':id/weather')
  weather(
    @Param('id') id: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ): WeatherResponse {
    return this.regionsService.getWeather(id, from, to)
  }

  @Get(':id/macro')
  macro(
    @Param('id') id: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ): MacroResponse {
    return this.regionsService.getMacro(id, from, to)
  }

  @Get(':id/trends')
  trends(
    @Param('id') id: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ): TrendsResponse {
    return this.regionsService.getTrends(id, from, to)
  }

  @Get(':id')
  findOne(@Param('id') id: string): OblastMeta {
    return this.regionsService.findOne(id)
  }
}
