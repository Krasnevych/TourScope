import { Module } from '@nestjs/common'
import { DecompositionService } from './decomposition.service'
import { DeterministicForecastService } from './deterministic-forecast.service'
import { FeatureService } from './feature.service'
import { HoltWintersService } from './holt-winters.service'
import { InterpolationService } from './interpolation.service'
import { MetricsService } from './metrics.service'
import { MLRService } from './mlr.service'

@Module({
  providers: [
    InterpolationService,
    DecompositionService,
    DeterministicForecastService,
    HoltWintersService,
    FeatureService,
    MLRService,
    MetricsService,
  ],
  exports: [
    InterpolationService,
    DecompositionService,
    DeterministicForecastService,
    HoltWintersService,
    FeatureService,
    MLRService,
    MetricsService,
  ],
})
export class TimeSeriesModule {}
