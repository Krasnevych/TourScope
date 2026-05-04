import { Injectable, NotFoundException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { SavedReportEntity } from '../database/entities'
import { CreateSavedReportDto } from './dto/create-saved-report.dto'

export interface SavedReportResponse {
  createdAt: string
  format: 'pdf' | 'xlsx'
  id: string
  insights: Array<{ description: string; label: string; title: string }>
  metrics: Array<{ detail: string; status?: string; title: string; value: string }>
  period: string
  regionId: string
  regionName: string
  rows: Array<{ confidence: string; forecast: string; historical: string; month: string }>
  sections: string[]
  title: string
}

@Injectable()
export class ReportsService {
  constructor(
    @InjectRepository(SavedReportEntity)
    private readonly reportsRepository: Repository<SavedReportEntity>,
  ) {}

  async findForUser(userId: string): Promise<SavedReportResponse[]> {
    const reports = await this.reportsRepository.find({
      order: { createdAt: 'DESC' },
      where: { userId },
    })

    return reports.map((report) => this.toResponse(report))
  }

  async createForUser(userId: string, dto: CreateSavedReportDto): Promise<SavedReportResponse> {
    const report = this.reportsRepository.create({
      format: dto.format,
      insights: dto.insights,
      metrics: dto.metrics,
      period: dto.period,
      regionId: dto.regionId,
      regionName: dto.regionName,
      rows: dto.rows,
      sections: dto.sections,
      title: dto.title,
      userId,
    })
    const saved = await this.reportsRepository.save(report)

    return this.toResponse(saved)
  }

  async deleteForUser(userId: string, reportId: string): Promise<{ success: true }> {
    const result = await this.reportsRepository.delete({ id: reportId, userId })

    if (!result.affected) {
      throw new NotFoundException('Saved report not found')
    }

    return { success: true }
  }

  private toResponse(report: SavedReportEntity): SavedReportResponse {
    return {
      createdAt: report.createdAt.toISOString(),
      format: report.format,
      id: report.id,
      insights: report.insights as SavedReportResponse['insights'],
      metrics: report.metrics as SavedReportResponse['metrics'],
      period: report.period,
      regionId: report.regionId,
      regionName: report.regionName,
      rows: report.rows as SavedReportResponse['rows'],
      sections: report.sections,
      title: report.title,
    }
  }
}
