import type { AnalysisResponse } from '@flowtrip/shared'
import PDFDocument from 'pdfkit'
import { resolve } from 'path'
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
        evaluations: a.forecast.evaluations,
        trainingPeriod: a.forecast.trainingPeriod,
        scenarioAssumptions: a.forecast.scenarioAssumptions,
        modelId: a.forecast.modelId,
        modelVersion: a.forecast.modelVersion,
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
export async function pdfReport(a: AnalysisResponse): Promise<Buffer> {
  return new Promise((resolveBuffer, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4' })
    const chunks: Buffer[] = []
    doc.on('data', (b: Buffer) => chunks.push(b))
    doc.on('end', () => resolveBuffer(Buffer.concat(chunks)))
    doc.on('error', reject)
    doc.font(
      resolve(
        process.env.FLOWTRIP_ROOT ?? resolve(__dirname, '../../..'),
        'backend/assets/DejaVuSans.ttf',
      ),
    )
    doc.fontSize(17).text(`TourScope — ${a.region.name}`)
    doc.fontSize(9).text(`Metric: ${a.metric}; unit: ${a.unit}; ${a.granularity}; mode: ${a.mode}`)
    doc.text(
      `Latest observed: ${a.latestObservedPeriod ?? 'unavailable'}; publication: ${a.latestPublicationDate ?? 'unknown'}`,
    )
    doc.text(`Forecast generated: ${a.forecast.generatedAt}; run: ${a.runId}`)
    doc.text(`Dataset: ${a.datasetVersion}`)
    doc.text(`Model: ${a.forecast.modelId ?? 'none'}; version: ${a.forecast.modelVersion}`)
    doc.text(
      `Training: ${JSON.stringify(a.forecast.trainingPeriod)}; horizon: ${a.forecast.horizon}`,
    )
    doc.text(
      `Forecast periods: ${a.forecast.points[0]?.periodStart ?? 'none'} — ${a.forecast.points.at(-1)?.periodEnd ?? 'none'}`,
    )
    doc.text(`Summary (unrounded): ${JSON.stringify(a.summary)}`)
    doc.moveDown().text(`Status: ${a.forecast.status}. ${a.forecast.reasons.join(' ')}`)
    for (const s of a.sources) doc.moveDown().text(`${s.name}: ${s.url}\n${s.methodology}`)
    doc.moveDown().text([...a.limitations, ...a.forecast.limitations].join('\n'))
    doc
      .moveDown()
      .text(
        `Interval method: ${a.forecast.intervalMethod ?? 'not available'}; scenarios: ${JSON.stringify(a.forecast.scenarioAssumptions)}`,
      )
    doc.moveDown().fontSize(10).text('Observations and predictions (unrounded)')
    for (const r of reportRows(a).filter((r) => r.record_type !== 'report_metadata'))
      doc
        .fontSize(8)
        .text(
          `${r.period_start} — ${r.period_end}: ${r.value ?? '—'}; ${r.status}; ${r.lower_bound ?? '—'} .. ${r.upper_bound ?? '—'}; level ${r.interval_level ?? '—'}; ${r.source_id ?? ''}; ${r.coverage ?? ''}; published ${r.publication_date ?? ''}`,
        )
    doc.moveDown().text('Chronological model evaluation (not real-time accuracy)')
    for (const e of a.forecast.evaluations)
      doc
        .fontSize(8)
        .text(
          `${e.modelId}, h=${e.horizon}, folds=${e.folds}: ${e.folds ? JSON.stringify(e.metrics) : 'insufficient folds'}; baseline MAE ${e.folds ? e.baselineMAE : 'unavailable'}. ${e.errors.join('; ')}`,
        )
    doc.end()
  })
}
