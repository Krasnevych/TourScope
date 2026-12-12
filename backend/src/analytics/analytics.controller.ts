import type { MapValue } from './intelligence'
import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  Req,
  Res,
  UseGuards,
  NotFoundException,
  ParseUUIDPipe,
} from '@nestjs/common'
import type { Response } from 'express'
import type { AnalysisResponse } from '@flowtrip/shared'
import { randomUUID } from 'crypto'
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard'
import { AnalyticsService } from './analytics.service'
import { AnalyticsStore } from './analytics.store'
import { AnalysisQueryDto, ComparisonQueryDto, SaveAnalysisDto } from './analysis.dto'
import { csvReport, pdfReport } from './report'
interface AuthRequest {
  user: { userId: string }
}
@Controller('analytics')
@UseGuards(JwtAuthGuard)
export class AnalyticsController {
  constructor(
    private readonly analytics: AnalyticsService,
    private readonly store: AnalyticsStore,
  ) {}
  @Get('map') map(@Query() q: AnalysisQueryDto): ReturnType<AnalyticsService['map']> {
    return this.analytics.map(q)
  }
  @Get('registry') registry(): ReturnType<AnalyticsService['registry']> {
    return this.analytics.registry()
  }
  @Get('coverage') coverage(): ReturnType<AnalyticsService['coverage']> {
    return this.analytics.coverage()
  }
  @Get('health') health(): ReturnType<AnalyticsService['health']> {
    return this.analytics.health()
  }
  @Get('compare') async compare(
    @Req() req: AuthRequest,
    @Query() q: ComparisonQueryDto,
  ): Promise<{
    analyses: AnalysisResponse[]
    warnings: string[]
    latestComparison: { period: string; values: MapValue[] }
  }> {
    const analyses = await Promise.all(
      [...new Set(q.ids.split(','))].map((regionId) =>
        this.analytics.analyze(req.user.userId, { ...q, regionId }),
      ),
    )
    const snapshot = this.analytics.map(q)
    return {
      analyses,
      latestComparison: {
        period: snapshot.periodLabel,
        values: snapshot.regions.filter((r) => analyses.some((a) => a.region.id === r.regionId)),
      },
      warnings: [
        'Порівнюйте однакові метрики, періодичність і популяції джерел. Територіальне охоплення може відрізнятися між роками й регіонами. Індекс недоступний без порівнянної бази 2019 року; податкові доби не є всіма туристичними поїздками.',
      ],
    }
  }
  @Get('analysis') analyze(
    @Req() req: AuthRequest,
    @Query() q: AnalysisQueryDto,
  ): Promise<AnalysisResponse> {
    return this.analytics.analyze(req.user.userId, q)
  }
  @Get('runs/:id') run(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AnalysisResponse> {
    return this.analytics.getRun(req.user.userId, id)
  }
  @Get('runs/:id/csv') async csv(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ): Promise<void> {
    const run = await this.analytics.getRun(req.user.userId, id)
    res
      .type('text/csv; charset=utf-8')
      .attachment(`tourscope-${run.region.id}-${run.metric}-${run.granularity}.csv`)
      .send(csvReport(run))
  }
  @Get('runs/:id/pdf') async pdf(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ): Promise<void> {
    const run = await this.analytics.getRun(req.user.userId, id)
    res
      .type('application/pdf')
      .attachment(`tourscope-${run.region.id}.pdf`)
      .send(await pdfReport(run))
  }
  @Get('reports') reports(@Req() req: AuthRequest): Promise<unknown[]> {
    return this.store.reports(req.user.userId)
  }
  @Post('reports') async save(
    @Req() req: AuthRequest,
    @Body() dto: SaveAnalysisDto,
  ): Promise<unknown> {
    await this.analytics.getRun(req.user.userId, dto.runId)
    return this.store.saveReport(req.user.userId, dto.runId, dto.title, randomUUID())
  }
  @Delete('reports/:id') async remove(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ success: boolean }> {
    if (!(await this.store.deleteReport(req.user.userId, id))) throw new NotFoundException()
    return { success: true }
  }
}
