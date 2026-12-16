import { IsIn, IsInt, IsOptional, IsString, Matches, Max, Min, MaxLength } from 'class-validator'
import { Type } from 'class-transformer'
import type { AnalysisMode, Granularity, Metric } from '@flowtrip/shared'
export class AnalysisQueryDto {
  @IsString() @Matches(/^[a-z][a-z-]{1,40}$/) regionId = 'lviv'
  @IsIn([
    'overnight_stays',
    'arrivals',
    'establishments',
    'bed_places',
    'rooms',
    'tourism_tax',
    'taxable_accommodation_nights',
    'tourism_index',
  ])
  metric: Metric = 'overnight_stays'
  @IsIn(['annual', 'quarterly', 'monthly']) granularity: Granularity = 'annual'
  @IsIn(['historical', 'forecast', 'nowcast', 'scenarios', 'projection']) mode: AnalysisMode =
    'historical'
  @Type(() => Number) @IsInt() @Min(1) @Max(12) horizon = 1
  @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) from?: string
  @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) to?: string
  @IsOptional() @IsIn(['baseline', 'optimistic', 'pessimistic']) scenario?: string
}
export class SaveAnalysisDto {
  @IsString() @Matches(/^[0-9a-f-]{36}$/) runId!: string
  @IsString() @MaxLength(160) title!: string
}
export class ComparisonQueryDto extends AnalysisQueryDto {
  @IsString() @Matches(/^[a-z-]+(,[a-z-]+){1,5}$/) ids!: string
}
