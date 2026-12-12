import { demandPresentation, gapPeriod } from '../lib/demandChart'
import { MultifactorGraph } from './MultifactorGraph'
import { useSearchParams, Link } from 'react-router-dom'
import apiClient from '../api/client'
import { UkraineMap, type MapMode, type MapValue } from './UkraineMap'
import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Area,
  CartesianGrid,
  ErrorBar,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ReferenceArea,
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
  const rows = [
    ...a.observations.map((o) => ({
      period: o.periodStart,
      observed: o.status === 'OBSERVED' ? o.value : null,
      estimate: o.status === 'ESTIMATED' ? o.value : null,
      forecast: null as number | null,
      interval: undefined as [number, number] | undefined,
      forecastInterval: undefined as [number, number] | undefined,
      status: o.status,
    })),
    ...a.forecast.points.map((p) => ({
      period: p.periodStart,
      observed: null,
      estimate: p.status === 'ESTIMATED' ? p.value : null,
      forecast: p.status === 'FORECAST' ? p.value : null,
      forecastInterval: p.intervalOffsets,
      interval:
        p.lowerBound === null || p.upperBound === null
          ? undefined
          : ([p.lowerBound, p.upperBound] as [number, number]),
      status: p.status,
    })),
  ]
  if (rows.length) {
    const span = { annual: 12, quarterly: 3, monthly: 1 }[a.granularity]
    const last = rows
      .map((r) => r.period)
      .sort()
      .at(-1)!
    const present = new Set(rows.map((r) => r.period))
    for (
      const d = new Date(rows[0].period + 'T00:00:00Z');
      d.toISOString().slice(0, 10) < last;
      d.setUTCMonth(d.getUTCMonth() + span)
    ) {
      const period = d.toISOString().slice(0, 10)
      if (!present.has(period))
        rows.push({
          period,
          observed: null,
          estimate: null,
          forecast: null,
          interval: undefined,
          forecastInterval: undefined,
          status: 'MISSING',
        })
    }
  }
  return rows.sort((a, b) => a.period.localeCompare(b.period))
}
const modelNames: Record<string, string> = {
  last_value: 'стабільний рівень',
  historical_mean: 'середній рівень',
  drift: 'тренд',
  damped_trend: 'згасаючий тренд',
  seasonal_naive: 'сезонний профіль',
}
const modes: Array<[AnalysisMode, string]> = [
  ['historical', 'Історія'],
  ['nowcast', 'Оцінка неопублікованих періодів'],
  ['projection', 'Прогноз'],
  ['forecast', 'Прогноз із перевіркою'],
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
            {a.forecast.modelId
              ? `${a.forecast.modelId} · v${a.forecast.modelVersion}`
              : a.mode === 'historical'
                ? 'Історичні спостереження — модель не застосовується'
                : `Числовий прогноз недоступний · двигун v${a.forecast.modelVersion}`}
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
            Охоплення залежить від джерела: Держстат — юридичні особи; податкові декларації — також
            ФОП. Ночівлі не дорівнюють кількості унікальних туристів.
          </p>
        </div>
      ))}
      {a.forecast.crossMetricExperiment && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer font-semibold">
            Спільний багатофакторний розрахунок усіх показників
          </summary>
          <p className="mt-2">
            Входи:{' '}
            {a.forecast.crossMetricExperiment.usedMetrics.map((m) => metricLabels[m]).join(', ')};
            курс, інфляція та погода. Показники не підсумовуються і не перетворюються на туристів.
          </p>
          {a.forecast.crossMetricExperiment.points.map((p) => (
            <p key={p.periodStart} className="mt-2 font-semibold">
              {displayPeriod(p.periodStart, a.granularity)}: {formatNumber(p.value)} ·{' '}
              {metricLabels[a.metric]}
            </p>
          ))}
          {a.forecast.crossMetricExperiment.limitations.map((l) => (
            <p key={l} className="mt-2 text-app-muted">
              {l}
            </p>
          ))}
          <p>
            Наявних часових контрольних вікон: {a.forecast.crossMetricExperiment.validationFolds}.
            Це окремий неперевірений кандидат; основний прогноз обрано з простих методів.
          </p>
        </details>
      )}
      <details className="mt-4 text-sm">
        <summary className="cursor-pointer font-semibold">Обмеження, походження та версія</summary>
        <p className="mt-3 break-all">
          Dataset: {a.datasetVersion}; run: {a.runId}
        </p>
        <ul className="list-disc space-y-2 pl-5">
          {[...a.limitations, ...a.forecast.limitations, ...a.forecast.reasons].map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
        <p>{a.forecast.intervalMethod}</p>
      </details>
    </Card>
  )
}
interface Intelligence {
  historicalTotal: number | null
  historicalPeriod: [string, string] | null
  historicalTotalIsPartial: boolean
  observedCount: number
  missingCount: number
  forecastChangePct: number | null
  forecastPeak: { periodStart: string; value: number } | null
  forecastLowest: { periodStart: string; value: number } | null
  seasonality: Array<{ month: number; value: number; samples: number }>
  seasonalityLimitation: string | null
  insights: string[]
}
interface MapResponse {
  rankings?: { highest: MapValue[]; lowest: MapValue[] }
  regions: MapValue[]
  periodLabel: string
  warnings: string[]
}
export function displayPeriod(date: string | null | undefined, granularity: Granularity): string {
  if (!date) return 'Немає спостережень'
  const year = date.slice(0, 4)
  if (granularity === 'annual') return `${year} р.`
  if (granularity === 'quarterly') return `${Math.ceil(Number(date.slice(5, 7)) / 3)} кв. ${year}`
  return new Intl.DateTimeFormat('uk-UA', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(date))
}
export function AnalyticsDashboard() {
  const [params, setParams] = useSearchParams()
  const [regionId, setRegion] = useState(params.get('region') ?? 'ukraine-total')
  const [metric, setMetric] = useState<Metric>((params.get('metric') ?? 'arrivals') as Metric)
  const [granularity, setGranularity] = useState<Granularity>(
    (params.get('resolution') ?? 'annual') as Granularity,
  )
  const [mode, setMode] = useState<AnalysisMode>(
    (params.get('mode') ?? 'projection') as AnalysisMode,
  )
  const [horizon, setHorizon] = useState(Number(params.get('horizon') ?? 1))
  const [includeArchive, setIncludeArchive] = useState(params.get('archive') === '1')
  const [from, setFrom] = useState(params.get('from') ?? '')
  const [to, setTo] = useState(params.get('to') ?? '')
  const [scenario, setScenario] = useState('baseline')
  const [mapMode, setMapMode] = useState<MapMode>('observed')
  const [rankingOrder, setRankingOrder] = useState<'highest' | 'lowest'>('highest')
  const [message, setMessage] = useState('')
  const [expanded, setExpanded] = useState(false)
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
  const effectiveFrom = from || (!includeArchive ? modernFrom : undefined)
  useEffect(() => {
    if (registry.data && !registry.data.regions.some((r) => r.id === regionId))
      setRegion(registry.data.regions[0]?.id ?? 'ukraine-total')
  }, [registry.data, regionId])
  useEffect(() => {
    setParams(
      {
        region: regionId,
        metric,
        resolution: granularity,
        mode,
        horizon: String(horizon),
        ...(from ? { from } : {}),
        ...(includeArchive ? { archive: '1' } : {}),
        ...(to ? { to } : {}),
      },
      { replace: true },
    )
  }, [regionId, metric, granularity, mode, horizon, from, to, includeArchive, setParams])
  const options = {
    regionId,
    metric,
    granularity,
    mode,
    horizon,
    ...(mode === 'scenarios' ? { scenario } : {}),
    ...(effectiveFrom ? { from: effectiveFrom } : {}),
    ...(to ? { to } : {}),
  }
  const query = useQuery({
    queryKey: ['analytics', registry.data?.datasetVersion, registry.data?.modelVersion, options],
    queryFn: ({ signal }) => analyze(options, signal),
    enabled: !!registry.data,
    retry: false,
    staleTime: 60000,
  })
  const map = useQuery({
    queryKey: ['analytics-map', registry.data?.datasetVersion, metric, granularity, from, to],
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<MapResponse>('/analytics/map', {
          params: { metric, granularity, ...(from ? { from } : {}), ...(to ? { to } : {}) },
          signal,
        })
      ).data,
    enabled: !!registry.data,
    retry: false,
    staleTime: 300000,
  })
  useEffect(() => {
    if (
      mode === 'forecast' &&
      !query.isFetching &&
      query.data?.forecast.status === 'INSUFFICIENT_DATA'
    )
      setMode('projection')
  }, [mode, query.isFetching, query.data])
  const a = query.data
  const chartData = a ? chartRows(a) : []
  const presentation = demandPresentation(chartData)
  const intelligence = (a as (AnalysisResponse & { intelligence?: Intelligence }) | undefined)
    ?.intelligence
  const available = (
    registry.data as typeof registry.data & {
      capabilities?: Array<{ regionId: string; metric: Metric; granularities: Granularity[] }>
    }
  )?.capabilities
  const supportedResolutions = useMemo(
    () =>
      available
        ? Array.from(
            new Set(
              available
                .filter((r) => r.regionId === regionId && r.metric === metric)
                .flatMap((r) => r.granularities),
            ),
          )
        : ['annual', 'monthly', 'quarterly'],
    [available, regionId, metric],
  )
  useEffect(() => {
    if (supportedResolutions.length && !supportedResolutions.includes(granularity))
      setGranularity(supportedResolutions[0] as Granularity)
  }, [granularity, supportedResolutions])
  async function action(fn: () => Promise<unknown>) {
    try {
      await fn()
      setMessage('Готово')
    } catch {
      setMessage('Не вдалося виконати дію. Спробуйте ще раз.')
    }
  }
  function reset() {
    setRegion('ukraine-total')
    setMetric('arrivals')
    setGranularity('annual')
    setMode('historical')
    setHorizon(1)
    setFrom('')
    setTo('')
    setIncludeArchive(false)
  }
  const period = a ? displayPeriod(a.summary.latestValuePeriod, a.granularity) : 'Завантаження…'
  const stockMetric = ['establishments', 'bed_places', 'rooms'].includes(metric)
  const cards = [
    {
      label: stockMetric ? 'Історичні показники' : 'Історичний попит',
      value: intelligence?.historicalTotal,
      period:
        intelligence?.historicalPeriod?.map((p) => displayPeriod(p, granularity)).join(' — ') ??
        'Обраний період',
      tag: intelligence?.historicalTotalIsPartial ? 'Обмеження даних' : 'Зафіксовано',
    },
    {
      label: stockMetric ? 'Останній показник' : 'Останній відомий попит',
      value: a?.summary.latestValue,
      period,
      tag: 'Спостереження',
    },
    {
      label: stockMetric ? 'Прогноз показника' : 'Очікуваний попит',
      value: stockMetric ? a?.summary.forecastLevel : a?.summary.forecastTotal,
      period:
        stockMetric && a?.summary.forecastLevelPeriod
          ? displayPeriod(a.summary.forecastLevelPeriod, granularity)
          : `Обраний горизонт: ${horizon} ${granularity === 'annual' ? 'р.' : granularity === 'quarterly' ? 'кв.' : 'міс.'}`,
      tag: a?.forecast.kind === 'EXPLORATORY' ? 'Орієнтовний прогноз' : 'Прогноз',
    },
    {
      label: 'Очікувана зміна',
      value: intelligence?.forecastChangePct,
      period: 'До порівнянного періоду',
      tag: 'Порівняння',
      percent: true,
    },
  ]
  return (
    <main className="ts-app text-app-foreground">
      <div className="lg:grid lg:grid-cols-[224px_minmax(0,1fr)]">
        <AppSidebar />
        <div className="min-w-0">
          <header className="ts-header">
            <div>
              <div className="lg:hidden">
                <AppBrandLink />
              </div>
              <h1>Огляд туристичного попиту</h1>
              <p>Україна та регіони · факти, динаміка й очікування</p>
            </div>
            <div className="ts-header-actions">
              <span className="ts-live-badge">
                <i />
                Перевірені дані
              </span>
              <ThemeToggle />
            </div>
          </header>
          <div className="ts-content">
            <section className="ts-toolbar" aria-label="Фільтри аналітики">
              <label>
                Регіон
                <select
                  aria-label="Регіон"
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
              <label>
                Показник
                <select
                  aria-label="Показник"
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
                Період
                <select
                  aria-label="Швидкий період"
                  value={from ? 'custom' : includeArchive ? 'all' : 'modern'}
                  onChange={(e) => {
                    if (e.target.value === 'all' || e.target.value === 'modern') {
                      setIncludeArchive(e.target.value === 'all')
                      setFrom('')
                      setTo('')
                    } else if (e.target.value === '3years') {
                      setFrom(`${new Date().getFullYear() - 3}-01-01`)
                      setTo('')
                    } else if (e.target.value === '12months') {
                      const d = new Date()
                      d.setUTCFullYear(d.getUTCFullYear() - 1)
                      setFrom(d.toISOString().slice(0, 10))
                      setTo('')
                    } else setFrom(`${new Date().getFullYear() - 3}-01-01`)
                  }}
                >
                  <option value="modern">Сучасний ряд</option>
                  <option value="all">Уся історія з архівом</option>
                  <option value="3years">Останні 3 роки</option>
                  <option value="12months">Останні 12 місяців</option>
                  <option value="custom">Власний період</option>
                </select>
              </label>
              <label>
                Періодичність
                <select
                  value={granularity}
                  onChange={(e) => {
                    setGranularity(e.target.value as Granularity)
                    setHorizon(1)
                  }}
                >
                  {(['annual', 'quarterly', 'monthly'] as Granularity[])
                    .filter((g) => supportedResolutions.includes(g))
                    .map((g) => (
                      <option key={g} value={g}>
                        {g === 'annual' ? 'Річна' : g === 'quarterly' ? 'Квартальна' : 'Місячна'}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Горизонт
                <select value={horizon} onChange={(e) => setHorizon(Number(e.target.value))}>
                  {(granularity === 'annual'
                    ? [1, 2]
                    : granularity === 'quarterly'
                      ? [1, 2, 4]
                      : [1, 3, 6, 12]
                  ).map((h) => (
                    <option key={h} value={h}>
                      {h}{' '}
                      {granularity === 'annual'
                        ? 'р.'
                        : granularity === 'quarterly'
                          ? 'кв.'
                          : 'міс.'}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="ts-icon-button"
                onClick={reset}
                aria-label="Скинути фільтри"
                title="Скинути фільтри"
              >
                ↺
              </button>
              <button
                className="ts-icon-button"
                onClick={() => {
                  void registry.refetch()
                  void query.refetch()
                  void map.refetch()
                }}
                aria-label="Оновити дані"
                title="Оновити дані"
              >
                ⟳
              </button>
            </section>
            {from && (
              <div className="ts-custom-period">
                <label>
                  Від
                  <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                </label>
                <label>
                  До
                  <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
                </label>
              </div>
            )}
            <section className="ts-kpis" aria-label="Ключові показники">
              {cards.map((c, i) => (
                <article className="ts-kpi" key={c.label}>
                  <div className="ts-kpi-heading">
                    <span>{c.label}</span>
                    <span className={`ts-kpi-symbol ts-kpi-symbol-${i}`}>
                      {['↗', '◷', '⌁', '↔'][i]}
                    </span>
                  </div>
                  <strong>
                    {query.isFetching ? '…' : formatNumber(c.value)}
                    {c.percent && c.value !== null && c.value !== undefined ? '%' : ''}
                  </strong>
                  <p>{c.period}</p>
                  <div>
                    <span className={`ts-status ts-status-${i}`}>{c.tag}</span>
                    <span>
                      {metricLabels[metric]}
                      {c.percent ? ' · %' : ''}
                    </span>
                  </div>
                </article>
              ))}
            </section>
            {(query.isError || registry.isError) && (
              <section className="ts-notice" role="alert">
                <strong>Не вдалося завантажити аналітику</strong>
                <p>
                  Перевірте з’єднання або відкрийте історію, якщо сервіс прогнозування недоступний.
                </p>
                <button
                  onClick={() => {
                    setMode('historical')
                    void query.refetch()
                  }}
                >
                  Спробувати знову
                </button>
              </section>
            )}
            <section className="ts-map-grid">
              <article className="ts-panel">
                <div className="ts-panel-heading">
                  <div>
                    <h2>Туристична активність регіонів</h2>
                    <p>
                      {map.data?.periodLabel ?? 'Останні доступні спостереження'} ·{' '}
                      {metricLabels[metric]}
                    </p>
                  </div>
                  <select
                    aria-label="Режим карти"
                    className="ts-inline-select"
                    value={mapMode}
                    onChange={(e) => setMapMode(e.target.value as MapMode)}
                  >
                    <option value="observed">Останні спостереження</option>
                    <option value="change">Зміна за рік</option>
                    <option value="index">Індекс активності</option>
                    <option value="forecast">Прогноз</option>
                    <option value="availability">Наявність даних</option>
                  </select>
                </div>
                <UkraineMap
                  regions={registry.data?.regions ?? []}
                  values={map.data?.regions ?? []}
                  selected={regionId}
                  onSelect={setRegion}
                  mode={mapMode}
                  metricLabel={metricLabels[metric]}
                  loading={map.isFetching}
                />
                {map.isError && (
                  <p className="ts-caption">
                    Значення карти тимчасово недоступні. Географічний вибір залишається доступним.
                  </p>
                )}
              </article>
              <aside className="ts-region-summary">
                <span className="ts-eyebrow">Обраний регіон</span>
                <h2>{registry.data?.regions.find((r) => r.id === regionId)?.name ?? 'Україна'}</h2>
                <p>
                  {metricLabels[metric]} у зареєстрованих закладах розміщення. Це вужчий показник за
                  всі туристичні поїздки.
                </p>
                <div className="ts-summary-value">
                  <span>Останнє спостереження · {period}</span>
                  <strong>{query.isFetching ? '…' : formatNumber(a?.summary.latestValue)}</strong>
                </div>
                <dl>
                  <div>
                    <dt>Зміна за рік</dt>
                    <dd>
                      {a?.summary.yoyChangePct === null || a?.summary.yoyChangePct === undefined
                        ? 'Немає порівняння'
                        : `${formatNumber(a.summary.yoyChangePct)}%`}
                    </dd>
                  </div>
                  <div>
                    <dt>Очікуваний пік</dt>
                    <dd>
                      {intelligence?.forecastPeak
                        ? displayPeriod(intelligence.forecastPeak.periodStart, granularity)
                        : 'Не визначено'}
                    </dd>
                  </div>
                  <div>
                    <dt>Поточна оцінка</dt>
                    <dd>
                      {a?.forecast.points.some((p) => p.status === 'ESTIMATED')
                        ? 'Оцінено моделлю'
                        : 'Не підміняємо факти оцінкою'}
                    </dd>
                  </div>
                </dl>
                <p className="ts-summary-note">
                  {a?.forecast.status === 'INSUFFICIENT_DATA'
                    ? 'Актуальної порівнянної історії недостатньо для надійного прогнозу.'
                    : 'Дати спостережень і розрахунків можуть відрізнятися. Джерела та охоплення доступні нижче.'}
                </p>
                <div className="ts-summary-actions">
                  <button
                    onClick={() =>
                      document
                        .getElementById('demand-chart')
                        ?.scrollIntoView({ behavior: 'smooth' })
                    }
                  >
                    Детальний аналіз ↓
                  </button>
                  <Link
                    to={`/compare?regions=${regionId === 'ukraine-total' ? 'lviv,odesa' : `${regionId},lviv`}`}
                  >
                    До порівняння
                  </Link>
                </div>
                <button className="ts-text-button" onClick={() => setRegion('ukraine-total')}>
                  Повернутися до огляду України
                </button>
              </aside>
            </section>
            <div className="ts-segmented flex-wrap" role="tablist" aria-label="Режим аналізу">
              {modes.map(([id, label]) => (
                <button role="tab" key={id} aria-selected={mode === id} onClick={() => setMode(id)}>
                  {id === 'nowcast' ? 'Поточна оцінка' : label}
                </button>
              ))}
            </div>
            {a &&
              a.metric === 'taxable_accommodation_nights' &&
              a.granularity === 'quarterly' &&
              mode !== 'projection' && <MultifactorGraph key={a.region.id} analysis={a} />}
            <details
              open={
                !(
                  a &&
                  a.metric === 'taxable_accommodation_nights' &&
                  a.granularity === 'quarterly' &&
                  mode !== 'projection'
                )
              }
            >
              <summary
                hidden={
                  !(
                    a &&
                    a.metric === 'taxable_accommodation_nights' &&
                    a.granularity === 'quarterly' &&
                    mode !== 'projection'
                  )
                }
                className="mb-3 cursor-pointer text-sm font-semibold text-slate-600"
              >
                Історичні дані та стандартні CSV / PDF звіти
              </summary>
              <section
                className={`ts-panel ts-demand-chart ${expanded ? 'ts-chart-expanded' : ''}`}
                id="demand-chart"
              >
                <div className="ts-panel-heading">
                  <div>
                    <h2>
                      {stockMetric
                        ? 'Динаміка інфраструктури розміщення'
                        : 'Динаміка туристичного попиту'}
                    </h2>
                    <p>
                      {a?.region.name ?? 'Обраний регіон'} · {metricLabels[metric]}
                    </p>
                  </div>
                  <div className="ts-chart-actions">
                    <button
                      className="ts-icon-button"
                      onClick={() => setExpanded(!expanded)}
                      aria-label={expanded ? 'Згорнути графік' : 'Розгорнути графік'}
                    >
                      {expanded ? '×' : '⤢'}
                    </button>
                  </div>
                </div>
                {a?.observations.some((o) => o.qualityFlags?.includes('ARCHIVAL_SCOPE_CHANGE')) && (
                  <p className="px-5 pb-2 text-xs text-app-muted">
                    Архівні роки мають інше охоплення; сучасний ряд юросіб починається з 2015 року.
                    Охоплення відрізняється; відсутні роки залишено прогалинами.
                  </p>
                )}
                {mode === 'scenarios' && (
                  <label className="ts-caption">
                    Умови сценарію{' '}
                    <select value={scenario} onChange={(e) => setScenario(e.target.value)}>
                      <option value="baseline">Базові</option>
                      <option value="optimistic">Поліпшені</option>
                      <option value="pessimistic">Погіршені</option>
                    </select>
                  </label>
                )}
                {a && mode !== 'historical' && (
                  <div className="ts-forecast-meta" role="status">
                    <span className="ts-reliability-dot" />
                    <span>
                      {a.forecast.status === 'OK'
                        ? `Орієнтовно · ${modelNames[a.forecast.modelId ?? ''] ?? a.forecast.modelId ?? 'модель'} · дані ${a.forecast.trainingPeriod?.[0].slice(0, 4) ?? ''}–${a.forecast.trainingPeriod?.[1].slice(0, 4) ?? ''} · ${a.forecast.points.every((p) => p.intervalLevel === null) ? 'низька надійність' : 'з емпіричним діапазоном'}`
                        : 'Низька надійність · доступна історія та модельні обмеження нижче'}
                    </span>
                  </div>
                )}
                {query.isFetching ? (
                  <div className="ts-chart-skeleton" role="status">
                    Завантаження даних обраного регіону…
                  </div>
                ) : a && (a.observations.length || a.forecast.points.length) ? (
                  <div
                    className="ts-chart-body"
                    role="img"
                    aria-label={`${metricLabels[a.metric]}: ${a.region.name}. Історія та прогноз розрізнені; пропуски не заповнюються.`}
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart
                        data={chartData}
                        margin={{ top: 15, right: 12, bottom: 10, left: 0 }}
                      >
                        <defs>
                          <linearGradient id="demand-observed-fill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#2563eb" stopOpacity={0.14} />
                            <stop offset="100%" stopColor="#2563eb" stopOpacity={0.01} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid vertical={false} stroke="#edf1f7" />
                        <XAxis
                          dataKey="period"
                          axisLine={false}
                          tickLine={false}
                          minTickGap={36}
                          padding={{ left: 10, right: 18 }}
                          tickFormatter={(d) => displayPeriod(d, granularity)}
                        />
                        <YAxis
                          width={78}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v) =>
                            new Intl.NumberFormat('uk-UA', {
                              notation: 'compact',
                              maximumFractionDigits: 1,
                            }).format(v)
                          }
                        />
                        <Tooltip
                          labelFormatter={(d) => displayPeriod(String(d), granularity)}
                          formatter={(v) =>
                            Array.isArray(v)
                              ? v.map((x) => formatNumber(Number(x))).join(' — ')
                              : formatNumber(Number(v))
                          }
                        />
                        {presentation.gaps.map((g) => (
                          <ReferenceArea
                            key={g.start}
                            x1={g.left}
                            x2={g.right}
                            fill="#94a3b8"
                            fillOpacity={0.09}
                            stroke="#cbd5e1"
                            strokeDasharray="3 4"
                          />
                        ))}
                        {presentation.connectors.map((c) => (
                          <ReferenceLine
                            key={c.to.x}
                            segment={[c.from, c.to]}
                            stroke={c.kind === 'forecast' ? '#d97706' : '#64748b'}
                            strokeWidth={2}
                            strokeDasharray="6 5"
                          />
                        ))}
                        <Legend />
                        {a.forecast.points.some((p) => p.intervalLevel !== null) && (
                          <Area
                            dataKey="interval"
                            name="Інтервал прогнозу"
                            fill="#fbbf24"
                            fillOpacity={0.16}
                            stroke="none"
                            connectNulls={false}
                            isAnimationActive={false}
                          />
                        )}
                        <Area
                          dataKey="observed"
                          name="Історичне тло"
                          tooltipType="none"
                          legendType="none"
                          fill="url(#demand-observed-fill)"
                          stroke="none"
                          connectNulls={false}
                          isAnimationActive={false}
                        />
                        <Line
                          dataKey="observed"
                          name="Спостереження"
                          stroke="#2563eb"
                          strokeWidth={2.7}
                          dot={{ r: 2.7, strokeWidth: 1.8, fill: '#fff' }}
                          activeDot={{ r: 5, strokeWidth: 3, stroke: '#fff' }}
                          connectNulls={false}
                          isAnimationActive={false}
                        />
                        {a.observations.some((o) => o.status === 'ESTIMATED') && (
                          <Line
                            dataKey="estimate"
                            name="Оцінка"
                            stroke="#64748b"
                            strokeDasharray="4 4"
                            connectNulls={false}
                            isAnimationActive={false}
                          />
                        )}
                        {a.forecast.points.length > 0 && (
                          <Line
                            dataKey="forecast"
                            name="Прогноз"
                            stroke="#d97706"
                            strokeDasharray="6 5"
                            strokeWidth={2.2}
                            dot={{ r: 3.5, fill: '#fff', strokeWidth: 2 }}
                            connectNulls={false}
                            isAnimationActive={false}
                          >
                            <ErrorBar
                              dataKey="forecastInterval"
                              width={6}
                              stroke="#d97706"
                              strokeWidth={1.5}
                            />
                          </Line>
                        )}
                        {a.events.map((e) => (
                          <ReferenceLine
                            key={e.date}
                            x={granularity === 'annual' ? `${e.date.slice(0, 4)}-01-01` : e.date}
                            stroke="#cbd5e1"
                            strokeDasharray="3 5"
                          />
                        ))}
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="ts-empty">
                    <strong>Для цього періоду немає перевірених спостережень</strong>
                    <p>
                      Спробуйте всю історію або іншу доступну періодичність. Відсутні дані не
                      означають нульову активність.
                    </p>
                    <button
                      onClick={() => {
                        setFrom('')
                        setTo('')
                        setGranularity('annual')
                      }}
                    >
                      Показати доступну історію
                    </button>
                  </div>
                )}
                {a && presentation.gaps.length > 0 && (
                  <p className="px-5 pb-2 text-xs text-app-muted">
                    Без спостережень:{' '}
                    {presentation.gaps
                      .map((g) =>
                        g.start === g.end
                          ? gapPeriod(g.start, a.granularity)
                          : `${gapPeriod(g.start, a.granularity)}–${gapPeriod(g.end, a.granularity)}`,
                      )
                      .join('; ')}
                    . Пунктир до прогнозу — візуальний перехід між відомими точками.
                  </p>
                )}
                <div className="ts-chart-footer">
                  <span>
                    Суцільна лінія — спостереження. Пунктир — оцінка або прогноз. Пропуски
                    збережено.
                  </span>
                  <div>
                    <button
                      disabled={!a}
                      onClick={() => a && void action(() => downloadRun(a.runId, 'csv'))}
                    >
                      Експорт CSV
                    </button>
                    <button
                      disabled={!a}
                      onClick={() => a && void action(() => downloadRun(a.runId, 'pdf'))}
                    >
                      PDF
                    </button>
                    <button
                      disabled={!a}
                      onClick={() =>
                        a &&
                        void action(() =>
                          saveReport(a.runId, `${a.region.name} · ${metricLabels[a.metric]}`),
                        )
                      }
                    >
                      Зберегти
                    </button>
                  </div>
                </div>
                <span className="ts-caption" role="status">
                  {message}
                </span>
              </section>
            </details>
            <section className="ts-context-grid">
              <article className="ts-panel ts-insights">
                <div className="ts-panel-heading">
                  <h2>Що варто знати про попит</h2>
                  <span className="ts-status">За даними джерел</span>
                </div>
                {intelligence?.insights?.length ? (
                  intelligence.insights.map((insight, i) => (
                    <p key={insight}>
                      <span>{i + 1}</span>
                      {insight}
                    </p>
                  ))
                ) : (
                  <p>
                    Висновки з’являться після завантаження перевірених спостережень. Показник
                    відображає зареєстроване розміщення, а не всіх відвідувачів регіону.
                  </p>
                )}
              </article>
              <article className="ts-panel ts-seasonal">
                <div className="ts-panel-heading">
                  <h2>Сезонність і контекст</h2>
                </div>
                {intelligence?.seasonality?.length ? (
                  <div className="ts-season-bars">
                    {intelligence.seasonality.map((s) => (
                      <div key={s.month}>
                        <span>
                          {granularity === 'quarterly'
                            ? `${Math.ceil(s.month / 3)} кв.`
                            : new Intl.DateTimeFormat('uk-UA', { month: 'short' }).format(
                                new Date(2020, s.month - 1, 1),
                              )}
                        </span>
                        <strong>{formatNumber(s.value)}</strong>
                        <small>{s.samples} спост.</small>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="ts-seasonal-empty">
                    <span>Сезонний профіль поки не визначено</span>
                    <p>
                      {intelligence?.seasonalityLimitation ??
                        'Місячні піки не розраховуються з річних підсумків. Оберіть підтверджений місячний чи квартальний ряд, якщо він доступний.'}
                    </p>
                  </div>
                )}
                <p className="ts-caption">
                  Війна, COVID-19 і зміни охоплення можуть впливати на порівнянність. Ці позначки не
                  є оцінкою безпеки подорожей.
                </p>
              </article>
            </section>
            {!!map.data?.rankings?.[rankingOrder].length && (
              <section className="ts-panel" aria-label="Рейтинг регіонів">
                <div className="ts-panel-heading">
                  <div>
                    <h2>Регіони за зафіксованим попитом</h2>
                    <p>
                      {displayPeriod(map.data.periodLabel, granularity)} · {metricLabels[metric]}
                    </p>
                  </div>
                  <select
                    aria-label="Порядок рейтингу"
                    value={rankingOrder}
                    onChange={(e) => setRankingOrder(e.target.value as 'highest' | 'lowest')}
                  >
                    <option value="highest">Найбільші значення</option>
                    <option value="lowest">Найменші значення</option>
                  </select>
                </div>
                <div className="ts-ranking">
                  {map.data.rankings[rankingOrder].map((r) => (
                    <button key={r.regionId} onClick={() => setRegion(r.regionId)}>
                      <span>
                        {registry.data?.regions.find((region) => region.id === r.regionId)?.name}
                      </span>
                      <strong>{formatNumber(r.value)}</strong>
                    </button>
                  ))}
                </div>
                <p className="ts-caption">
                  Показано опубліковані значення за спільний період. Невідомі значення не
                  ранжуються; Україна не додається до областей.
                </p>
              </section>
            )}
            {a && (
              <section className="ts-secondary">
                <details>
                  <summary>Джерела, якість даних і методологія</summary>
                  <DataPanel a={a} />
                  {a.forecast.evaluations.length > 0 && (
                    <div className="ts-table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>Модель</th>
                            <th>Горизонт</th>
                            <th>Перевірки</th>
                            <th>Середня помилка</th>
                            <th>Помилка базової</th>
                          </tr>
                        </thead>
                        <tbody>
                          {a.forecast.evaluations.map((e) => (
                            <tr key={`${e.modelId}-${e.horizon}`}>
                              <td>{e.modelId}</td>
                              <td>{e.horizon}</td>
                              <td>{e.folds}</td>
                              <td>{e.folds ? formatNumber(e.metrics.mae) : 'Не оцінено'}</td>
                              <td>{e.folds ? formatNumber(e.baselineMAE) : '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </details>
                <details>
                  <summary>Переглянути значення та статуси спостережень</summary>
                  <div className="ts-table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Період</th>
                          <th>Значення</th>
                          <th>Статус</th>
                        </tr>
                      </thead>
                      <tbody>
                        {a.observations.map((o) => (
                          <tr key={o.id}>
                            <td>{displayPeriod(o.periodStart, granularity)}</td>
                            <td>{formatNumber(o.value)}</td>
                            <td>{o.status}</td>
                          </tr>
                        ))}
                        {a.forecast.points.map((p) => (
                          <tr key={p.periodStart}>
                            <td>{displayPeriod(p.periodStart, granularity)}</td>
                            <td>{formatNumber(p.value)}</td>
                            <td>{p.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </section>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
