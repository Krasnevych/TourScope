import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup, fireEvent, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import type { AnalysisResponse } from '@flowtrip/shared'
import { AnalyticsDashboard, chartRows } from './AnalyticsDashboard'
import { comparisonRows } from '../pages/ComparisonPage'
import { analyze, getRegistry } from '../api/analytics'
vi.mock('../api/analytics', async () => {
  const actual = await vi.importActual<typeof import('../api/analytics')>('../api/analytics')
  return {
    ...actual,
    analyze: vi.fn(),
    getRegistry: vi.fn(),
    downloadRun: vi.fn(),
    saveReport: vi.fn(),
  }
})
vi.mock('../api/client', async () => ({
  ...(await vi.importActual<typeof import('../api/client')>('../api/client')),
  default: {
    get: vi.fn().mockResolvedValue({ data: { regions: [], periodLabel: '2025', warnings: [] } }),
  },
}))
vi.mock('recharts', () => {
  const C = () => null
  return {
    Area: C,
    CartesianGrid: C,
    ErrorBar: C,
    ComposedChart: C,
    Legend: C,
    Line: C,
    ReferenceLine: C,
    ReferenceArea: C,
    ResponsiveContainer: C,
    Tooltip: C,
    XAxis: C,
    YAxis: C,
    LineChart: C,
  }
})
function fixture(): AnalysisResponse {
  return {
    runId: '12345678-1234-1234-1234-123456789012',
    datasetVersion: 'verified-test-fixture',
    region: { id: 'lviv', name: 'Львівська область', code: 'UA46' },
    metric: 'overnight_stays',
    unit: 'count',
    granularity: 'annual',
    mode: 'forecast',
    observations: [
      {
        id: 'a',
        regionId: 'lviv',
        metric: 'overnight_stays',
        unit: 'count',
        periodStart: '2024-01-01',
        periodEnd: '2024-12-31',
        granularity: 'annual',
        value: 100,
        status: 'OBSERVED',
        sourceId: 'official',
        sourceUrl: 'https://stat.gov.ua/',
        publicationDate: '2026-11-25',
        ingestedAt: '2026-12-11',
        coverage: 'legal',
        methodologicalVersion: 'test',
        notes: 'TEST ONLY',
        rawFile: 'fixture',
        rawRow: 2,
      },
      {
        id: 'b',
        regionId: 'lviv',
        metric: 'overnight_stays',
        unit: 'count',
        periodStart: '2025-01-01',
        periodEnd: '2025-12-31',
        granularity: 'annual',
        value: null,
        status: 'SUPPRESSED',
        sourceId: 'official',
        sourceUrl: 'https://stat.gov.ua/',
        publicationDate: '2026-11-25',
        ingestedAt: '2026-12-11',
        coverage: 'legal',
        methodologicalVersion: 'test',
        notes: 'TEST ONLY',
        rawFile: 'fixture',
        rawRow: 3,
      },
    ],
    sources: [
      {
        id: 'official',
        name: 'Держстат',
        url: 'https://stat.gov.ua/',
        datasetId: 'test',
        retrievedAt: '2026-12-11',
        publicationDate: '2026-11-25',
        license: 'test',
        methodology: 'test',
        limitations: ['Coverage limitation'],
        rawFiles: [],
      },
    ],
    latestObservedPeriod: '2024-12-31',
    latestPublicationDate: '2026-11-25',
    forecast: {
      status: 'OK',
      reasons: [],
      modelId: 'last_value',
      modelVersion: 'test',
      generatedAt: '2026-12-11T12:00:00Z',
      origin: '2025-12-31',
      horizon: 1,
      trainingPeriod: ['2022-01-01', '2025-12-31'],
      points: [
        {
          periodStart: '2026-01-01',
          periodEnd: '2026-12-31',
          value: 12.3456789,
          status: 'FORECAST',
          lowerBound: 1.2,
          upperBound: 23.4,
          intervalLevel: 0.8,
          scenarioId: null,
        },
      ],
      evaluations: [],
      limitations: [],
      intervalMethod: 'test',
      selectedModelReason: 'test',
      scenarioAssumptions: null,
    },
    summary: {
      latestValuePeriod: '2024-12-31',
      latestValue: 100,
      yoyChangePct: null,
      forecastTotal: 12.3456789,
      forecastAverage: 12.3456789,
    },
    activityIndex: { baseline: '2019', limitation: null, points: [] },
    events: [],
    limitations: ['Coverage limitation'],
  }
}
function mount(client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  return render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <AnalyticsDashboard />
      </QueryClientProvider>
    </MemoryRouter>,
  )
}
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})
describe('No browser-side numerical distortions', () => {
  it('keeps unrecorded archive years and the current annual period as gaps without inventing observations', () => {
    const a = fixture()
    a.observations = [
      { ...a.observations[0], periodStart: '2010-01-01', periodEnd: '2010-12-31' },
      { ...a.observations[0], periodStart: '2015-01-01', periodEnd: '2015-12-31' },
    ]
    a.forecast.points = []
    const rows = chartRows(a)
    expect(rows).toHaveLength(6)
    expect(rows.find((r) => r.period === '2011-01-01')).toMatchObject({
      observed: null,
      forecast: null,
      status: 'MISSING',
    })
    expect(a.observations).toHaveLength(2)
  })
  it('passes forecast values and bounds unchanged; never anchors lines', () => {
    const a = fixture()
    const rows = chartRows(a)
    expect(rows[0].forecast).toBeNull()
    expect(rows[1].observed).toBeNull()
    expect(rows[2].forecast).toBe(12.3456789)
    expect(rows[2].interval).toEqual([1.2, 23.4])
    expect(a.forecast.points[0].value).toBe(12.3456789)
  })
  it('keeps missing observations as chart gaps, never zero', () => {
    expect(chartRows(fixture())[1]).toMatchObject({
      observed: null,
      forecast: null,
      status: 'SUPPRESSED',
    })
  })
  it('regional comparisons use authoritative values and index values', () => {
    const a = fixture()
    expect(
      comparisonRows([a], false).find((r) => r.period === '2026-01-01')?.['lviv-forecast'],
    ).toBe(12.3456789)
    expect(comparisonRows([a], true)[0].lviv).toBeNull()
  })
  it('restores preferred resolution after switching metrics and blocks unsupported combinations', async () => {
    const region = { id: 'ukraine-total', name: 'Україна', code: 'UA' }
    vi.mocked(getRegistry).mockResolvedValue({
      regions: [region],
      sources: fixture().sources,
      datasetVersion: 'resolution-test',
      metrics: ['arrivals', 'overnight_stays', 'tourism_tax'],
      granularities: ['annual', 'quarterly'],
      capabilities: [
        { regionId: region.id, metric: 'arrivals', granularities: ['annual'] },
        { regionId: region.id, metric: 'overnight_stays', granularities: ['quarterly'] },
      ],
    })
    vi.mocked(analyze).mockResolvedValue({ ...fixture(), region })
    mount()
    await waitFor(() =>
      expect(analyze).toHaveBeenLastCalledWith(
        expect.objectContaining({ granularity: 'annual' }),
        expect.anything(),
      ),
    )
    fireEvent.change(screen.getByLabelText('Показник'), { target: { value: 'overnight_stays' } })
    await waitFor(() =>
      expect(analyze).toHaveBeenLastCalledWith(
        expect.objectContaining({ granularity: 'quarterly' }),
        expect.anything(),
      ),
    )
    fireEvent.change(screen.getByLabelText('Горизонт'), { target: { value: '4' } })
    await waitFor(() =>
      expect(analyze).toHaveBeenLastCalledWith(
        expect.objectContaining({ horizon: 4 }),
        expect.anything(),
      ),
    )
    fireEvent.change(screen.getByLabelText('Показник'), { target: { value: 'arrivals' } })
    await waitFor(() =>
      expect(analyze).toHaveBeenLastCalledWith(
        expect.objectContaining({ granularity: 'annual', horizon: 2 }),
        expect.anything(),
      ),
    )
    const calls = vi.mocked(analyze).mock.calls.length
    fireEvent.change(screen.getByLabelText('Показник'), { target: { value: 'tourism_tax' } })
    expect(
      await screen.findByText('Для України загалом цього показника немає. Оберіть область.'),
    ).toBeTruthy()
    expect(analyze).toHaveBeenCalledTimes(calls)
  })
  it('renders backend summaries, dates and provenance', async () => {
    vi.mocked(getRegistry).mockResolvedValue({
      regions: [fixture().region],
      sources: fixture().sources,
      datasetVersion: 'test',
      metrics: ['overnight_stays', 'arrivals'],
      granularities: ['annual', 'monthly'],
    })
    vi.mocked(analyze).mockResolvedValue(fixture())
    mount()
    expect(await screen.findByText('Львівська область', { selector: 'option' })).toBeTruthy()
    await waitFor(() => expect(screen.getAllByText('12,35').length).toBeGreaterThan(0))
    expect(screen.getByRole('link', { name: 'Держстат' }).getAttribute('href')).toBe(
      'https://stat.gov.ua/',
    )
    expect(screen.getAllByText('2024-12-31').length).toBeGreaterThan(0)
  })
  it('refreshes the numerical analysis when the backend model version changes', async () => {
    const a = fixture()
    a.region = { id: 'ukraine-total', name: 'Україна', code: 'UA' }
    a.metric = 'arrivals'
    a.observations = a.observations.map((o) => ({
      ...o,
      regionId: 'ukraine-total',
      metric: 'arrivals',
    }))
    const registry = {
      regions: [a.region],
      sources: a.sources,
      datasetVersion: 'unchanged-data',
      modelVersion: 'v1',
      metrics: ['arrivals'] as const,
      granularities: ['annual'] as const,
    }
    vi.mocked(getRegistry).mockResolvedValue({
      ...registry,
      metrics: [...registry.metrics],
      granularities: [...registry.granularities],
    })
    vi.mocked(analyze).mockResolvedValue(a)
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    mount(client)
    await waitFor(() => expect(analyze).toHaveBeenCalledTimes(1))
    act(() => client.setQueryData(['analytics-registry'], { ...registry, modelVersion: 'v2' }))
    await waitFor(() => expect(analyze).toHaveBeenCalledTimes(2))
  })
  it('switches region/metric/mode without retaining another region snapshot', async () => {
    const other = { id: 'odesa', name: 'Одеська область', code: 'UA51' }
    vi.mocked(getRegistry).mockResolvedValue({
      regions: [fixture().region, other],
      sources: fixture().sources,
      datasetVersion: 'test',
      metrics: ['overnight_stays', 'arrivals'],
      granularities: ['annual'],
    })
    vi.mocked(analyze).mockImplementation(async (options) => ({
      ...fixture(),
      region: options.regionId === 'odesa' ? other : fixture().region,
      metric: options.metric,
      forecast: {
        ...fixture().forecast,
        status: 'INSUFFICIENT_DATA',
        points: [],
        reasons: ['Insufficient verified inputs'],
      },
    }))
    mount()
    await screen.findByText('Львівська область', { selector: 'option' })
    fireEvent.change(screen.getByLabelText('Регіон'), { target: { value: 'odesa' } })
    fireEvent.change(screen.getByLabelText('Показник'), { target: { value: 'arrivals' } })
    const tab = screen.getByRole('tab', { name: 'Прогноз із перевіркою' })
    fireEvent.click(tab)
    expect(await screen.findByText(/Прогноз не побудовано: останні офіційні дані/)).toBeTruthy()
    expect(tab.getAttribute('aria-selected')).toBe('true')
  })
  it('shows all three scenario paths at once and starts them from the last observation', () => {
    const a = fixture()
    a.observations = [a.observations[0]]
    a.forecast.trajectories = (['pessimistic', 'baseline', 'optimistic'] as const).map((id, i) => ({
      id,
      changePct: i,
      points: [
        {
          ...a.forecast.points[0],
          periodStart: '2025-01-01',
          periodEnd: '2025-12-31',
          value: 90 + i,
        },
      ],
    }))
    const rows = chartRows(a)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({
      observed: 100,
      pessimistic: 100,
      baseline: 100,
      optimistic: 100,
    })
    expect(rows[1]).toMatchObject({ observed: null, pessimistic: 90, baseline: 91, optimistic: 92 })
  })
})
