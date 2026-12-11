import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  CartesianGrid,
  Legend,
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
  return [...map.values()].sort((a, b) => String(a.period).localeCompare(String(b.period)))
}
export default function ComparisonPage() {
  const [ids, setIds] = useState(['lviv', 'odesa'])
  const [metric, setMetric] = useState<Metric>('overnight_stays')
  const [granularity, setGranularity] = useState<Granularity>('annual')
  const [normalized, setNormalized] = useState(false)
  const [mode, setMode] = useState<AnalysisMode>('historical')
  const registry = useQuery({ queryKey: ['analytics-registry'], queryFn: getRegistry })
  const result = useQuery({
    queryKey: ['compare', ids, metric, granularity, mode],
    queryFn: async () =>
      (
        await apiClient.get<{ analyses: AnalysisResponse[]; warnings: string[] }>(
          '/analytics/compare',
          {
            params: { ids: ids.join(','), metric, granularity, mode, horizon: 1 },
            timeout: 120000,
          },
        )
      ).data,
    enabled: ids.length >= 2,
    retry: false,
  })
  return (
    <main className="min-h-screen bg-app-surface-muted text-app-foreground lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <AppSidebar />
      <div className="min-w-0 space-y-5 p-6">
        <h1 className="text-2xl font-bold">Порівняння регіонів</h1>
        <Card className="space-y-4 p-5">
          <div className="flex flex-wrap gap-4">
            <label>
              Показник
              <select
                aria-label="Показник"
                className="ml-2 bg-app-surface"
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
            <label>
              Періодичність
              <select
                className="ml-2 bg-app-surface"
                value={granularity}
                onChange={(e) => setGranularity(e.target.value as Granularity)}
              >
                <option value="annual">Річна</option>
                <option value="monthly">Місячна</option>
                <option value="quarterly">Квартальна</option>
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={normalized}
                onChange={(e) => setNormalized(e.target.checked)}
              />{' '}
              Індекс, 2019 = 100
            </label>
            <label>
              Режим
              <select
                className="ml-2 bg-app-surface"
                value={mode}
                onChange={(e) => setMode(e.target.value as AnalysisMode)}
              >
                <option value="historical">Історія</option>
                <option value="forecast">Прогноз</option>
                <option value="scenarios">Сценарії</option>
              </select>
            </label>
          </div>
          <div className="flex flex-wrap gap-3">
            {registry.data?.regions.map((r) => (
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
        </Card>
        {ids.length < 2 && <p>Оберіть від двох до шести регіонів.</p>}
        {result.isFetching && <p role="status">Завантаження…</p>}
        {result.isError && (
          <p role="alert">Порівняння недоступне. Перевірте сервер або оберіть історичний режим.</p>
        )}
        {result.data && !result.isFetching && (
          <>
            <Card className="p-5">
              <p className="text-sm">
                Одиниці:{' '}
                {normalized ? 'індекс активності, 2019 = 100' : `${metricLabels[metric]} · count`}.
                Індекс не порівнює періоди зі зміненим територіальним охопленням.
              </p>
              {result.data.warnings.map((w) => (
                <p key={w} className="mt-2 text-sm text-app-muted">
                  {w}
                </p>
              ))}
              <div className="mt-5 h-[400px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={comparisonRows(result.data.analyses, normalized)}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="period" />
                    <YAxis width={85} />
                    <Tooltip />
                    <Legend />
                    {result.data.analyses.flatMap((a, i) => [
                      <Line
                        key={a.region.id}
                        dataKey={a.region.id}
                        name={a.region.name}
                        stroke={colors[i]}
                        connectNulls={false}
                      />,
                      ...(!normalized
                        ? [
                            <Line
                              key={`${a.region.id}-forecast`}
                              dataKey={`${a.region.id}-forecast`}
                              name={`${a.region.name}: прогноз`}
                              stroke={colors[i]}
                              strokeDasharray="6 4"
                              connectNulls={false}
                            />,
                          ]
                        : []),
                    ])}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card className="overflow-x-auto p-5">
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
            </Card>
          </>
        )}
      </div>
    </main>
  )
}
