import { statusLabel } from '../lib/coverage'
import { resolvePeriod, type PeriodChoice, type PeriodPreset } from '../lib/period'
import { GranularitySelect } from './GranularitySelect'
import { resolveGranularity, clampHorizon, HORIZONS, resolutionNames } from '../lib/resolution'
import { demandPresentation, gapPeriod } from '../lib/demandChart'
import { MultifactorGraph } from './MultifactorGraph'
import { FactorOverview } from './FactorOverview'
import { useSearchParams, Link } from 'react-router-dom'
import apiClient from '../api/client'
import { UkraineMap, type MapMode, type MapValue } from './UkraineMap'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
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
import type {
  AnalysisMode,
  AnalysisResponse,
  Granularity,
  Metric,
  Trajectory,
} from '@flowtrip/shared'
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

interface ChartRow {
  period: string
  observed: number | null
  estimate: number | null
  forecast: number | null
  interval?: [number, number]
  forecastInterval?: [number, number]
  status: string
  baseline?: number
  optimistic?: number
  pessimistic?: number
  hindcast?: number
}
export function chartRows(a: AnalysisResponse): ChartRow[] {
  const trajectory = (id: Trajectory['id']) =>
    a.forecast.trajectories?.find((t) => t.id === id)?.points ?? []
  const paths = a.forecast.trajectories && {
    baseline: trajectory('baseline'),
    optimistic: trajectory('optimistic'),
    pessimistic: trajectory('pessimistic'),
  }
  const rows: ChartRow[] = [
    ...a.observations.map((o) => ({
      period: o.periodStart,
      observed: o.status === 'OBSERVED' ? o.value : null,
      estimate: o.status === 'ESTIMATED' ? o.value : null,
      forecast: null,
      status: o.status,
    })),
    ...(paths ? paths.baseline : a.forecast.points).map((p) => ({
      period: p.periodStart,
      observed: null,
      estimate: p.status === 'ESTIMATED' ? p.value : null,
      forecast: p.status === 'FORECAST' ? p.value : null,
      baseline: paths ? p.value : undefined,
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
          status: 'MISSING',
        })
    }
  }
  if (paths) {
    for (const row of rows) {
      row.optimistic = paths.optimistic.find((p) => p.periodStart === row.period)?.value
      row.pessimistic = paths.pessimistic.find((p) => p.periodStart === row.period)?.value
      row.hindcast = a.forecast.backtest?.points.find((p) => p.period === row.period)?.predicted
    }
    const last = rows
      .filter((row) => row.observed !== null)
      .sort((a, b) => a.period.localeCompare(b.period))
      .at(-1)
    // The lines only start here on screen; the tooltip still shows this period as observed.
    if (last?.observed != null && last.period < paths.baseline[0]?.periodStart) {
      last.baseline = last.optimistic = last.pessimistic = last.observed
      last.interval = [last.observed, last.observed]
    }
  }
  return rows.sort((a, b) => a.period.localeCompare(b.period))
}
const scenarios = [
  {
    id: 'pessimistic',
    label: 'Погіршені умови',
    color: 'var(--ts-bad)',
    hint: 'Темп, як у 20% найслабших випадків серед областей',
    ownHint: 'Спад у межах звичних коливань ряду',
  },
  {
    id: 'baseline',
    label: 'Базові умови',
    color: 'var(--ts-amber)',
    hint: 'Типовий для областей темп змін',
    ownHint: 'Рівень останніх даних зберігається',
  },
  {
    id: 'optimistic',
    label: 'Поліпшені умови',
    color: 'var(--ts-good)',
    hint: 'Темп, як у 20% найсильніших випадків серед областей',
    ownHint: 'Зростання в межах звичних коливань ряду',
  },
] as const
const rounded = (v: number | null | undefined, digits = 0) =>
  v == null ? v : Number(v.toFixed(digits))
const signed = (v: number) => `${v > 0 ? '+' : ''}${formatNumber(rounded(v, 1))}%`
const modelNames: Record<string, string> = {
  panel_growth: 'спільна динаміка областей',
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
          <a
            className="text-blue-600 dark:text-blue-400 underline"
            href={s.url}
            target="_blank"
            rel="noreferrer"
          >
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
  const [preferredGranularity, setGranularity] = useState<Granularity>(
    (params.get('resolution') ?? 'annual') as Granularity,
  )
  const [preferredMode, setMode] = useState<AnalysisMode>(
    (params.get('mode') ?? 'projection') as AnalysisMode,
  )
  const [preferredHorizon, setHorizon] = useState(Number(params.get('horizon') ?? 1))
  const [choice, setChoice] = useState<PeriodChoice>({
    preset: (params.get('period') ?? (params.get('from') ? 'custom' : 'modern')) as PeriodPreset,
    fromYear: params.get('from')?.slice(0, 4) ?? '',
    toYear: params.get('to')?.slice(0, 4) ?? '',
  })
  const [scenario, setScenario] = useState('baseline')
  const [preferredMapMode, setMapMode] = useState<MapMode>('observed')
  const [rankingOrder, setRankingOrder] = useState<'highest' | 'lowest'>('highest')
  const [message, setMessage] = useState('')
  const [expanded, setExpanded] = useState(false)
  const registry = useQuery({ queryKey: ['analytics-registry'], queryFn: getRegistry })
  const available = registry.data?.capabilities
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
        : (['annual', 'monthly', 'quarterly'] as Granularity[]),
    [available, regionId, metric],
  )
  const resolved = resolveGranularity(preferredGranularity, supportedResolutions)
  const granularity = resolved ?? preferredGranularity
  const horizon = clampHorizon(preferredHorizon, granularity)
  const range = available?.find((c) => c.regionId === regionId && c.metric === metric)?.ranges?.[
    granularity
  ]
  const {
    preset,
    presets,
    years,
    from: effectiveFrom,
    to,
  } = resolvePeriod(choice, range, granularity)
  // A forecast continues the latest data, so it cannot follow a period that ends earlier.
  const mode = to ? 'historical' : preferredMode
  useEffect(() => {
    if (registry.data && !registry.data.regions.some((r) => r.id === regionId))
      setRegion(registry.data.regions[0]?.id ?? 'ukraine-total')
  }, [registry.data, regionId])
  useEffect(() => {
    setParams(
      {
        region: regionId,
        metric,
        resolution: preferredGranularity,
        mode: preferredMode,
        horizon: String(preferredHorizon),
        ...(choice.preset === 'modern' ? {} : { period: choice.preset }),
        ...(choice.preset === 'custom' && choice.fromYear ? { from: choice.fromYear } : {}),
        ...(choice.preset === 'custom' && choice.toYear ? { to: choice.toYear } : {}),
      },
      { replace: true },
    )
  }, [regionId, metric, preferredGranularity, preferredMode, preferredHorizon, choice, setParams])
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
    enabled: !!registry.data && resolved !== null,
    retry: false,
    staleTime: 60000,
    // Switching the scenario changes only the highlighted path, so keep the chart on screen.
    placeholderData: (previous, previousQuery) => {
      const key = previousQuery?.queryKey[3] as typeof options | undefined
      const same = { ...key, scenario: '' }
      return key && JSON.stringify(same) === JSON.stringify({ ...options, scenario: '' })
        ? previous
        : undefined
    },
  })
  const loading = query.isFetching && !query.isPlaceholderData
  const map = useQuery({
    queryKey: ['analytics-map', registry.data?.datasetVersion, metric, granularity, to],
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<MapResponse>('/analytics/map', {
          params: { metric, granularity, ...(to ? { to } : {}) },
          signal,
        })
      ).data,
    enabled: !!registry.data && resolved !== null,
    retry: false,
    staleTime: 300000,
  })
  // After 2022 the activity index has no comparable 2019 base, so the mode would show an empty map.
  const mapIndexAvailable = map.data?.regions.some((r) => r.activityIndex != null)
  const mapMode =
    (preferredMapMode === 'index' && !mapIndexAvailable) ||
    (preferredMapMode === 'forecast' && !query.data?.forecast.regionalForecast)
      ? 'observed'
      : preferredMapMode
  const a = query.data
  const chartData = a ? chartRows(a) : []
  const trajectories = a?.forecast.trajectories
  const backtest = a?.forecast.backtest
  const next = trajectories?.find((t) => t.id === 'baseline')?.points[0]
  const seasonalAvailable = available?.some(
    (c) =>
      c.regionId === regionId &&
      c.metric === 'taxable_accommodation_nights' &&
      c.granularities.includes('quarterly'),
  )
  const presentation = demandPresentation(chartData)
  const intelligence = (a as (AnalysisResponse & { intelligence?: Intelligence }) | undefined)
    ?.intelligence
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
    setMode('projection')
    setHorizon(1)
    setChoice({ preset: 'modern', fromYear: '', toYear: '' })
    setMapMode('observed')
    setScenario('baseline')
  }
  const period = a ? displayPeriod(a.summary.latestValuePeriod, a.granularity) : 'Завантаження…'
  const indexMetric = metric === 'tourism_index'
  const stockMetric = indexMetric || ['establishments', 'bed_places', 'rooms'].includes(metric)
  const valueDigits = indexMetric ? 1 : 0
  const cards = [
    {
      label:
        intelligence?.historicalTotal == null
          ? 'Періодів з даними'
          : stockMetric
            ? 'Історичні показники'
            : 'Історичний попит',
      value: intelligence?.historicalTotal ?? intelligence?.observedCount,
      period:
        intelligence?.historicalPeriod?.map((p) => displayPeriod(p, granularity)).join(' — ') ??
        'Обраний період',
      tag: indexMetric ? 'Розрахунок' : 'Офіційні дані',
    },
    {
      label: stockMetric ? 'Останній показник' : 'Останній відомий попит',
      value: a?.summary.latestValue,
      period,
      tag: indexMetric ? 'Розрахунок' : 'Спостереження',
    },
    {
      label: stockMetric ? 'Прогноз показника' : 'Очікуваний попит',
      value: stockMetric ? a?.summary.forecastLevel : a?.summary.forecastTotal,
      period:
        stockMetric && a?.summary.forecastLevelPeriod
          ? displayPeriod(a.summary.forecastLevelPeriod, granularity)
          : a?.forecast.points.length
            ? [
                ...new Set(
                  [a.forecast.points[0], a.forecast.points.at(-1)!].map((p) =>
                    displayPeriod(p.periodStart, granularity),
                  ),
                ),
              ].join(' — ')
            : `Обраний горизонт: ${horizon} ${granularity === 'annual' ? 'р.' : granularity === 'quarterly' ? 'кв.' : 'міс.'}`,
      tag: a?.forecast.kind === 'EXPLORATORY' ? 'Орієнтовний прогноз' : 'Прогноз',
    },
    {
      label: 'Очікувана зміна',
      value: intelligence?.forecastChangePct,
      period: trajectories ? 'До останніх відомих даних' : 'До порівнянного періоду',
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
                  value={preset}
                  onChange={(e) => setChoice({ ...choice, preset: e.target.value as PeriodPreset })}
                >
                  {presets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Періодичність
                <GranularitySelect
                  value={resolved}
                  supported={supportedResolutions}
                  registry={registry.data}
                  regionIds={[regionId]}
                  onChange={(g, other) => {
                    setGranularity(g)
                    if (other) setMetric(other)
                  }}
                />
              </label>
              <label>
                Горизонт
                <select
                  disabled={!resolved || mode === 'historical' || mode === 'nowcast'}
                  title={
                    mode === 'historical' || mode === 'nowcast'
                      ? 'Горизонт діє на вкладках із прогнозом'
                      : undefined
                  }
                  value={horizon}
                  onChange={(e) => setHorizon(Number(e.target.value))}
                >
                  {HORIZONS[granularity].map((h) => (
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
                  if (resolved) void query.refetch()
                  if (resolved) void map.refetch()
                }}
                aria-label="Оновити дані"
                title="Оновити дані"
              >
                ⟳
              </button>
            </section>
            <div className="ts-filter-notes">
              {registry.data && !resolved && (
                <p role="status">
                  {regionId === 'ukraine-total'
                    ? 'Для України загалом цього показника немає. Оберіть область.'
                    : 'Для цієї області цього показника немає.'}
                </p>
              )}
              {resolved && resolved !== preferredGranularity && (
                <p role="status">Для цього показника є лише {resolutionNames[resolved]} дані.</p>
              )}
              {preset === 'custom' && (
                <div className="ts-custom-period">
                  <label>
                    Від
                    <select
                      aria-label="Від року"
                      value={effectiveFrom?.slice(0, 4)}
                      onChange={(e) => setChoice({ ...choice, fromYear: e.target.value })}
                    >
                      {years.map((y) => (
                        <option key={y}>{y}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    До
                    <select
                      aria-label="До року"
                      value={to?.slice(0, 4) ?? years.at(-1)}
                      onChange={(e) => setChoice({ ...choice, toYear: e.target.value })}
                    >
                      {years
                        .filter((y) => y >= Number(effectiveFrom?.slice(0, 4)))
                        .map((y) => (
                          <option key={y}>{y}</option>
                        ))}
                    </select>
                  </label>
                  {to && (
                    <p role="status">
                      Прогноз показуємо, коли період доходить до {years.at(-1)} року.
                    </p>
                  )}
                </div>
              )}
            </div>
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
                    {loading ? '…' : formatNumber(rounded(c.value, c.percent ? 1 : valueDigits))}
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
                    if (resolved) void query.refetch()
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
                      {map.data
                        ? displayPeriod(
                            (mapMode === 'forecast' && a?.forecast.points[0]?.periodStart) ||
                              map.data.periodLabel,
                            granularity,
                          )
                        : 'Останні доступні спостереження'}{' '}
                      · {metricLabels[metric]}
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
                    {mapIndexAvailable && <option value="index">Індекс активності</option>}
                    {a?.forecast.regionalForecast && <option value="forecast">Прогноз</option>}
                    <option value="availability">Наявність даних</option>
                  </select>
                </div>
                <UkraineMap
                  regions={registry.data?.regions ?? []}
                  values={(map.data?.regions ?? []).map((r) => ({
                    ...r,
                    forecastValue: a?.forecast.regionalForecast?.[r.regionId] ?? null,
                  }))}
                  periodName={displayPeriod(
                    mapMode === 'forecast'
                      ? a?.forecast.points[0]?.periodStart
                      : map.data?.periodLabel,
                    granularity,
                  )}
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
                  {indexMetric
                    ? 'Одне число з усіх показників і чинників: попит — 40%, розміщення — 20%, чинники — 40%. 100 — рівень 2021 року в цьому ж регіоні.'
                    : `${metricLabels[metric]} у зареєстрованих закладах розміщення. Це вужчий показник за всі туристичні поїздки.`}
                </p>
                <div className="ts-summary-value">
                  <span>Останнє спостереження · {period}</span>
                  <strong>
                    {loading ? '…' : formatNumber(rounded(a?.summary.latestValue, valueDigits))}
                  </strong>
                </div>
                <dl>
                  <div>
                    <dt>Зміна за рік</dt>
                    <dd>
                      {a?.summary.yoyChangePct === null || a?.summary.yoyChangePct === undefined
                        ? 'Немає порівняння'
                        : signed(a.summary.yoyChangePct)}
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
                  {next && (
                    <div>
                      <dt>Оцінка на {displayPeriod(next?.periodStart, granularity)}</dt>
                      <dd>{formatNumber(rounded(next?.value, valueDigits))}</dd>
                    </div>
                  )}
                </dl>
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
                <button
                  role="tab"
                  key={id}
                  aria-selected={mode === id}
                  onClick={() => {
                    setMode(id)
                    if (id !== 'historical') setChoice({ ...choice, toYear: '' })
                  }}
                >
                  {id === 'nowcast' ? 'Поточна оцінка' : label}
                </button>
              ))}
            </div>
            <section
              className={`ts-panel ts-demand-chart ${expanded ? 'ts-chart-expanded' : ''}`}
              id="demand-chart"
            >
              <div className="ts-panel-heading">
                <div>
                  <h2>
                    {indexMetric
                      ? 'Індекс туризму: 2021 рік = 100'
                      : stockMetric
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
              {mode === 'scenarios' && trajectories && (
                <div className="ts-scenarios" role="group" aria-label="Умови сценарію">
                  {scenarios.map((c) => {
                    const t = trajectories.find((t) => t.id === c.id)
                    return (
                      <button
                        key={c.id}
                        style={{ '--line': c.color } as CSSProperties}
                        aria-pressed={scenario === c.id}
                        onClick={() => setScenario(c.id)}
                      >
                        <span>{c.label}</span>
                        <strong>
                          {formatNumber(rounded(t?.points.at(-1)?.value, valueDigits))}
                        </strong>
                        <span>
                          {displayPeriod(t?.points.at(-1)?.periodStart, granularity)} ·{' '}
                          {signed(t?.changePct ?? 0)} до останніх даних
                        </span>
                        <span>{backtest ? c.hint : c.ownHint}</span>
                      </button>
                    )
                  })}
                </div>
              )}
              {a && mode !== 'historical' && (
                <div className="ts-forecast-meta" role="status">
                  <span className="ts-reliability-dot" />
                  <span>
                    {a.forecast.status !== 'OK'
                      ? mode === 'nowcast' && a.latestObservedPeriod
                        ? 'Усі завершені періоди вже опубліковано або свіжих даних для оцінки немає.'
                        : `Прогноз не побудовано: ${a.latestObservedPeriod ? `останні офіційні дані — ${displayPeriod(a.latestObservedPeriod, granularity)}` : 'офіційних даних для цієї території немає'}`
                      : mode === 'forecast' && backtest
                        ? `Перевірено на ${backtest.checks} минулих прогнозах: середня похибка ${formatNumber(rounded(backtest.errorPct, 1))}%, без моделі — ${formatNumber(rounded(backtest.baselineErrorPct, 1))}%.`
                        : `Модель: ${modelNames[a.forecast.modelId ?? ''] ?? a.forecast.modelId} · дані ${[...new Set(a.forecast.trainingPeriod?.map((d) => d.slice(0, 4)))].join('–')}`}
                  </span>
                </div>
              )}
              {loading ? (
                <div className="ts-chart-skeleton" role="status">
                  Завантаження даних обраного регіону…
                </div>
              ) : a &&
                (a.observations.some((o) => o.value !== null) || a.forecast.points.length) ? (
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
                          <stop offset="0%" stopColor="var(--ts-accent)" stopOpacity={0.14} />
                          <stop offset="100%" stopColor="var(--ts-accent)" stopOpacity={0.01} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} stroke="rgb(var(--color-chart-grid))" />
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
                        itemSorter={(item) => -Number([item.value].flat().at(-1))}
                        formatter={(v, name, item) =>
                          item.payload.observed !== null &&
                          !['observed', 'hindcast'].includes(String(item.dataKey))
                            ? [null, null]
                            : [
                                Array.isArray(v)
                                  ? v
                                      .map((x) => formatNumber(rounded(Number(x), valueDigits)))
                                      .join(' — ')
                                  : formatNumber(rounded(Number(v), valueDigits)),
                                name,
                              ]
                        }
                        separator=": "
                      />
                      {presentation.gaps.map((g) => (
                        <ReferenceArea
                          key={g.start}
                          x1={g.left}
                          x2={g.right}
                          fill="rgb(var(--color-app-subtle))"
                          fillOpacity={0.09}
                          stroke="var(--ts-map-hatch)"
                          strokeDasharray="3 4"
                        />
                      ))}
                      {!trajectories &&
                        presentation.connectors.map((c) => (
                          <ReferenceLine
                            key={c.to.x}
                            segment={[c.from, c.to]}
                            stroke={
                              c.kind === 'forecast'
                                ? 'var(--ts-amber)'
                                : 'rgb(var(--color-app-muted))'
                            }
                            strokeWidth={2}
                            strokeDasharray="6 5"
                          />
                        ))}
                      <Legend />
                      {mode !== 'scenarios' &&
                        a.forecast.points.some((p) => p.intervalLevel !== null) && (
                          <Area
                            dataKey="interval"
                            name="Інтервал прогнозу"
                            fill="var(--ts-amber)"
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
                        name={indexMetric ? 'Розрахунок' : 'Спостереження'}
                        stroke="var(--ts-accent)"
                        strokeWidth={2.7}
                        dot={{ r: 2.7, strokeWidth: 1.8, fill: 'rgb(var(--color-app-surface))' }}
                        activeDot={{
                          r: 5,
                          strokeWidth: 3,
                          stroke: 'rgb(var(--color-app-surface))',
                        }}
                        connectNulls={false}
                        isAnimationActive={false}
                      />
                      {a.observations.some((o) => o.status === 'ESTIMATED') && (
                        <Line
                          dataKey="estimate"
                          name="Оцінка"
                          stroke="rgb(var(--color-app-muted))"
                          strokeDasharray="4 4"
                          connectNulls={false}
                          isAnimationActive={false}
                        />
                      )}
                      {mode === 'forecast' && !!backtest?.points.length && (
                        <Line
                          dataKey="hindcast"
                          name="Прогноз, зроблений раніше"
                          stroke="var(--ts-violet)"
                          strokeWidth={2}
                          strokeDasharray="3 4"
                          dot={{ r: 4, fill: 'var(--ts-violet)', strokeDasharray: 'none' }}
                          isAnimationActive={false}
                        />
                      )}
                      {trajectories &&
                        scenarios
                          .filter((c) => mode === 'scenarios' || c.id === 'baseline')
                          .map((c) => (
                            <Line
                              key={c.id}
                              dataKey={c.id}
                              name={mode === 'scenarios' ? c.label : 'Прогноз'}
                              stroke={c.color}
                              strokeWidth={mode !== 'scenarios' || scenario === c.id ? 3 : 2}
                              strokeDasharray="6 5"
                              dot={{
                                r: 3.5,
                                fill: 'rgb(var(--color-app-surface))',
                                strokeWidth: 2,
                                strokeDasharray: 'none',
                              }}
                              isAnimationActive={false}
                            />
                          ))}
                      {!trajectories && a.forecast.points.length > 0 && (
                        <Line
                          dataKey="forecast"
                          name="Прогноз"
                          stroke="var(--ts-amber)"
                          strokeDasharray="6 5"
                          strokeWidth={2.2}
                          dot={{
                            r: 3.5,
                            fill: 'rgb(var(--color-app-surface))',
                            strokeWidth: 2,
                            strokeDasharray: 'none',
                          }}
                          connectNulls={false}
                          isAnimationActive={false}
                        >
                          <ErrorBar
                            dataKey="forecastInterval"
                            width={6}
                            stroke="var(--ts-amber)"
                            strokeWidth={1.5}
                          />
                        </Line>
                      )}
                      {a.events.map((e) => (
                        <ReferenceLine
                          key={e.date}
                          x={granularity === 'annual' ? `${e.date.slice(0, 4)}-01-01` : e.date}
                          stroke="var(--ts-map-hatch)"
                          strokeDasharray="3 5"
                        />
                      ))}
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="ts-empty">
                  <strong>
                    {a
                      ? 'Офіційних даних для цього вибору немає'
                      : resolved
                        ? 'Не вдалося завантажити графік'
                        : 'Оберіть область'}
                  </strong>
                  <p>
                    {a
                      ? 'Змініть період або відкрийте показники України загалом.'
                      : resolved
                        ? 'Сервіс прогнозування не відповів. Спробуйте ще раз.'
                        : 'Цей показник публікують лише для окремих областей.'}
                  </p>
                  {(a || resolved) && (
                    <button
                      onClick={() => {
                        if (!a) return void query.refetch()
                        setChoice({ preset: 'modern', fromYear: '', toYear: '' })
                        setRegion('ukraine-total')
                      }}
                    >
                      {a ? 'Показати Україну загалом' : 'Спробувати ще раз'}
                    </button>
                  )}
                </div>
              )}
              {a?.latestObservedPeriod && presentation.gaps.length > 0 && (
                <p className="px-5 pb-2 text-xs text-app-muted">
                  Без спостережень:{' '}
                  {presentation.gaps
                    .map((g) =>
                      g.start === g.end
                        ? gapPeriod(g.start, a.granularity)
                        : `${gapPeriod(g.start, a.granularity)}–${gapPeriod(g.end, a.granularity)}`,
                    )
                    .join('; ')}
                  .
                </p>
              )}
              <div className="ts-chart-footer">
                <span>
                  Суцільна лінія — {indexMetric ? 'розрахунок за даними' : 'офіційні дані'}, пунктир
                  — прогноз
                  {mode !== 'scenarios' && trajectories ? ', смуга — можливий діапазон' : ''}.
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
            {!!a?.overview?.length && (
              <FactorOverview
                key={a.granularity}
                series={a.overview}
                granularity={a.granularity}
                demandName={metricLabels[a.metric]}
                regionName={a.region.name}
              />
            )}
            {a &&
              a.metric === 'taxable_accommodation_nights' &&
              a.granularity === 'quarterly' &&
              mode === 'historical' && <MultifactorGraph key={a.region.id} analysis={a} />}
            <section className="ts-context-grid">
              <article className="ts-panel ts-insights">
                <div className="ts-panel-heading">
                  <h2>Що варто знати про {indexMetric ? 'індекс' : 'попит'}</h2>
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
                        <i
                          style={{
                            height:
                              70 *
                              (s.value / Math.max(...intelligence.seasonality.map((x) => x.value))),
                          }}
                        />
                        <strong>{formatNumber(rounded(s.value))}</strong>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="ts-seasonal-empty">
                    <span>Річні дані не показують сезонів</span>
                    <p>
                      {seasonalAvailable && metric !== 'taxable_accommodation_nights'
                        ? 'Піки й спади року видно в квартальних даних податкової служби.'
                        : 'Для сезонного профілю потрібні щонайменше два повні роки місячних чи квартальних даних.'}
                    </p>
                    {seasonalAvailable && metric !== 'taxable_accommodation_nights' && (
                      <button
                        className="ts-text-button"
                        onClick={() => setMetric('taxable_accommodation_nights')}
                      >
                        Показати сезонність
                      </button>
                    )}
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
                    <h2>
                      {indexMetric
                        ? 'Регіони за індексом туризму'
                        : 'Регіони за зафіксованим попитом'}
                    </h2>
                    <p>
                      {displayPeriod(map.data.periodLabel, granularity)} · {metricLabels[metric]}
                    </p>
                  </div>
                  <select
                    aria-label="Порядок рейтингу"
                    className="ts-inline-select"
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
                      <strong>{formatNumber(rounded(r.value, valueDigits))}</strong>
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
                            <td>
                              {indexMetric && o.status === 'OBSERVED'
                                ? 'Розрахунок'
                                : statusLabel[o.status]}
                            </td>
                          </tr>
                        ))}
                        {a.forecast.points.map((p) => (
                          <tr key={p.periodStart}>
                            <td>{displayPeriod(p.periodStart, granularity)}</td>
                            <td>{formatNumber(p.value)}</td>
                            <td>{p.status === 'ESTIMATED' ? 'Оцінка' : 'Прогноз'}</td>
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
