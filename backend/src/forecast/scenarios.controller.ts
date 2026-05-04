import { Body, Controller, Post, UseGuards } from '@nestjs/common'
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard'
import { RolesGuard } from '../auth/guards/roles.guard'
import { Role } from '../auth/role.enum'
import { Roles } from '../auth/roles.decorator'
import { ForecastResponse, ForecastService, ScenarioRequest } from './forecast.service'

@Controller('scenarios')
export class ScenariosController {
  constructor(private readonly forecastService: ForecastService) {}

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.ANALYST)
  @Post()
  scenario(@Body() body: ScenarioRequest): ForecastResponse {
    return this.forecastService.scenario(body)
  }
}
