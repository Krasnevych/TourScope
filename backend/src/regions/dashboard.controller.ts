import { Controller, Get, UseGuards } from '@nestjs/common'
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard'
import { DashboardSummary, RegionsService } from './regions.service'

@UseGuards(JwtAuthGuard)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly regionsService: RegionsService) {}

  @Get('summary')
  summary(): DashboardSummary {
    return this.regionsService.summary()
  }
}
