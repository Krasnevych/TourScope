import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { AnalysisResponse, FactorBundle, MultifactorResult } from '@flowtrip/shared'
import { MultifactorGraph } from './MultifactorGraph'
import apiClient from '../api/client'
vi.mock('../api/client', () => ({ default: { get: vi.fn() } }))
vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => children,
  ComposedChart: ({ data }: { data: unknown }) => (
    <pre data-testid="graph-data">{JSON.stringify(data)}</pre>
  ),
  Area: () => null,
  ErrorBar: () => null,
  ReferenceLine: () => null,
  ReferenceArea: () => null,
  CartesianGrid: () => null,
  Legend: () => null,
  Line: () => null,
  Tooltip: () => null,
  XAxis: () => null,
  YAxis: () => null,
}))
const analysis = {
  datasetVersion: 'target-test',
  region: { id: 'lviv', name: 'Львівська область' },
  metric: 'taxable_accommodation_nights',
  granularity: 'quarterly',
  observations: [{ periodStart: '2026-04-01', value: 576178, status: 'OBSERVED' }],
} as AnalysisResponse
const factors = {
  version: 'factor-test',
  definitions: {
    temperature_mean: { name: 'Температура', unit: 'celsius' },
    usd_uah: { name: 'Курс USD', unit: 'UAH_per_USD' },
  },
  records: [
    { indicator: 'temperature_mean', periodStart: '2026-04-01', value: 13.25 },
    { indicator: 'usd_uah', periodStart: '2026-04-01', value: 42.123456789 },
  ],
  sources: [],
} as unknown as FactorBundle
const result = {
  runId: 'test-run',
  version: 'test',
  factorVersion: 'factor-test',
  regionId: 'lviv',
  limitations: ['Публікаційні версії невідомі'],
  modes: [
    {
      mode: 'nowcast',
      status: 'OK',
      modelId: 'seasonal_naive',
      point: {
        periodStart: '2026-07-01',
        periodEnd: '2026-09-30',
        value: 770696.1234567,
        status: 'ESTIMATED',
        intervalOffsets: [470696.1234567, 429303.8765433],
        lowerBound: 300000,
        upperBound: 1200000,
        intervalLevel: 0.8,
      },
      usedFactors: [],
      evaluations: [],
      selectionCandidates: [],
      reasons: [],
    },
    {
      mode: 'forecast',
      status: 'OK',
      modelId: 'last_value',
      point: {
        periodStart: '2027-01-01',
        periodEnd: '2027-03-31',
        value: 523819.9876543,
        status: 'FORECAST',
        intervalOffsets: [323819.9876543, 276180.0123457],
        lowerBound: 200000,
        upperBound: 800000,
        intervalLevel: 0.8,
      },
      usedFactors: [],
      evaluations: [],
      selectionCandidates: [],
      reasons: [],
    },
  ],
} as unknown as MultifactorResult
function mount(a = analysis) {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MultifactorGraph analysis={a} />
    </QueryClientProvider>,
  )
}
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})
describe('Unified demand and factor graph', () => {
  it('preserves backend predictions exactly and leaves the intervening quarter empty', async () => {
    vi.mocked(apiClient.get).mockImplementation(async (url) => ({
      data: String(url).includes('/factors') ? factors : result,
    }))
    mount()
    await screen.findByText('Сезонний базовий метод', { exact: false })
    const rows = JSON.parse(screen.getByTestId('graph-data').textContent!)
    expect(rows.find((r: { period: string }) => r.period === '2026-07-01').estimate).toBe(
      770696.1234567,
    )
    expect(rows.find((r: { period: string }) => r.period === '2027-01-01').forecast).toBe(
      523819.9876543,
    )
    expect(
      rows.find((r: { period: string }) => r.period === '2026-07-01').forecastInterval,
    ).toBeUndefined()
    expect(
      rows.find((r: { period: string }) => r.period === '2026-07-01').estimateInterval,
    ).toEqual([470696.1234567, 429303.8765433])
    expect(rows.find((r: { period: string }) => r.period === '2026-10-01')).toEqual({
      period: '2026-10-01',
    })
    expect(
      screen.getAllByText(
        'Чинники показані для контексту; обраний базовий метод їх не використовує.',
      ),
    ).toHaveLength(2)
    fireEvent.change(screen.getByLabelText('Чинник попиту'), { target: { value: 'usd_uah' } })
    await waitFor(() =>
      expect(screen.getByTestId('graph-data').textContent).toContain('42.123456789'),
    )
    expect(screen.getByTestId('graph-data').textContent).toContain('523819.9876543')
  })
  it('does not fabricate a forecast when service fails and offers recovery', async () => {
    vi.mocked(apiClient.get).mockImplementation(async (url) => {
      if (String(url).includes('/factors')) return { data: factors }
      throw new Error('service unavailable')
    })
    mount()
    await screen.findByRole('alert')
    expect(screen.queryByText('Сезонний базовий метод', { exact: false })).toBeNull()
    expect(screen.getByRole('button', { name: 'CSV цього графіка з чинниками' })).toBeDisabled()
  })
})
