import {
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator'
import { Type } from 'class-transformer'

class DateRangeDto {
  @IsString()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  start!: string

  @IsString()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  end!: string
}

export class UpdatePreferencesDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => DateRangeDto)
  dateRange?: DateRangeDto

  @IsOptional()
  @IsObject()
  reportSettings?: Record<string, unknown>

  @IsOptional()
  @IsString()
  @MaxLength(80)
  selectedRegion?: string | null

  @IsOptional()
  @IsIn(['white', 'dark'])
  theme?: 'white' | 'dark'
}
