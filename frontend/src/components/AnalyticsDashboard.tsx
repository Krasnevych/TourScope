import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { AnalysisMode, AnalysisResponse, Granularity, Metric } from '@flowtrip/shared'
import {
  analyze,
  downloadRun,
  formatNumber,
  getRegistry,
  metricLabels,
  saveReport,
} from '../api/analytics'
import { AppSidebar, AppBrandLink } from './layout/AppSidebar'
import { ThemeToggle } from './ui/theme-toggle'
import { Card } from './ui/card'

export function chartRows(a: AnalysisResponse) {
  return [
    ...a.observations.map((o) => ({
      period: o.periodStart,
      observed: o.status === 'OBSERVED' ? o.value : null,
      estimate: o.status === 'ESTIMATED' ? o.value : null,
      forecast: null as number | null,
      interval: undefined as [number, number] | undefined,
      status: o.status,
    })),
    ...a.forecast.points.map((p) => ({
      period: p.periodStart,
      observed: null,
      estimate: p.status === 'ESTIMATED' ? p.value : null,
      forecast: p.status === 'FORECAST' ? p.value : null,
      interval:
        p.lowerBound === null || p.upperBound === null
          ? undefined
          : ([p.lowerBound, p.upperBound] as [number, number]),
      status: p.status,
    })),
  ]
}
const inputClass =
  'rounded-lg border border-app-border bg-app-surface px-3 py-2 text-sm text-app-foreground'
const modes: Array<[AnalysisMode, string]> = [
  ['historical', 'Історія'],
  ['nowcast', 'Оцінка неопублікованих періодів'],
  ['forecast', 'Прогноз'],
  ['scenarios', 'Сценарії'],
]
export function DataPanel({ a }: { a: AnalysisResponse }) {
  return (
    <Card className="p-5">
      <h2 className="text-lg font-bold">Дані та методологія</h2>
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-app-muted">Останній період зі спостереженням</dt>
          <dd>{a.latestObservedPeriod ?? 'Немає спостережень'}</dd>
        </div>
        <div>
          <dt className="text-app-muted">Дата публікації / оновлення джерела</dt>
          <dd>{a.latestPublicationDate ?? 'Невідома'}</dd>
        </div>
        <div>
          <dt className="text-app-muted">Метрика та одиниці</dt>
          <dd>
            {metricLabels[a.metric]} · {a.unit} · {a.granularity}
          </dd>
        </div>
        <div>
          <dt className="text-app-muted">Модель</dt>
          <dd>
            {a.forecast.modelId ?? 'Числовий прогноз недоступний'} · v{a.forecast.modelVersion}
          </dd>
        </div>
        <div>
          <dt className="text-app-muted">Час розрахунку</dt>
          <dd>{a.forecast.generatedAt}</dd>
        </div>
        <div>
          <dt className="text-app-muted">Навчальний період</dt>
          <dd>{a.forecast.trainingPeriod?.join(' — ') ?? 'Недостатньо даних'}</dd>
        </div>
      </dl>
      {a.sources.map((s) => (
        <div key={s.id} className="mt-4 text-sm">
          <a className="text-blue-600 underline" href={s.url} target="_blank" rel="noreferrer">
            {s.name}
          </a>
          <p>{s.methodology}</p>
          <p className="mt-2 text-app-muted">
            Юридичні особи та відокремлені підрозділи. ФОП не включені. Ночівлі не дорівнюють
            кількості унікальних туристів.
          </p>
        </div>
      ))}
      <details className="mt-4 text-sm">
        <summary className="cursor-pointer font-semibold">Обмеження, походження та версія</summary>
        <p className="mt-3 break-all">
          Dataset: {a.datasetVersion}; run: {a.runId}
        </p>
        <ul className="list-disc space-y-2 pl-5">
          {[...a.limitations, ...a.forecast.limitations].map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
        <p>{a.forecast.intervalMethod}</p>
      </details>
    </Card>
  )
}
export function AnalyticsDashboard() {
  const [regionId, setRegion] = useState('lviv')
  const [metric, setMetric] = useState<Metric>('overnight_stays')
  const [granularity, setGranularity] = useState<Granularity>('annual')
  const [mode, setMode] = useState<AnalysisMode>('historical')
  const [horizon, setHorizon] = useState(1)
  const [scenario, setScenario] = useState('baseline')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [message, setMessage] = useState('')
  const registry = useQuery({ queryKey: ['analytics-registry'], queryFn: getRegistry })
  const query = useQuery({
    queryKey: ['analytics', regionId, metric, granularity, mode, horizon, scenario, from, to],
    queryFn: () =>
      analyze({
        regionId,
        metric,
        granularity,
        mode,
        horizon,
        ...(mode === 'scenarios' ? { scenario } : {}),
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
      }),
    enabled: !!registry.data,
    retry: false,
    staleTime: 60000,
  })
  const a = query.data
  async function action(fn: () => Promise<unknown>) {
    try {
      await fn()
      setMessage('Готово')
    } catch {
      setMessage('Операція не виконана. Перевірте доступність сервера.')
    }
  }
  return (
    <main className="min-h-screen bg-app-surface-muted text-app-foreground">
      <div className="lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
        <AppSidebar />
        <div className="min-w-0">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-app-border bg-app-surface px-6 py-5">
            <div>
              <div className="lg:hidden">
                <AppBrandLink />
              </div>
              <h1 className="text-2xl font-bold">Регіональна аналітика</h1>
              <p className="mt-1 text-sm text-app-muted">
                Перевірені спостереження. Прозорі обмеження прогнозу.
              </p>
            </div>
            <ThemeToggle />
          </header>
          <div className="mx-auto grid max-w-[1440px] gap-5 p-4 sm:p-6">
            <Card className="flex flex-wrap gap-4 p-5">
              <label className="grid gap-1 text-sm">
                Регіон
                <select
                  className={inputClass}
                  value={regionId}
                  onChange={(e) => setRegion(e.target.value)}
                >
                  {registry.data?.regions.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-sm">
                Показник
                <select
                  className={inputClass}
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
              <label className="grid gap-1 text-sm">
                Періодичність
                <select
                  className={inputClass}
                  value={granularity}
                  onChange={(e) => {
                    setGranularity(e.target.value as Granularity)
                    setHorizon(1)
                  }}
                >
                  <option value="annual">Річна</option>
                  <option value="quarterly">Квартальна</option>
                  <option value="monthly">Місячна</option>
                </select>
              </label>
              <label className="grid gap-1 text-sm">
                Від
                <input
                  aria-label="Від"
                  type="date"
                  className={inputClass}
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>
              <label className="grid gap-1 text-sm">
                До
                <input
                  aria-label="До"
                  type="date"
                  className={inputClass}
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </label>
            </Card>
            <div role="tablist" aria-label="Режим аналізу" className="flex flex-wrap gap-2">
              {modes.map(([id, label]) => (
                <button
                  key={id}
                  role="tab"
                  aria-selected={mode === id}
                  className={`${inputClass} ${mode === id ? 'border-amber-500 font-bold' : ''}`}
                  onClick={() => setMode(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            {mode !== 'historical' && (
              <Card className="flex flex-wrap gap-4 p-4">
                <label className="grid gap-1 text-sm">
                  Горизонт ({granularity})
                  <select
                    className={inputClass}
                    value={horizon}
                    onChange={(e) => setHorizon(Number(e.target.value))}
                  >
                    {(granularity === 'annual'
                      ? [1, 2]
                      : granularity === 'quarterly'
                        ? [1, 2, 4]
                        : [1, 3, 6, 12]
                    ).map((h) => (
                      <option key={h}>{h}</option>
                    ))}
                  </select>
                </label>
                {mode === 'scenarios' && (
                  <label className="grid gap-1 text-sm">
                    Умовний сценарій
                    <select
                      className={inputClass}
                      value={scenario}
                      onChange={(e) => setScenario(e.target.value)}
                    >
                      <option value="baseline">Базовий</option>
                      <option value="optimistic">Оптимістичний</option>
                      <option value="pessimistic">Песимістичний</option>
                    </select>
                  </label>
                )}
                <p className="max-w-2xl text-sm text-app-muted">
                  Сценарії потребують перевірених залежностей між вимірюваними умовами та попитом.
                  Система не прогнозує військові події чи завершення війни.
                </p>
              </Card>
            )}
            {(registry.isError || query.isError) && (
              <Card className="p-6" role="alert">
                Не вдалося отримати дані. Історія доступна незалежно від прогнозного сервісу;
                спробуйте режим «Історія».
                <button className="ml-3 underline" onClick={() => void query.refetch()}>
                  Повторити
                </button>
              </Card>
            )}
            {query.isFetching && <p role="status">Завантаження перевірених даних…</p>}
            {a && !query.isFetching && (
              <>
                <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {[
                    [
                      `Останнє видиме спостереження · ${a.summary.latestValuePeriod ?? '—'}`,
                      formatNumber(a.summary.latestValue),
                    ],
                    [
                      'Зміна за рік, порівнянне охоплення',
                      a.summary.yoyChangePct === null
                        ? 'Немає порівнянних даних'
                        : `${formatNumber(a.summary.yoyChangePct)}%`,
                    ],
                    ['Середній прогноз за період', formatNumber(a.summary.forecastAverage)],
                    ['Сума прогнозу', formatNumber(a.summary.forecastTotal)],
                  ].map(([title, value]) => (
                    <Card key={title} className="p-5">
                      <p className="text-sm text-app-muted">{title}</p>
                      <p className="mt-3 text-2xl font-bold">{value}</p>
                      <p className="mt-2 text-xs text-app-muted">
                        {metricLabels[a.metric]} · {a.unit}
                      </p>
                    </Card>
                  ))}
                </section>
                {mode !== 'historical' && a.forecast.status !== 'OK' && (
                  <Card className="border-amber-400 p-5" role="status">
                    <h2 className="font-bold">
                      Недостатньо даних для надійного числового результату
                    </h2>
                    <ul className="mt-3 list-disc space-y-2 pl-5 text-sm">
                      {a.forecast.reasons.map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                  </Card>
                )}
                <Card className="p-5">
                  <h2 className="text-lg font-bold">
                    {metricLabels[a.metric]} — {a.region.name}
                  </h2>
                  <p className="my-2 text-sm text-app-muted">
                    Пропуски та конфіденційні значення не замінюються нулями. Лінії не з’єднують
                    пропущені періоди.
                  </p>
                  {a.observations.length || a.forecast.points.length ? (
                    <div className="h-[360px] w-full" aria-label="Графік спостережень і прогнозу">
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={chartRows(a)}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="period" />
                          <YAxis width={85} tickFormatter={(n) => formatNumber(n)} />
                          <Tooltip
                            formatter={(v) =>
                              Array.isArray(v)
                                ? v.map((x) => formatNumber(Number(x))).join(' — ')
                                : formatNumber(Number(v))
                            }
                          />
                          <Legend />
                          <Area
                            dataKey="interval"
                            name="Інтервал прогнозу (рівень у таблиці)"
                            fill="#fbbf24"
                            fillOpacity={0.2}
                            stroke="none"
                            connectNulls={false}
                          />
                          <Line
                            dataKey="observed"
                            name="Спостереження"
                            stroke="#2563eb"
                            strokeWidth={2}
                            dot={{ r: 3 }}
                            connectNulls={false}
                          />
                          <Line
                            dataKey="estimate"
                            name="Оцінка"
                            stroke="#a855f7"
                            strokeDasharray="4 4"
                            connectNulls={false}
                          />
                          <Line
                            dataKey="forecast"
                            name="Прогноз"
                            stroke="#d97706"
                            strokeDasharray="7 4"
                            connectNulls={false}
                          />
                          {a.events.map((e) => (
                            <ReferenceLine
                              key={e.date}
                              x={granularity === 'annual' ? `${e.date.slice(0, 4)}-01-01` : e.date}
                              label={e.date.slice(0, 4)}
                              stroke="#94a3b8"
                              strokeDasharray="2 4"
                            />
                          ))}
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <p className="py-12 text-app-muted">
                      Для цього регіону, показника й періодичності перевірених спостережень немає.
                    </p>
                  )}
                  <details className="mt-3 text-sm">
                    <summary>Документовані структурні зміни</summary>
                    {a.events.map((e) => (
                      <p key={e.date} className="mt-2">
                        {e.date}:{' '}
                        <a
                          href={e.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="underline"
                        >
                          {e.label}
                        </a>
                      </p>
                    ))}
                  </details>
                </Card>
                <DataPanel a={a} />
                {a.forecast.evaluations.length > 0 && (
                  <Card className="overflow-x-auto p-5">
                    <h2 className="font-bold">Хронологічна перевірка моделей</h2>
                    <p className="my-2 text-sm text-app-muted">
                      Оцінка на переглянутих історичних даних. Мала кількість перевірок не доводить
                      придатність прогнозу.
                    </p>
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr>
                          {[
                            'Модель',
                            'Горизонт',
                            'Перевірки',
                            'MAE',
                            'MASE',
                            'MAE базової',
                            'sMAPE',
                            'Покриття інтервалу',
                          ].map((x) => (
                            <th key={x} className="p-2">
                              {x}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {a.forecast.evaluations.map((e) => (
                          <tr
                            key={`${e.modelId}-${e.horizon}`}
                            className="border-t border-app-border"
                          >
                            <td className="p-2">{e.modelId}</td>
                            <td>{e.horizon}</td>
                            <td>{e.folds}</td>
                            <td>{e.folds ? formatNumber(e.metrics.mae) : '—'}</td>
                            <td>{e.folds ? formatNumber(e.metrics.mase) : '—'}</td>
                            <td>{e.folds ? formatNumber(e.baselineMAE) : '—'}</td>
                            <td>{e.folds ? formatNumber(e.metrics.smape) : '—'}</td>
                            <td>{formatNumber(e.metrics.intervalCoverage)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </Card>
                )}
                <Card className="overflow-x-auto p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-bold">Значення та статуси</h2>
                    <div className="flex gap-2">
                      <button
                        className={inputClass}
                        onClick={() => void action(() => downloadRun(a.runId, 'csv'))}
                      >
                        CSV
                      </button>
                      <button
                        className={inputClass}
                        onClick={() => void action(() => downloadRun(a.runId, 'pdf'))}
                      >
                        PDF
                      </button>
                      <button
                        className={inputClass}
                        onClick={() =>
                          void action(() =>
                            saveReport(a.runId, `${a.region.name} · ${metricLabels[a.metric]}`),
                          )
                        }
                      >
                        Зберегти звіт
                      </button>
                    </div>
                  </div>
                  <p role="status" className="my-2 text-sm">
                    {message}
                  </p>
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr>
                        {[
                          'Період',
                          'Значення',
                          'Статус',
                          'Нижня межа',
                          'Верхня межа',
                          'Рівень',
                        ].map((x) => (
                          <th key={x} className="p-2">
                            {x}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {a.observations.map((o) => (
                        <tr key={o.id} className="border-t border-app-border">
                          <td className="p-2">
                            {o.periodStart} — {o.periodEnd}
                          </td>
                          <td>{formatNumber(o.value)}</td>
                          <td>{o.status}</td>
                          <td>—</td>
                          <td>—</td>
                          <td>—</td>
                        </tr>
                      ))}
                      {a.forecast.points.map((p) => (
                        <tr key={p.periodStart} className="border-t border-app-border">
                          <td className="p-2">
                            {p.periodStart} — {p.periodEnd}
                          </td>
                          <td>{formatNumber(p.value)}</td>
                          <td>{p.status}</td>
                          <td>{formatNumber(p.lowerBound)}</td>
                          <td>{formatNumber(p.upperBound)}</td>
                          <td>{formatNumber(p.intervalLevel)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>
              </>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
