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
import { csvReport } from './report'
import { pdfReport } from './pdf'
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
  @Get('multifactor-runs/:id') async multifactorRun(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<unknown> {
    const run = await this.store.getMultifactor(id, req.user.userId)
    if (!run) throw new NotFoundException()
    return { ...run.result, datasetVersion: run.target_version }
  }
  @Get('multifactor-runs/:id/csv') async multifactorCsv(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ): Promise<void> {
    const run = await this.store.getMultifactor(id, req.user.userId)
    if (!run) throw new NotFoundException()
    const headers = [
      'run_id',
      'region_id',
      'role',
      'metric',
      'unit',
      'period_start',
      'period_end',
      'value',
      'status',
      'lower_bound',
      'upper_bound',
      'interval_level',
      'source_id',
      'source_url',
      'model_id',
      'model_version',
      'factor_version',
      'generated_at',
      'limitations',
      'dataset_version',
      'as_of',
      'granularity',
      'model_evaluations',
      'feature_recipes',
    ]
    const rows: unknown[][] = []
    const meta = [
      run.result.version,
      run.result.factorVersion,
      run.result.generatedAt,
      run.result.limitations.join(' | '),
      run.target_version,
      run.result.asOf,
      'quarterly',
      JSON.stringify(
        run.result.modes.map((m) => ({
          mode: m.mode,
          selected: m.modelId,
          evaluations: m.evaluations,
          intervalMethod: m.intervalMethod,
        })),
      ),
      JSON.stringify(
        run.result.modes.map((m) => ({
          mode: m.mode,
          recipe: m.featureRecipe,
          usedFactors: m.usedFactors,
        })),
      ),
    ]
    const view = run.request.view
    const graphEnd =
      run.result.modes
        .flatMap((m) => (m.point ? [m.point.periodStart] : []))
        .sort()
        .at(-1) ?? view?.to
    for (const o of run.request.observations)
      if (
        o.regionId === run.request.regionId &&
        (!view?.from || String(o.periodStart) >= view.from) &&
        (!view?.to || String(o.periodStart) <= view.to)
      )
        rows.push([
          id,
          o.regionId,
          'target',
          o.metric,
          o.unit,
          o.periodStart,
          o.periodEnd,
          o.value,
          o.status,
          null,
          null,
          null,
          o.sourceId,
          o.sourceUrl,
          null,
          ...meta,
        ])
    for (const f of run.request.factors)
      if (
        [run.request.regionId, 'ukraine-total'].includes(String(f.regionId)) &&
        f.granularity === 'quarterly' &&
        (!view?.from || String(f.periodStart) >= view.from) &&
        (!view || !graphEnd || String(f.periodStart) <= graphEnd)
      )
        rows.push([
          id,
          f.regionId,
          'context_factor',
          f.indicator,
          f.unit,
          f.periodStart,
          f.periodEnd,
          f.value,
          f.status,
          null,
          null,
          null,
          f.sourceId,
          f.sourceUrl,
          null,
          ...meta,
        ])
    for (const m of run.result.modes)
      if (m.point) {
        const p = m.point
        rows.push([
          id,
          run.request.regionId,
          m.mode,
          run.result.targetMetric,
          'count',
          p.periodStart,
          p.periodEnd,
          p.value,
          p.status,
          p.lowerBound,
          p.upperBound,
          p.intervalLevel,
          null,
          null,
          m.modelId,
          ...meta,
        ])
      }
    const encode = (v: unknown): string => '"' + String(v ?? '').replace(/"/g, '""') + '"'
    res
      .type('text/csv; charset=utf-8')
      .attachment(`tourscope-multifactor-${run.request.regionId}.csv`)
      .send('\ufeff' + [headers, ...rows].map((row) => row.map(encode).join(',')).join('\r\n'))
  }
  @Get('factors') factors(
    @Query() q: AnalysisQueryDto,
  ): ReturnType<AnalyticsService['factorSeries']> {
    return this.analytics.factorSeries(q)
  }
  @Get('multifactor') multifactor(
    @Req() req: AuthRequest,
    @Query() q: AnalysisQueryDto,
  ): ReturnType<AnalyticsService['multifactor']> {
    return this.analytics.multifactor(req.user.userId, q)
  }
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
