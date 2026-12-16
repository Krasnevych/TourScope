import { useState } from 'react'
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { Granularity, OverviewSeries } from '@flowtrip/shared'

const units: Record<string, string> = {
  hours: 'год',
  UAH: 'грн',
  UAH_per_litre: 'грн/л',
  UAH_per_USD: 'грн/$',
  million_passengers: 'млн',
  percent_change: '%',
  celsius: '°C',
  mm: 'мм',
  count: '',
  reporting_agents: '',
}
// Related factors share a hue; the second one is dashed, so colour never carries identity alone.
const looks: Record<string, { color: string; dash?: string }> = {
  demand: { color: 'var(--ts-accent)' },
  air_alert_hours: { color: 'var(--ts-f-red)' },
  average_wage: { color: 'var(--ts-f-violet)' },
  hospitality_wage: { color: 'var(--ts-f-violet)', dash: '6 4' },
  retail_turnover: { color: 'var(--ts-f-green)' },
  reporting_tax_agents: { color: 'var(--ts-f-green)', dash: '6 4' },
  fuel_price: { color: 'var(--ts-f-orange)' },
  usd_uah: { color: 'var(--ts-f-yellow)' },
  cpi_growth: { color: 'var(--ts-f-yellow)', dash: '6 4' },
  bus_passengers: { color: 'var(--ts-f-aqua)' },
  rail_passengers: { color: 'var(--ts-f-aqua)', dash: '6 4' },
  temperature_mean: { color: 'var(--ts-f-pink)' },
  precipitation_sum: { color: 'var(--ts-f-pink)', dash: '6 4' },
}
const order = Object.keys(looks)
// Rainfall jumps several-fold between periods and would flatten every other line.
const hiddenAtFirst = ['precipitation_sum']
const look = (id: string) => looks[id] ?? { color: 'rgb(var(--color-app-muted))' }
const number = (v: number) =>
  new Intl.NumberFormat('uk-UA', {
    maximumFractionDigits: Math.abs(v) < 100 ? 1 : 0,
  })
    .format(v)
    .replace(/^-0$/, '0')
    .replace('-', '−')
const withUnit = (s: OverviewSeries, v: number) =>
  s.unit === 'million_UAH'
    ? v >= 1e6
      ? `${(v / 1e6).toLocaleString('uk-UA', { maximumFractionDigits: 2 })} трлн грн`
      : `${number(v / 1000)} млрд грн`
    : `${number(v)} ${units[s.unit] ?? ''}`.trim()
const label = (s: OverviewSeries) => s.name
const signed = (v: number) => `${v > 0 ? '+' : ''}${number(v)}%`
function percentTicks(values: number[]) {
  const low = Math.min(0, ...values)
  const high = Math.max(0, ...values)
  const step = [5, 10, 25, 50, 100, 250, 500].find((s) => (high - low) / s <= 6) ?? 1000
  const result = []
  for (let i = Math.floor(low / step); i <= Math.ceil(high / step); i++) result.push(i * step)
  return result
}
const drawable = (s: OverviewSeries) => s.points.some((p) => p.changePct !== null)
const periodName = (date: string, granularity: Granularity) =>
  granularity === 'annual'
    ? date.slice(0, 4)
    : granularity === 'quarterly'
      ? `${Math.ceil(Number(date.slice(5, 7)) / 3)} кв. ${date.slice(0, 4)}`
      : `${date.slice(5, 7)}.${date.slice(0, 4)}`

function Swatch({ id }: { id: string }) {
  return (
    <svg width="20" height="8" aria-hidden="true">
      <line
        x1="1"
        x2="19"
        y1="4"
        y2="4"
        stroke={look(id).color}
        strokeWidth={id === 'demand' ? 4 : 2.5}
        strokeDasharray={look(id).dash && '5 3'}
      />
    </svg>
  )
}

export function FactorOverview({
  series: unordered,
  granularity,
  demandName,
  regionName,
}: {
  series: OverviewSeries[]
  granularity: Granularity
  demandName: string
  regionName: string
}) {
  const [hidden, setHidden] = useState(hiddenAtFirst)
  const [focus, setFocus] = useState<string | null>(null)
  const series = unordered
    .map((s) => (s.id === 'demand' ? { ...s, name: demandName } : s))
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
  const factors = series.filter((s) => s.id !== 'demand')
  const shown = series.filter((s) => !hidden.includes(s.id) && drawable(s))
  const rows = new Map<string, Record<string, number | string>>()
  for (const s of series)
    for (const p of s.points) {
      const row = rows.get(p.periodStart) ?? { period: p.periodStart }
      if (p.changePct !== null) row[p.forecast ? 'demandForecast' : s.id] = p.changePct
      rows.set(p.periodStart, row)
    }
  // Keep every period on the axis: a skipped year would draw the forecast too close.
  const known = [...rows.keys()].sort()
  const step = { annual: 12, quarterly: 3, monthly: 1 }[granularity]
  for (const d = new Date(known[0]); d < new Date(known[known.length - 1]); ) {
    const period = d.toISOString().slice(0, 10)
    if (!rows.has(period)) rows.set(period, { period })
    d.setUTCMonth(d.getUTCMonth() + step)
  }
  const demand = series.find((s) => s.id === 'demand')
  const lastKnown = demand?.points.filter((p) => !p.forecast).at(-1)
  // The dashed line only starts here on screen; the tooltip reads values from `points`.
  if (lastKnown?.changePct != null && demand?.points.some((p) => p.forecast))
    rows.get(lastKnown.periodStart)!.demandForecast = lastKnown.changePct
  const data = [...rows.values()].sort((a, b) => String(a.period).localeCompare(String(b.period)))
  const start = demand?.points[0] && periodName(demand.points[0].periodStart, granularity)
  const ticks = percentTicks(shown.flatMap((s) => s.points.map((p) => p.changePct ?? 0)))
  const dim = (id: string) => (!focus || focus === 'demand' ? 0.7 : focus === id ? 1 : 0.12)

  return (
    <section className="ts-panel ts-overview" aria-label="Загальний аналіз">
      <div className="ts-panel-heading">
        <div>
          <h2>Загальний аналіз: попит і всі чинники</h2>
          <p>
            {regionName} · зміна у відсотках від {start}. Усі лінії стартують з 0%.
          </p>
        </div>
        <div className="ts-overview-actions">
          <button onClick={() => setHidden([])} disabled={!hidden.length}>
            Усі чинники
          </button>
          <button onClick={() => setHidden(factors.map((s) => s.id))}>Лише попит</button>
        </div>
      </div>
      <div
        className="ts-overview-chart"
        role="img"
        aria-label={`Зміна попиту й чинників у відсотках від ${start}: ${shown.map(label).join(', ')}. Реальні значення — у картках нижче.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 10, right: 20, bottom: 4, left: 0 }}>
            <CartesianGrid vertical={false} stroke="rgb(var(--color-chart-grid))" />
            <XAxis
              dataKey="period"
              tickFormatter={(v) => periodName(String(v), granularity)}
              minTickGap={30}
              padding={{ left: 12, right: 12 }}
            />
            <YAxis
              width={60}
              ticks={ticks}
              domain={[ticks[0], ticks[ticks.length - 1]]}
              tickFormatter={(v) => signed(Number(v))}
            />
            <ReferenceLine y={0} stroke="rgb(var(--color-app-muted))" />
            <Tooltip
              content={({ active, label: period }) =>
                active && period ? (
                  <div className="ts-overview-tip">
                    <strong>{periodName(String(period), granularity)}</strong>
                    {shown.map((s) => {
                      const p = s.points.find((x) => x.periodStart === period)
                      return (
                        p && (
                          <div key={s.id}>
                            <Swatch id={s.id} />
                            <span>
                              {label(s)}
                              {p.forecast && ' (прогноз)'}
                            </span>
                            <b>{withUnit(s, p.value)}</b>
                            <em>{p.changePct !== null && signed(p.changePct)}</em>
                          </div>
                        )
                      )
                    })}
                  </div>
                ) : null
              }
            />
            {shown
              .filter((s) => s.id !== 'demand')
              .map((s) => (
                <Line
                  key={s.id}
                  type="monotone"
                  dataKey={s.id}
                  stroke={look(s.id).color}
                  strokeDasharray={look(s.id).dash}
                  strokeOpacity={dim(s.id)}
                  strokeWidth={focus === s.id ? 3.5 : 1.75}
                  dot={
                    granularity === 'annual' && {
                      r: 2.5,
                      strokeDasharray: '0',
                      fill: look(s.id).color,
                      fillOpacity: dim(s.id),
                    }
                  }
                  connectNulls
                  isAnimationActive={false}
                />
              ))}
            <Line
              type="monotone"
              dataKey="demand"
              stroke="var(--ts-accent)"
              strokeWidth={4}
              dot={{ r: 4, fill: 'var(--ts-accent)' }}
              connectNulls
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="demandForecast"
              stroke="var(--ts-accent)"
              strokeWidth={3}
              strokeDasharray="7 5"
              dot={{
                r: 4,
                strokeDasharray: '0',
                fill: 'rgb(var(--color-app-surface))',
                strokeWidth: 2,
              }}
              connectNulls
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="ts-factors">
        {series.map((s) => {
          const { value, change, changeUnit, periodStart } = s.latest
          const own = drawable(s) && s.points[0].periodStart !== demand?.points[0].periodStart
          return (
            <button
              key={s.id}
              aria-pressed={shown.includes(s)}
              disabled={s.id === 'demand' || !drawable(s)}
              onClick={() =>
                setHidden((h) => (h.includes(s.id) ? h.filter((x) => x !== s.id) : [...h, s.id]))
              }
              onMouseEnter={() => setFocus(s.id)}
              onMouseLeave={() => setFocus(null)}
              onFocus={() => setFocus(s.id)}
              onBlur={() => setFocus(null)}
            >
              <span>
                <Swatch id={s.id} /> {label(s)}
              </span>
              <strong>{withUnit(s, value)}</strong>
              <small>
                {change !== null &&
                  `${change > 0 ? '+' : ''}${number(change)}${
                    changeUnit === '%' ? '%' : s.unit === 'percent_change' ? ' в.п.' : ' °C'
                  } за рік · `}
                {periodName(periodStart, granularity)}
                {own && ` · лінія від ${periodName(s.points[0].periodStart, granularity)}`}
                {s.scope === 'country' && regionName !== 'Україна' && ' · Україна'}
              </small>
            </button>
          )
        })}
      </div>
      <p className="ts-overview-note">
        Натисніть картку, щоб сховати чи показати лінію. Пунктир — прогноз попиту. Лінія інфляції —
        накопичене зростання цін. Температуру у відсотках не рахують, тому вона лише на картці.
        Схожий рух ліній не доводить, що одне спричиняє інше.
      </p>
    </section>
  )
}
