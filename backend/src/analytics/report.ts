import type { AnalysisResponse } from '@flowtrip/shared'
export function reportRows(a: AnalysisResponse): Record<string, unknown>[] {
  const common = {
    region_id: a.region.id,
    region_name: a.region.name,
    metric: a.metric,
    unit: a.unit,
    granularity: a.granularity,
    forecast_run_id: a.runId,
    dataset_version: a.datasetVersion,
    generated_at: a.forecast.generatedAt,
    latest_observed_period: a.latestObservedPeriod,
    analysis_mode: a.mode,
    forecast_status: a.forecast.status,
    limitations: [...a.limitations, ...a.forecast.limitations, ...a.forecast.reasons].join(' | '),
  }
  const observed = a.observations.map((o) => ({
    ...common,
    record_type: 'observation',
    period_start: o.periodStart,
    period_end: o.periodEnd,
    value: o.value,
    status: o.status,
    source_id: o.sourceId,
    source_url: o.sourceUrl,
    publication_date: o.publicationDate,
    ingested_at: o.ingestedAt,
    coverage: o.coverage,
    methodological_version: o.methodologicalVersion,
    raw_file: o.rawFile,
    raw_row: o.rawRow,
    upstream_lineage: o.upstreamLineage ?? null,
    is_cumulative: o.isCumulative ?? false,
    quality_flags: JSON.stringify(o.qualityFlags ?? []),
    notes: o.notes,
  }))
  const forecast = a.forecast.points.map((p) => ({
    ...common,
    record_type: 'prediction',
    period_start: p.periodStart,
    period_end: p.periodEnd,
    value: p.value,
    status: p.status,
    lower_bound: p.lowerBound,
    upper_bound: p.upperBound,
    interval_level: p.intervalLevel,
    prediction_intervals: JSON.stringify(p.intervals ?? []),
    source_id: a.sources.map((s) => s.id).join(';'),
    source_url: a.sources.map((s) => s.url).join(';'),
    model_id: a.forecast.modelId,
    model_version: a.forecast.modelVersion,
    scenario_id: p.scenarioId,
    scenario_assumptions: JSON.stringify(a.forecast.scenarioAssumptions),
    interval_method: a.forecast.intervalMethod,
  }))
  return [
    ...observed,
    ...forecast,
    {
      ...common,
      record_type: 'report_metadata',
      notes: JSON.stringify({
        summary: a.summary,
        intelligence: a.intelligence,
        evaluations: a.forecast.evaluations,
        trainingPeriod: a.forecast.trainingPeriod,
        scenarioAssumptions: a.forecast.scenarioAssumptions,
        modelId: a.forecast.modelId,
        modelVersion: a.forecast.modelVersion,
        kind: a.forecast.kind ?? null,
        projectionMetadata: a.forecast.projectionMetadata ?? null,
        relatedMetrics: a.forecast.relatedMetrics ?? null,
        crossMetricExperiment: a.forecast.crossMetricExperiment ?? null,
      }),
    },
  ]
}
export function csvReport(a: AnalysisResponse): string {
  const rows = reportRows(a)
  const fields = [
    'record_type',
    'region_id',
    'region_name',
    'metric',
    'unit',
    'period_start',
    'period_end',
    'granularity',
    'value',
    'status',
    'lower_bound',
    'upper_bound',
    'interval_level',
    'prediction_intervals',
    'source_id',
    'source_url',
    'publication_date',
    'ingested_at',
    'coverage',
    'methodological_version',
    'model_id',
    'model_version',
    'forecast_run_id',
    'scenario_id',
    'scenario_assumptions',
    'interval_method',
    'dataset_version',
    'generated_at',
    'latest_observed_period',
    'analysis_mode',
    'forecast_status',
    'raw_file',
    'raw_row',
    'upstream_lineage',
    'is_cumulative',
    'quality_flags',
    'notes',
    'limitations',
  ]
  const cell = (v: unknown): string => {
    const s = v === null || v === undefined ? '' : String(v)
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return (
    '\uFEFF' +
    [fields.join(','), ...rows.map((r) => fields.map((f) => cell(r[f])).join(','))].join('\r\n') +
    '\r\n'
  )
}
