import {
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator'
import { Type } from 'class-transformer'

class SavedReportMetricDto {
  @IsString()
  @MaxLength(160)
  title!: string

  @IsString()
  @MaxLength(160)
  value!: string

  @IsString()
  @MaxLength(260)
  detail!: string

  @IsOptional()
  @IsString()
  @MaxLength(160)
  status?: string
}

class SavedReportInsightDto {
  @IsString()
  @MaxLength(180)
  title!: string

  @IsString()
  @MaxLength(1000)
  description!: string

  @IsString()
  @MaxLength(80)
  label!: string
}

class SavedReportRowDto {
  @IsString()
  @MaxLength(80)
  month!: string

  @IsString()
  @MaxLength(80)
  historical!: string

  @IsString()
  @MaxLength(80)
  forecast!: string

  @IsString()
  @MaxLength(80)
  confidence!: string
}

export class CreateSavedReportDto {
  @IsString()
  @MaxLength(180)
  title!: string

  @IsIn(['pdf', 'xlsx'])
  format!: 'pdf' | 'xlsx'

  @IsString()
  @MaxLength(120)
  period!: string

  @IsString()
  @MaxLength(80)
  regionId!: string

  @IsString()
  @MaxLength(120)
  regionName!: string

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SavedReportRowDto)
  rows!: SavedReportRowDto[]

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SavedReportMetricDto)
  metrics!: SavedReportMetricDto[]

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SavedReportInsightDto)
  insights!: SavedReportInsightDto[]

  @IsArray()
  @IsString({ each: true })
  sections!: string[]
}
