import { demandPresentation, gapPeriod, type DemandRow } from '../lib/demandChart'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  CartesianGrid,
  ErrorBar,
  ComposedChart,
  Legend,
  ReferenceLine,
  ReferenceArea,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { AnalysisResponse, FactorBundle, MultifactorResult } from '@flowtrip/shared'
import apiClient from '../api/client'
import { formatNumber } from '../api/analytics'

type Result = MultifactorResult & { runId: string }
const modelNames: Record<string, string> = {
  last_value: 'Останнє відоме значення',
  seasonal_naive: 'Сезонний базовий метод',
  pooled_ridge: 'Багатофакторна регресія',
}
const unitLabels: Record<string, string> = {
  celsius: '°C',
  mm: 'мм',
  UAH_per_USD: 'грн / USD',
  percent_change: '%',
  reporting_agents: 'податкових агентів',
}
const unitLabel = (unit: string | undefined) => unitLabels[unit ?? ''] ?? unit ?? ''
const periodLabel = (s: string) => `${Math.ceil(Number(s.slice(5, 7)) / 3)} кв. ${s.slice(0, 4)}`
export function MultifactorGraph({ analysis: a }: { analysis: AnalysisResponse }) {
  const [indicator, setIndicator] = useState('temperature_mean')
  const params = {
    regionId: a.region.id,
    metric: a.metric,
    granularity: a.granularity,
    from: a.observations[0]?.periodStart,
  }
  const factors = useQuery({
    queryKey: ['factors', a.datasetVersion, params],
    queryFn: async ({ signal }) =>
      (await apiClient.get<FactorBundle>('/analytics/factors', { params, signal })).data,
    staleTime: 300000,
    retry: false,
  })
  const experiment = useQuery({
    queryKey: [
      'multifactor',
      '1.0.0',
      a.datasetVersion,
      factors.data?.version,
      params,
      a.observations.at(-1)?.periodStart,
    ],
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<Result>('/analytics/multifactor', {
          params: { ...params, to: a.observations.at(-1)?.periodStart },
          signal,
          timeout: 90000,
        })
      ).data,
    enabled: !!factors.data,
    staleTime: 300000,
    retry: false,
  })
  const f = factors.data
  const result = experiment.data
  const definition = f?.definitions[indicator]
  const points = new Map<string, Record<string, unknown>>()
  for (const o of a.observations)
    points.set(o.periodStart, {
      period: o.periodStart,
      observed: o.status === 'OBSERVED' ? o.value : null,
    })
  for (const row of f?.records ?? [])
    if (row.indicator === indicator) {
      points.set(row.periodStart, {
        ...points.get(row.periodStart),
        period: row.periodStart,
        factor: row.value,
      })
    }
  // Show the selected historical window plus explicit model periods; never manufacture monthly data.
  const first = a.observations[0]?.periodStart ?? '2024-01-01'
  const last = a.observations.at(-1)?.periodStart ?? first
  const modelPoints =
    result?.modes.flatMap((m) => (m.point ? [{ ...m.point, mode: m.mode }] : [])) ?? []
  const lastModel =
    modelPoints
      .map((p) => p.periodStart)
      .sort()
      .at(-1) ?? last
  for (const p of modelPoints)
    points.set(p.periodStart, {
      ...points.get(p.periodStart),
      period: p.periodStart,
      [p.mode === 'nowcast' ? 'estimate' : 'forecast']: p.value,
      [p.mode === 'nowcast' ? 'estimateInterval' : 'forecastInterval']: p.intervalOffsets,
      interval:
        p.lowerBound === null || p.upperBound === null ? undefined : [p.lowerBound, p.upperBound],
    })
  // Preserve the completed/unpublished and in-progress gap between nowcast and future quarters.
  for (let y = Number(first.slice(0, 4)); y <= Number(lastModel.slice(0, 4)); y++)
    for (const m of ['01', '04', '07', '10']) {
      const key = `${y}-${m}-01`
      if (key >= first && key <= lastModel && !points.has(key)) points.set(key, { period: key })
    }
  const rows = [...points.values()]
    .filter((p) => String(p.period) >= first && String(p.period) <= lastModel)
    .sort((x, y) => String(x.period).localeCompare(String(y.period)))
  const presentation = demandPresentation(rows as unknown as DemandRow[])
  async function download() {
    if (!result) return
    const response = await apiClient.get(`/analytics/multifactor-runs/${result.runId}/csv`, {
      responseType: 'blob',
    })
    const url = URL.createObjectURL(response.data)
    const el = document.createElement('a')
    el.href = url
    el.download = `tourscope-multifactor-${a.region.id}.csv`
    el.click()
    URL.revokeObjectURL(url)
  }
  return (
    <section className="ts-panel p-5" aria-label="Багатофакторний аналіз">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Експеримент: модель із чинниками</h2>
          <p className="text-sm text-app-muted">
            {a.region.name} · оподатковувані доби · квартальні дані
          </p>
        </div>
        <span className="ts-status">Експериментальна оцінка</span>
      </div>
      <p className="my-3 text-sm text-app-muted">
        Ліва вісь — доби розміщення. Права — один обраний чинник у його власних одиницях. Це окремі
        величини; їх не підсумовано в «кількість туристів».
      </p>
      <label className="flex flex-wrap items-center gap-2 text-sm">
        Показати чинник
        <select
          aria-label="Чинник попиту"
          className="w-full min-w-0 max-w-full rounded border border-app-border bg-app-surface p-2 sm:w-auto"
          value={indicator}
          onChange={(e) => setIndicator(e.target.value)}
        >
          {Object.entries(f?.definitions ?? {}).map(([key, d]) => (
            <option key={key} value={key}>
              {d.name} · {unitLabel(d.unit)}
            </option>
          ))}
        </select>
      </label>
      {(factors.isLoading || experiment.isLoading) && (
        <p role="status" className="my-3 text-sm">
          Перевіряємо чинники та порівнюємо моделі…
        </p>
      )}
      {(factors.isError || experiment.isError) && (
        <p role="alert" className="my-3 text-sm text-amber-800 dark:text-amber-300">
          Багатофакторний розрахунок недоступний. Перевірені історичні дані залишаються на основному
          графіку.{' '}
          <button
            className="underline"
            onClick={() => {
              void factors.refetch()
              void experiment.refetch()
            }}
          >
            Повторити
          </button>
        </p>
      )}
      {result && result.modes.length === 0 && (
        <p role="status" className="my-4 rounded-lg bg-app-surface-muted p-4 text-sm">
          Для цієї території немає перевіреного квартального ряду оподатковуваних діб. Оцінка і
          прогноз недоступні; відсутність даних не означає нульовий попит.
        </p>
      )}
      {f && a.observations.some((o) => o.status === 'OBSERVED' && o.value !== null) && (
        <div
          className="relative my-4 h-80 overflow-hidden text-xs"
          role="img"
          aria-label={`Історичні оподатковувані доби та ${definition?.name}; оцінки й майбутні значення позначені окремо.`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows} margin={{ top: 12, right: 8, bottom: 8, left: 0 }}>
              <CartesianGrid vertical={false} stroke="rgb(var(--color-chart-grid))" />
              <XAxis
                dataKey="period"
                tickFormatter={periodLabel}
                minTickGap={35}
                padding={{ left: 8, right: 16 }}
              />
              <YAxis
                yAxisId="demand"
                width={65}
                tickFormatter={(v) =>
                  new Intl.NumberFormat('uk-UA', { notation: 'compact' }).format(v)
                }
              />
              <YAxis
                yAxisId="factor"
                orientation="right"
                width={55}
                tickFormatter={(v) => formatNumber(v)}
              />
              <Tooltip
                labelFormatter={(d) => periodLabel(String(d))}
                formatter={(v, name) => [
                  Array.isArray(v)
                    ? v.map(Number).map(formatNumber).join(' — ')
                    : formatNumber(Number(v)),
                  name,
                ]}
              />
              {presentation.gaps.map((g) => (
                <ReferenceArea
                  yAxisId="demand"
                  key={g.start}
                  x1={g.left}
                  x2={g.right}
                  fill="rgb(var(--color-app-subtle))"
                  fillOpacity={0.09}
                  stroke="var(--ts-map-hatch)"
                  strokeDasharray="3 4"
                />
              ))}
              {presentation.connectors.map((c) => (
                <ReferenceLine
                  yAxisId="demand"
                  key={c.to.x}
                  segment={[c.from, c.to]}
                  stroke={c.kind === 'forecast' ? 'var(--ts-amber)' : 'rgb(var(--color-app-muted))'}
                  strokeWidth={2}
                  strokeDasharray="6 5"
                />
              ))}
              <Legend />
              <Line
                yAxisId="demand"
                dataKey="observed"
                name="Спостереження · доби"
                stroke="var(--ts-accent)"
                strokeWidth={2.5}
                connectNulls={false}
                isAnimationActive={false}
              />
              <Line
                yAxisId="demand"
                dataKey="estimate"
                name="Оцінка завершеного кварталу"
                stroke="rgb(var(--color-app-muted))"
                strokeDasharray="4 4"
                dot={{ r: 5, fill: 'rgb(var(--color-app-muted))', strokeWidth: 2 }}
                connectNulls={false}
                isAnimationActive={false}
              >
                <ErrorBar
                  dataKey="estimateInterval"
                  width={9}
                  strokeWidth={2}
                  stroke="rgb(var(--color-app-muted))"
                />
              </Line>
              <Line
                yAxisId="demand"
                dataKey="forecast"
                name="Майбутній квартал"
                stroke="var(--ts-amber)"
                strokeDasharray="7 4"
                dot={{ r: 5, fill: 'var(--ts-amber)', strokeWidth: 2 }}
                connectNulls={false}
                isAnimationActive={false}
              >
                <ErrorBar
                  dataKey="forecastInterval"
                  width={9}
                  strokeWidth={2}
                  stroke="var(--ts-amber)"
                />
              </Line>
              <Line
                yAxisId="factor"
                dataKey="factor"
                name={`${definition?.name} · ${unitLabel(definition?.unit)}`}
                stroke="var(--ts-violet)"
                strokeWidth={1.5}
                dot={false}
                connectNulls={false}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
      {result && (
        <p className="mb-3 text-xs text-app-muted">
          Вертикальні межі — 80% емпіричні діапазони; це не гарантія майбутніх значень.
        </p>
      )}
      {presentation.gaps.length > 0 && (
        <p className="mb-3 text-xs text-app-muted">
          Сірі ділянки — без спостережень:{' '}
          {presentation.gaps
            .map(
              (g) =>
                gapPeriod(g.start, a.granularity) +
                (g.start === g.end ? '' : `–${gapPeriod(g.end, a.granularity)}`),
            )
            .join('; ')}
          . Пунктир з’єднує відомі точки, не додаючи проміжних оцінок.
        </p>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {result?.modes.map((m) => (
          <article key={m.mode} className="rounded-lg border border-app-border p-4 text-sm">
            <h3 className="font-semibold">
              {m.mode === 'nowcast'
                ? 'Завершений неопублікований квартал'
                : 'Наступний повний майбутній квартал'}
            </h3>
            {m.point ? (
              <>
                <p className="my-2 text-xl font-semibold tabular-nums">
                  {formatNumber(m.point.value)}{' '}
                  <span className="text-sm font-normal">
                    діб · {periodLabel(m.point.periodStart)}
                  </span>
                </p>
                <p>
                  Оцінний діапазон 80%: {formatNumber(m.point.lowerBound)}–
                  {formatNumber(m.point.upperBound)}
                </p>
              </>
            ) : (
              <p className="my-2">{m.reasons.join(' ')}</p>
            )}
            <p className="mt-2">Метод: {m.modelId ? modelNames[m.modelId] : 'Недостатньо даних'}</p>
            <p className="mt-1 text-app-muted">
              {m.usedFactors.length
                ? 'Чинники використано в обраній регресії.'
                : 'Чинники показані для контексту; обраний базовий метод їх не використовує.'}
            </p>
            <details className="mt-3">
              <summary className="cursor-pointer">Порівняння моделей і похибки</summary>
              <ul className="mt-2 space-y-2">
                {m.evaluations.map((e) => (
                  <li key={e.modelId}>
                    {modelNames[e.modelId]}: MAE {formatNumber(e.mae)} діб; контрольних кварталів:{' '}
                    {e.folds}
                    {!m.selectionCandidates.includes(e.modelId)
                      ? ' · не допущено: недостатньо спільних періодів'
                      : ''}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-app-muted">
                Порівнюємо лише однакові контрольні періоди. Перевірка на переглянутих даних, а не
                підтверджена точність у реальному часі.
              </p>
            </details>
          </article>
        ))}
      </div>
      {result && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer font-semibold">Важливі обмеження та джерела</summary>
          <ul className="my-3 list-disc space-y-2 pl-5">
            {result.limitations.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
          <p>
            Показано один підтриманий квартал. Розширення горизонту потребує окремої перевірки.
            Діапазон не гарантує майбутніх значень.
          </p>
          {f?.sources.map((s) => (
            <a
              key={s.id}
              className="my-2 block break-words text-blue-600 dark:text-blue-400 underline"
              href={s.url}
              target="_blank"
              rel="noreferrer"
            >
              {s.name}
            </a>
          ))}
          <p className="break-all">
            Версія: {result.version}; чинники: {result.factorVersion}; запуск: {result.runId}
          </p>
        </details>
      )}
      <button
        disabled={!result}
        className="mt-4 rounded border border-app-border px-3 py-2 text-sm disabled:opacity-50"
        onClick={() => void download()}
      >
        CSV цього графіка з чинниками
      </button>
    </section>
  )
}
