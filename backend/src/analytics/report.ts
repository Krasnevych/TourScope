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
    doc
      .fontSize(9)
      .text(`Показник: ${a.metric}; одиниці: ${a.unit}; ${a.granularity}; режим: ${a.mode}`)
    doc.text(
      `Останнє спостереження: ${a.latestObservedPeriod ?? 'unavailable'}; публікація: ${a.latestPublicationDate ?? 'unknown'}`,
    )
    doc.text(`Розраховано: ${a.forecast.generatedAt}; запуск: ${a.runId}`)
    doc.text(`Версія даних: ${a.datasetVersion}`)
    doc.text(`Модель: ${a.forecast.modelId ?? 'none'}; версія: ${a.forecast.modelVersion}`)
    doc.text(
      `Навчальний період: ${JSON.stringify(a.forecast.trainingPeriod)}; горизонт: ${a.forecast.horizon}`,
    )
    doc.text(
      `Прогнозний період: ${a.forecast.points[0]?.periodStart ?? 'none'} — ${a.forecast.points.at(-1)?.periodEnd ?? 'none'}`,
    )
    doc.text(`Підсумки без округлення: ${JSON.stringify(a.summary)}`)
    doc.text(
      `Історичний період: ${a.intelligence?.historicalPeriod?.join(' — ') ?? 'немає'}; дата походження прогнозу: ${a.forecast.origin ?? 'немає'}`,
    )
    doc.moveDown().text(`Статус: ${a.forecast.status}. ${a.forecast.reasons.join(' ')}`)
    for (const s of a.sources) doc.moveDown().text(`${s.name}: ${s.url}\n${s.methodology}`)
    doc.moveDown().text([...a.limitations, ...a.forecast.limitations].join('\n'))
    doc
      .moveDown()
      .text(
        `Метод інтервалів: ${a.forecast.intervalMethod ?? 'not available'}; сценарні припущення: ${JSON.stringify(a.forecast.scenarioAssumptions)}`,
      )
    doc.moveDown().fontSize(10).text('Спостереження та прогнози без округлення')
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
