import { demandPresentation, gapPeriod } from '../lib/demandChart'
import { useState, useMemo, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  CartesianGrid,
  Legend,
  ReferenceLine,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { AnalysisMode, AnalysisResponse, Granularity, Metric } from '@flowtrip/shared'
import { getRegistry, metricLabels, formatNumber } from '../api/analytics'
import apiClient from '../api/client'
import { AppSidebar } from '../components/layout/AppSidebar'
import { Card } from '../components/ui/card'
const colors = ['#2563eb', '#d97706', '#059669', '#9333ea', '#db2777', '#64748b']
export function comparisonRows(analyses: AnalysisResponse[], normalized: boolean) {
  const map = new Map<string, Record<string, number | string | null>>()
  for (const a of analyses) {
    for (const o of a.observations) {
      const row = map.get(o.periodStart) ?? { period: o.periodStart }
      row[a.region.id] = normalized
        ? (a.activityIndex.points.find((p) => p.periodStart === o.periodStart)?.value ?? null)
        : o.status === 'OBSERVED'
          ? o.value
          : null
      map.set(o.periodStart, row)
    }
    if (!normalized)
      for (const p of a.forecast.points) {
        const row = map.get(p.periodStart) ?? { period: p.periodStart }
        row[`${a.region.id}-forecast`] = p.value
        map.set(p.periodStart, row)
      }
  }
  if (map.size && analyses[0]) {
    const periods = [...map.keys()].sort()
    const span = { annual: 12, quarterly: 3, monthly: 1 }[analyses[0].granularity]
    for (
      const d = new Date(periods[0] + 'T00:00:00Z');
      d.toISOString().slice(0, 10) < periods.at(-1)!;
      d.setUTCMonth(d.getUTCMonth() + span)
    ) {
      const period = d.toISOString().slice(0, 10)
      if (!map.has(period)) map.set(period, { period })
    }
  }
  return [...map.values()].sort((a, b) => String(a.period).localeCompare(String(b.period)))
}
export default function ComparisonPage() {
  const [params] = useSearchParams()
  const [ids, setIds] = useState(() => {
    const selected = params.get('regions')?.split(',').filter(Boolean) ?? []
    return selected.length
      ? Array.from(new Set([...selected, selected[0] === 'odesa' ? 'lviv' : 'odesa'])).slice(0, 6)
      : ['lviv', 'odesa']
  })
  const [metric, setMetric] = useState<Metric>('overnight_stays')
  const [granularity, setGranularity] = useState<Granularity>('annual')
  const [view, setView] = useState('absolute')
  const normalized = view === 'index'
  const [includeArchive, setIncludeArchive] = useState(false)
  const [mode, setMode] = useState<AnalysisMode>('historical')
  const registry = useQuery({ queryKey: ['analytics-registry'], queryFn: getRegistry })
  const modernFrom = registry.data?.sourceCoverage
    ?.filter(
      (c) =>
        !c.sourceId.includes('hotels-2000') &&
        !c.sourceId.startsWith('archive-') &&
        c.metrics.includes(metric) &&
        c.granularities.includes(granularity),
    )
    .map((c) => c.periodStart)
    .filter((p): p is string => !!p)
    .sort()[0]
  const supported = useMemo(
    () =>
      registry.data?.capabilities
        ? (['annual', 'quarterly', 'monthly'] as Granularity[]).filter((g) =>
            ids.every((id) =>
              registry.data?.capabilities?.some(
                (c) => c.regionId === id && c.metric === metric && c.granularities.includes(g),
              ),
            ),
          )
        : (['annual', 'quarterly', 'monthly'] as Granularity[]),
    [registry.data, ids, metric],
  )
  useEffect(() => {
    if (supported.length && !supported.includes(granularity)) setGranularity(supported[0])
  }, [supported, granularity])
  const result = useQuery({
    queryKey: [
      'compare',
      registry.data?.datasetVersion,
      registry.data?.modelVersion,
      ids,
      metric,
      granularity,
      includeArchive,
      modernFrom,
      mode,
    ],
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<{
          analyses: AnalysisResponse[]
          warnings: string[]
          latestComparison?: {
            period: string
            values: Array<{
              regionId: string
              value: number | null
              yoyChangePct: number | null
              activityIndex: number | null
            }>
          }
        }>('/analytics/compare', {
          params: {
            ids: ids.join(','),
            metric,
            granularity,
            mode,
            horizon: 1,
            ...(!includeArchive && modernFrom ? { from: modernFrom } : {}),
          },
          timeout: 120000,
          signal,
        })
      ).data,
    enabled: ids.length >= 2 && supported.includes(granularity),
    retry: false,
  })
  return (
    <main className="min-h-screen bg-app-surface-muted text-app-foreground lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <AppSidebar />
      <div className="min-w-0 space-y-5 p-6">
        <h1 className="text-2xl font-bold">Порівняння регіонів</h1>
        <Card className="space-y-4 p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <label className="flex min-w-0 flex-col gap-2 text-xs text-app-muted">
              Показник
              <select
                aria-label="Показник"
                className="w-full min-w-0 rounded-lg border border-app-border bg-app-surface px-3 py-2 text-sm text-app-foreground"
                value={metric}
                onChange={(e) => setMetric(e.target.value as Metric)}
              >
                {registry.data?.metrics.map((m) => (
                  <option key={m} value={m}>
                    {metricLabels[m]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-2 text-xs text-app-muted">
              Періодичність
              <select
                className="w-full min-w-0 rounded-lg border border-app-border bg-app-surface px-3 py-2 text-sm text-app-foreground"
                value={granularity}
                onChange={(e) => setGranularity(e.target.value as Granularity)}
              >
                {supported.map((g) => (
                  <option key={g} value={g}>
                    {g === 'annual' ? 'Річна' : g === 'quarterly' ? 'Квартальна' : 'Місячна'}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-2 text-xs text-app-muted">
              Відображення{' '}
              <select
                aria-label="Порівняльний показник"
                className="w-full min-w-0 rounded-lg border border-app-border bg-app-surface px-3 py-2 text-sm text-app-foreground"
                value={view}
                onChange={(e) => setView(e.target.value)}
              >
                <option value="absolute">Абсолютні значення</option>
                <option value="index">Індекс, 2019 = 100</option>
                <option value="change">Зміна рік до року, %</option>
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-2 text-xs text-app-muted">
              Режим
              <select
                className="w-full min-w-0 rounded-lg border border-app-border bg-app-surface px-3 py-2 text-sm text-app-foreground"
                value={mode}
                onChange={(e) => setMode(e.target.value as AnalysisMode)}
              >
                <option value="historical">Історія</option>
                <option value="projection">Орієнтовний прогноз</option>
                <option value="forecast">Прогноз із перевіркою</option>
                <option value="scenarios">Сценарії</option>
              </select>
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={includeArchive}
              onChange={(e) => setIncludeArchive(e.target.checked)}
            />{' '}
            Показати старий готельний архів (інше охоплення)
          </label>
          <details className="rounded-lg border border-app-border p-3">
            <summary className="cursor-pointer text-sm font-semibold">
              Регіони ({ids.length}/6):{' '}
              {registry.data?.regions
                .filter((r) => ids.includes(r.id))
                .map((r) => r.name)
                .join(', ')}
            </summary>
            <div className="mt-3 flex flex-wrap gap-3">
              {registry.data?.regions
                .filter((r) => r.id !== 'ukraine-total')
                .map((r) => (
                  <label key={r.id} className="text-sm">
                    <input
                      type="checkbox"
                      checked={ids.includes(r.id)}
                      disabled={!ids.includes(r.id) && ids.length >= 6}
                      onChange={(e) =>
                        setIds(e.target.checked ? [...ids, r.id] : ids.filter((id) => id !== r.id))
                      }
                    />{' '}
                    {r.name}
                  </label>
                ))}
            </div>
          </details>
        </Card>
        {supported.length === 0 && (
          <p role="status">
            Для вибраних регіонів немає спільного опублікованого ряду цієї метрики. Оберіть інші
            регіони або показник.
          </p>
        )}
        {ids.length < 2 && <p>Оберіть від двох до шести регіонів.</p>}
        {result.isFetching && <p role="status">Завантаження…</p>}
        {result.isError && (
          <p role="alert">Порівняння недоступне. Перевірте сервер або оберіть історичний режим.</p>
        )}
        {result.data && !result.isFetching && (
          <>
            <section
              className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
              aria-label="Підсумки порівняння"
            >
              {result.data.analyses.map((a) => {
                const snapshot = result.data.latestComparison?.values.find(
                  (r) => r.regionId === a.region.id,
                )
                const value =
                  view === 'change'
                    ? snapshot?.yoyChangePct
                    : view === 'index'
                      ? snapshot?.activityIndex
                      : snapshot?.value
                return (
                  <Card key={a.region.id} className="p-4">
                    <h2 className="font-semibold">{a.region.name}</h2>
                    <p className="mt-2 text-2xl font-bold">
                      {formatNumber(value)}
                      {view === 'change' && value !== null && value !== undefined ? '%' : ''}
                    </p>
                    <p className="text-xs text-app-muted">
                      {result.data.latestComparison?.period ?? 'Спільний період недоступний'} ·{' '}
                      {view === 'change'
                        ? 'До порівнянного періоду попереднього року'
                        : view === 'index'
                          ? 'Індекс, 2019 = 100'
                          : metricLabels[a.metric]}
                    </p>
                  </Card>
                )
              })}
            </section>
            <Card className="p-5">
              <p className="text-sm">
                Одиниці:{' '}
                {normalized
                  ? 'індекс активності, 2019 = 100'
                  : view === 'change'
                    ? 'відсотки'
                    : `${metricLabels[metric]} · кількість`}
                . Індекс не порівнює періоди зі зміненим територіальним охопленням.
              </p>
              {result.data.warnings.map((w) => (
                <p key={w} className="mt-2 text-sm text-app-muted">
                  {w}
                </p>
              ))}
              {view !== 'change' && (
                <div className="relative mt-5 h-[400px] overflow-hidden">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={comparisonRows(result.data.analyses, normalized)}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis
                        dataKey="period"
                        tickFormatter={(p) => gapPeriod(String(p), granularity)}
                        minTickGap={28}
                        padding={{ left: 10, right: 18 }}
                      />
                      <YAxis width={85} />
                      <Tooltip />
                      {!normalized &&
                        result.data.analyses.flatMap((a, i) =>
                          demandPresentation(
                            comparisonRows([a], false).map((r) => ({
                              period: String(r.period),
                              observed:
                                typeof r[a.region.id] === 'number' ? Number(r[a.region.id]) : null,
                              forecast:
                                typeof r[`${a.region.id}-forecast`] === 'number'
                                  ? Number(r[`${a.region.id}-forecast`])
                                  : null,
                            })),
                          ).connectors.map((c) => (
                            <ReferenceLine
                              key={`${a.region.id}-${c.to.x}`}
                              segment={[c.from, c.to]}
                              stroke={colors[i]}
                              strokeDasharray="6 5"
                              strokeOpacity={0.65}
                            />
                          )),
                        )}
                      <Legend />
                      {result.data.analyses.flatMap((a, i) => [
                        <Line
                          type="linear"
                          key={a.region.id}
                          dataKey={a.region.id}
                          name={a.region.name}
                          stroke={colors[i]}
                          connectNulls={false}
                          isAnimationActive={false}
                        />,
                        ...(!normalized && a.forecast.points.length > 0
                          ? [
                              <Line
                                key={`${a.region.id}-forecast`}
                                dataKey={`${a.region.id}-forecast`}
                                name={`${a.region.name}: прогноз`}
                                stroke={colors[i]}
                                strokeDasharray="6 4"
                                connectNulls={false}
                                isAnimationActive={false}
                              />,
                            ]
                          : []),
                      ])}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
            <details className="rounded-xl border border-app-border bg-app-surface p-5">
              <summary>Покриття, статуси й обмеження</summary>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr>
                      <th>Регіон</th>
                      <th>Останній період</th>
                      <th>Значення</th>
                      <th>Прогноз</th>
                      <th>Покриття</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.data.analyses.map((a) => (
                      <tr key={a.region.id}>
                        <td>{a.region.name}</td>
                        <td>{a.latestObservedPeriod ?? '—'}</td>
                        <td>{formatNumber(a.summary.latestValue)}</td>
                        <td>
                          {a.forecast.status}: {a.forecast.reasons.join(' ')}
                        </td>
                        <td>
                          {a.observations
                            .map((o) => `${o.periodStart.slice(0, 4)}: ${o.status}`)
                            .join('; ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        )}
      </div>
    </main>
  )
}
