import {
  BadGatewayException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import axios, { AxiosInstance } from 'axios'
import { GAP_NOTE } from '../common/tourcast.constants'
import type { ForecastResponse } from './forecast.service'

interface MlForecastPoint {
  ds: string
  yhat: number
  yhat_lower: number
  yhat_upper: number
}

interface MlForecastResponse {
  region: string
  history: Array<{ ds: string; y: number }>
  forecast: MlForecastPoint[]
  insights: Array<Record<string, unknown>>
  metrics: Record<string, unknown>
}

@Injectable()
export class MlForecastClient {
  private readonly logger = new Logger(MlForecastClient.name)
  private readonly client: AxiosInstance
  private readonly regionNameById: Record<string, string> = {
    lviv: 'Львівська',
    odesa: 'Одеська',
    'kyiv-oblast': 'Київська',
    'kyiv-city': 'Київська',
    zakarpattia: 'Закарпатська',
    'ivano-frankivsk': 'Івано-Франківська',
    chernivtsi: 'Чернівецька',
    kherson: 'Херсонська',
  }

  constructor(private readonly configService: ConfigService) {
    const baseURL = this.configService.get<string>('ML_SERVICE_URL') ?? 'http://localhost:8001'
    const timeout = Number(this.configService.get<string>('ML_SERVICE_TIMEOUT_MS') ?? 15000)

    this.client = axios.create({
      baseURL,
      timeout,
    })
  }

  supportedRegionIds(): string[] {
    return Object.keys(this.regionNameById)
  }

  async health(): Promise<{ status: string }> {
    try {
      const { data } = await this.client.get<{ status: string }>('/health')
      return data
    } catch (error) {
      this.logger.warn(`ML health check failed: ${this.errorMessage(error)}`)
      throw new ServiceUnavailableException('Python forecasting service is unavailable')
    }
  }

  async train(): Promise<Record<string, unknown>> {
    try {
      const { data } = await this.client.post<Record<string, unknown>>('/train')
      return data
    } catch (error) {
      this.logger.warn(`ML train request failed: ${this.errorMessage(error)}`)
      throw new ServiceUnavailableException('Python forecasting service could not retrain')
    }
  }

  async forecast(regionId: string, horizonMonths: number): Promise<ForecastResponse> {
    const region = this.regionNameById[regionId]
    if (!region) {
      throw new NotFoundException(
        `Python forecasting model is not available for region ${regionId}`,
      )
    }

    let data: MlForecastResponse
    try {
      const response = await this.client.post<MlForecastResponse>('/forecast', {
        region,
        horizon_months: horizonMonths,
      })
      data = response.data
    } catch (error) {
      this.logger.warn(`ML forecast request failed: ${this.errorMessage(error)}`)
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        throw new NotFoundException(`Python forecasting model is not available for ${region}`)
      }
      throw new ServiceUnavailableException('Python forecasting service is unavailable')
    }

    return this.toForecastResponse(regionId, data)
  }

  private toForecastResponse(regionId: string, data: MlForecastResponse): ForecastResponse {
    if (!Array.isArray(data.forecast)) {
      throw new BadGatewayException('Python forecasting service returned an invalid payload')
    }

    return {
      regionId,
      modelType: 'PROPHET_XGBOOST',
      generatedAt: new Date().toISOString(),
      dataGapWarning: true,
      gapNote: GAP_NOTE,
      points: data.forecast.map((point) => this.toForecastPoint(point)),
    }
  }

  private toForecastPoint(point: MlForecastPoint): ForecastResponse['points'][number] {
    const { year, month } = this.toYearMonth(point.ds)
    const forecast = this.finiteNumber(point.yhat)
    const ci80Lo = Math.max(0, this.finiteNumber(point.yhat_lower))
    const ci80Hi = Math.max(forecast, this.finiteNumber(point.yhat_upper))
    const lowerDelta = Math.max(0, forecast - ci80Lo)
    const upperDelta = Math.max(0, ci80Hi - forecast)
    const ci95Multiplier = 1.531

    return {
      year,
      month,
      point: Math.max(0, forecast),
      ci80Lo,
      ci80Hi,
      ci95Lo: Math.max(0, forecast - lowerDelta * ci95Multiplier),
      ci95Hi: forecast + upperDelta * ci95Multiplier,
    }
  }

  private toYearMonth(value: string): { year: number; month: number } {
    const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(value)
    if (!match) {
      throw new BadGatewayException(`Invalid forecast date from Python service: ${value}`)
    }

    return {
      year: Number(match[1]),
      month: Number(match[2]),
    }
  }

  private finiteNumber(value: number): number {
    if (!Number.isFinite(value)) {
      throw new BadGatewayException('Python forecasting service returned a non-finite number')
    }

    return value
  }

  private errorMessage(error: unknown): string {
    if (axios.isAxiosError(error)) {
      return error.message
    }
    if (error instanceof Error) {
      return error.message
    }

    return String(error)
  }
}
