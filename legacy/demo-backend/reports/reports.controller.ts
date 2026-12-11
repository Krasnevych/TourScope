import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common'
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard'
import { UserEntity } from '../database/entities'
import { CreateSavedReportDto } from './dto/create-saved-report.dto'
import { ReportsService, SavedReportResponse } from './reports.service'

interface RequestWithUser {
  user: UserEntity & { userId?: string }
}

@UseGuards(JwtAuthGuard)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get()
  async list(@Request() req: RequestWithUser): Promise<SavedReportResponse[]> {
    return this.reportsService.findForUser(this.userId(req))
  }

  @Post()
  async create(
    @Request() req: RequestWithUser,
    @Body() dto: CreateSavedReportDto,
  ): Promise<SavedReportResponse> {
    return this.reportsService.createForUser(this.userId(req), dto)
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async delete(
    @Request() req: RequestWithUser,
    @Param('id') id: string,
  ): Promise<{ success: true }> {
    return this.reportsService.deleteForUser(this.userId(req), id)
  }

  private userId(req: RequestWithUser): string {
    return req.user.userId || req.user.id
  }
}
