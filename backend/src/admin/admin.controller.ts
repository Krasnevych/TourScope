import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common'
import { DataHealthItem } from '@flowtrip/shared'
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard'
import { RolesGuard } from '../auth/guards/roles.guard'
import { Role } from '../auth/role.enum'
import { Roles } from '../auth/roles.decorator'
import { UserEntity } from '../database/entities'
import { ForecastService, ModelMetricSummary } from '../forecast/forecast.service'
import { IngestionService, QueuedIngestionJob } from '../ingestion/ingestion.service'
import { UsersService } from '../users/users.service'

interface AdminUserResponse {
  id: string
  email: string
  name: string
  role: UserEntity['role']
  isActive: boolean
  loginAttempts: number
  lockedUntil: string | null
  createdAt: string
  updatedAt: string
}

interface UploadAcceptedResponse {
  status: 'accepted'
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly usersService: UsersService,
    private readonly ingestionService: IngestionService,
    private readonly forecastService: ForecastService,
  ) {}

  @Get('health')
  health(): DataHealthItem[] {
    const nextRun = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    return ['DERZHSTAT', 'GOOGLE_TRENDS', 'OPEN_METEO', 'NBU', 'NAGER_DATE'].map((source) => ({
      source,
      lastRun: null,
      status: 'never',
      rowsIngested: 0,
      nextRun,
    }))
  }

  @Post('ingest/:source')
  async ingest(@Param('source') source: string): Promise<QueuedIngestionJob> {
    return this.ingestionService.enqueueSource(source)
  }

  @Get('metrics')
  metrics(@Query('regionId') regionId?: string): ModelMetricSummary[] {
    return this.forecastService.getModelMetrics(regionId)
  }

  @Post('retrain')
  async retrain(): Promise<QueuedIngestionJob> {
    return this.ingestionService.enqueueRetrain()
  }

  @Post('upload')
  upload(): UploadAcceptedResponse {
    return { status: 'accepted' }
  }

  @Get('users')
  async users(): Promise<AdminUserResponse[]> {
    const users = await this.usersService.findAll()
    return users.map((user) => this.toAdminUser(user))
  }

  @Patch('users/:id/role')
  async updateRole(
    @Param('id') id: string,
    @Body() body: { role: Role },
  ): Promise<AdminUserResponse> {
    const user = await this.usersService.updateRole(id, body.role)
    return this.toAdminUser(user)
  }

  @Patch('users/:id/status')
  async updateStatus(
    @Param('id') id: string,
    @Body() body: { isActive: boolean },
  ): Promise<AdminUserResponse> {
    const user = await this.usersService.updateStatus(id, body.isActive)
    return this.toAdminUser(user)
  }

  private toAdminUser(user: UserEntity): AdminUserResponse {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      isActive: user.isActive,
      loginAttempts: user.loginAttempts,
      lockedUntil: user.lockedUntil?.toISOString() ?? null,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    }
  }
}
