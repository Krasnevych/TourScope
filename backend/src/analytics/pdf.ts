import type { AnalysisResponse, Granularity, Metric, OverviewSeries } from '@flowtrip/shared'
import PDFDocument from 'pdfkit'
import { resolve } from 'path'

const ink = '#0f172a'
const muted = '#64748b'
const line = '#e2e8f0'
const soft = '#f5f7fb'
const accent = '#2563eb'
const amber = '#d97706'
const good = '#059669'
const bad = '#e11d48'
const LEFT = 42
const WIDTH = 511
const BOTTOM = 780

const metricNames: Record<Metric, string> = {
  overnight_stays: 'Ночівлі',
  taxable_accommodation_nights: 'Доби зі сплатою турзбору',
  arrivals: 'Випадки прибуття',
  establishments: 'Заклади розміщення',
  bed_places: 'Ліжко-місця',
  rooms: 'Номери',
  tourism_tax: 'Туристичний збір (грн)',
  tourism_index: 'Індекс туризму',
}
const granularityNames: Record<Granularity, string> = {
  annual: 'за роками',
  quarterly: 'за кварталами',
  monthly: 'за місяцями',
}
const statusNames: Record<string, string> = {
  OBSERVED: 'Офіційні дані',
  ESTIMATED: 'Оцінка',
  FORECAST: 'Прогноз',
  MISSING: 'Немає даних',
  SUPPRESSED: 'Приховано джерелом',
  NOT_APPLICABLE: 'Не застосовується',
}
const modelNames: Record<string, string> = {
  panel_growth: 'спільна динаміка областей',
  last_value: 'стабільний рівень',
  historical_mean: 'середній рівень',
  drift: 'тренд',
  damped_trend: 'згасаючий тренд',
  seasonal_naive: 'сезонний профіль',
}
const scenarios = [
  { id: 'pessimistic', name: 'Погіршені умови', color: bad, hint: 'як у 20% найслабших випадків' },
  { id: 'baseline', name: 'Базові умови', color: amber, hint: 'типовий темп змін' },
  {
    id: 'optimistic',
    name: 'Поліпшені умови',
    color: good,
    hint: 'як у 20% найсильніших випадків',
  },
] as const
const factorLooks: Record<string, { color: string; dash?: boolean }> = {
  demand: { color: accent },
  air_alert_hours: { color: '#ec4647' },
  average_wage: { color: '#6a4ce2' },
  hospitality_wage: { color: '#6a4ce2', dash: true },
  retail_turnover: { color: '#008a17' },
  reporting_tax_agents: { color: '#008a17', dash: true },
  fuel_price: { color: '#e0601f' },
  usd_uah: { color: '#b98200' },
  cpi_growth: { color: '#b98200', dash: true },
  bus_passengers: { color: '#00927a' },
  rail_passengers: { color: '#00927a', dash: true },
  temperature_mean: { color: '#d9568c' },
  precipitation_sum: { color: '#d9568c', dash: true },
}
const units: Record<string, string> = {
  hours: 'год',
  UAH: 'грн',
  UAH_per_litre: 'грн/л',
  UAH_per_USD: 'грн/$',
  million_passengers: 'млн',
  percent_change: '%',
  celsius: '°C',
  mm: 'мм',
}
const sourceNotes: Record<string, string[]> = {
  'sssu-accommodation': [
    'Держстат рахує лише юридичних осіб; фізичних осіб-підприємців не враховано.',
    'Територіальне охоплення змінилося з 2022 року. Відсутні дані не означають нульовий попит.',
    'У 2018 році змінилася методика, тому порівняння з попередніми роками умовне.',
    'Розміщення охоплює не лише відпочинок, а й ділові та інші поїздки.',
  ],
  'dps-public-dashboard': [
    'Доби зі сплатою турзбору — це не кількість унікальних туристів і не всі ночівлі.',
    'Доби, звільнені від збору, не враховано. Дані охоплюють юридичних осіб і ФОП.',
    'Джерело може переглядати вже опубліковані квартали.',
  ],
  'dart-tax-declarations': [
    'Доби зі сплатою турзбору — це не кількість унікальних туристів і не всі ночівлі.',
  ],
}

const fmt = (v: number, digits = 0): string =>
  new Intl.NumberFormat('uk-UA', { maximumFractionDigits: digits })
    .format(v)
    .replace(/^-0$/, '0')
    .replace('-', '−')
const signed = (v: number): string => `${v > 0 ? '+' : ''}${fmt(v, 1)}%`
const compact = (v: number): string =>
  new Intl.NumberFormat('uk-UA', { notation: 'compact', maximumFractionDigits: 1 }).format(v)
const period = (date: string, g: Granularity): string =>
  g === 'annual'
    ? date.slice(0, 4)
    : g === 'quarterly'
      ? `${Math.ceil(Number(date.slice(5, 7)) / 3)} кв. ${date.slice(0, 4)}`
      : `${date.slice(5, 7)}.${date.slice(0, 4)}`
const factorValue = (s: OverviewSeries, v: number): string =>
  s.unit === 'million_UAH'
    ? v >= 1e6
      ? `${fmt(v / 1e6, 2)} трлн грн`
      : `${fmt(v / 1000, 1)} млрд грн`
    : `${fmt(v, Math.abs(v) < 100 ? 1 : 0)} ${units[s.unit] ?? ''}`.trim()

interface ChartLine {
  color: string
  width: number
  dash?: boolean
  dots?: boolean
  points: Array<{ x: string; y: number }>
}
/** Round axis steps of 1, 2, 2.5 or 5 times a power of ten. */
export function ticks(low: number, high: number): number[] {
  const raw = (high - low || 1) / 5
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw)!
  const result = []
  for (let i = Math.floor(low / step); i <= Math.ceil(high / step); i++) result.push(i * step)
  return result
}
/** Every period between the first and the last one, so a missing year keeps its place. */
function axisPeriods(dates: string[], g: Granularity): string[] {
  const sorted = [...dates].sort()
  const months = { annual: 12, quarterly: 3, monthly: 1 }[g]
  const result = []
  for (
    const d = new Date(sorted[0]);
    d <= new Date(sorted.at(-1)!);
    d.setUTCMonth(d.getUTCMonth() + months)
  )
    result.push(d.toISOString().slice(0, 10))
  return result
}

class Report {
  readonly doc = new PDFDocument({
    size: 'A4',
    margins: { top: 42, left: LEFT, right: LEFT, bottom: 40 },
    bufferPages: true,
    info: { Title: 'TourScope — аналітичний звіт' },
  })
  y = 42
  constructor() {
    const assets = resolve(
      process.env.FLOWTRIP_ROOT ?? resolve(__dirname, '../../..'),
      'backend/assets',
    )
    this.doc.registerFont('regular', resolve(assets, 'DejaVuSans.ttf'))
    this.doc.registerFont('bold', resolve(assets, 'DejaVuSans-Bold.ttf'))
  }
  text(
    value: string,
    x: number,
    y: number,
    o: { size?: number; bold?: boolean; color?: string; width?: number; align?: 'right' } = {},
  ): number {
    this.doc
      .font(o.bold ? 'bold' : 'regular')
      .fontSize(o.size ?? 9)
      .fillColor(o.color ?? ink)
    const options = { width: o.width ?? WIDTH, align: o.align, lineGap: 2 }
    const height = this.doc.heightOfString(value, options)
    this.doc.text(value, x, y, options)
    return height
  }
  need(height: number): void {
    if (this.y + height <= BOTTOM) return
    this.doc.addPage()
    this.y = 42
  }
  heading(title: string, note?: string, keep = 60): void {
    this.need(keep)
    this.y += this.text(title, LEFT, this.y, { size: 13, bold: true }) + 2
    if (note) this.y += this.text(note, LEFT, this.y, { size: 8, color: muted }) + 2
    this.y += 6
  }
  bullets(items: string[]): void {
    for (const item of items) {
      this.doc.font('regular').fontSize(9)
      this.need(this.doc.heightOfString(item, { width: WIDTH - 14, lineGap: 2 }) + 5)
      this.doc.circle(LEFT + 3, this.y + 5.5, 1.8).fill(accent)
      this.y += this.text(item, LEFT + 14, this.y, { width: WIDTH - 14 }) + 4
    }
    this.y += 10
  }
  cards(
    items: Array<{ label: string; value: string; note: string; color?: string }>,
    valueSize = 15,
  ): void {
    const gap = 9
    const width = (WIDTH - gap * (items.length - 1)) / items.length
    this.need(80)
    items.forEach((c, i) => {
      const x = LEFT + i * (width + gap)
      this.doc.roundedRect(x, this.y, width, 70, 6).fill(soft)
      if (c.color) this.doc.roundedRect(x, this.y, 3, 70, 1.5).fill(c.color)
      this.text(c.label, x + 11, this.y + 9, { size: 8, color: muted, width: width - 16 })
      this.text(c.value, x + 11, this.y + 22, { size: valueSize, bold: true, width: width - 16 })
      this.text(c.note, x + 11, this.y + 46, { size: 7.5, color: muted, width: width - 14 })
    })
    this.y += 86
  }
  chart(
    lines: ChartLine[],
    g: Granularity,
    label: (v: number) => string,
    height: number,
    band: Array<{ x: string; low: number; high: number }> = [],
  ): void {
    const { doc } = this
    const all = lines.flatMap((l) => l.points)
    const values = [...all.map((p) => p.y), ...band.flatMap((b) => [b.low, b.high])]
    const steps = ticks(Math.min(0, ...values), Math.max(0, ...values))
    const [low, high] = [steps[0], steps.at(-1)!]
    const axis = axisPeriods([...all.map((p) => p.x), ...band.map((b) => b.x)], g)
    this.need(height + 24)
    const top = this.y + 4
    const left = LEFT + 48
    const width = WIDTH - 62
    const px = (x: string): number =>
      left + 8 + (axis.indexOf(x) / Math.max(1, axis.length - 1)) * (width - 8)
    const py = (v: number): number => top + height - ((v - low) / (high - low)) * height
    for (const step of steps) {
      doc
        .moveTo(left, py(step))
        .lineTo(left + width, py(step))
        .lineWidth(step === 0 ? 1 : 0.5)
        .stroke(step === 0 ? '#94a3b8' : line)
      this.text(label(step), LEFT, py(step) - 4.5, {
        size: 7.5,
        color: muted,
        width: 42,
        align: 'right',
      })
    }
    const every = Math.ceil(axis.length / (g === 'annual' ? 14 : 8))
    axis.forEach((x, i) => {
      if (i % every === 0) {
        doc.font('regular').fontSize(7.5).fillColor(muted)
        const name = period(x, g)
        doc.text(name, px(x) - doc.widthOfString(name) / 2, top + height + 6, { lineBreak: false })
      }
    })
    if (band.length > 1) {
      doc.moveTo(px(band[0].x), py(band[0].high))
      for (const b of band.slice(1)) doc.lineTo(px(b.x), py(b.high))
      for (const b of [...band].reverse()) doc.lineTo(px(b.x), py(b.low))
      doc.closePath().fillOpacity(0.14).fill(amber).fillOpacity(1)
    }
    for (const l of lines) {
      if (!l.points.length) continue
      doc.lineWidth(l.width).lineJoin('round').lineCap('round')
      if (l.dash) doc.dash(4, { space: 3.5 })
      else doc.undash()
      l.points.forEach((p, i) => (i ? doc.lineTo(px(p.x), py(p.y)) : doc.moveTo(px(p.x), py(p.y))))
      doc.stroke(l.color).undash()
      if (l.dots)
        for (const p of l.points) doc.circle(px(p.x), py(p.y), l.width + 0.6).fill(l.color)
    }
    this.y = top + height + 24
  }
  legend(items: Array<{ name: string; color: string; dash?: boolean }>): void {
    let x = LEFT
    for (const item of items) {
      this.doc.font('regular').fontSize(8)
      const width = this.doc.widthOfString(item.name) + 34
      if (x + width > LEFT + WIDTH) {
        x = LEFT
        this.y += 14
      }
      this.doc
        .moveTo(x, this.y + 5)
        .lineTo(x + 15, this.y + 5)
        .lineWidth(2)
      if (item.dash) this.doc.dash(4, { space: 3 })
      this.doc.stroke(item.color).undash()
      this.text(item.name, x + 20, this.y, { size: 8, width })
      x += width
    }
    this.y += 22
  }
  table(head: string[], widths: number[], rows: string[][]): void {
    const draw = (cells: string[], bold: boolean): void => {
      let x = LEFT
      cells.forEach((c, i) => {
        this.text(c, x + 6, this.y + 4.5, {
          size: 8,
          bold,
          color: bold ? muted : ink,
          width: widths[i] - 12,
          align: i ? 'right' : undefined,
        })
        x += widths[i]
      })
      this.y += 19
    }
    this.need(60)
    draw(head, true)
    rows.forEach((cells, i) => {
      if (this.y + 19 > BOTTOM) {
        this.need(1000)
        draw(head, true)
      }
      if (i % 2 === 0) this.doc.rect(LEFT, this.y, WIDTH, 19).fill(soft)
      draw(cells, false)
    })
    this.y += 16
  }
}

export async function pdfReport(a: AnalysisResponse): Promise<Buffer> {
  const r = new Report()
  const { doc } = r
  const chunks: Buffer[] = []
  const done = new Promise<Buffer>((ok, reject) => {
    doc.on('data', (b: Buffer) => chunks.push(b))
    doc.on('end', () => ok(Buffer.concat(chunks)))
    doc.on('error', reject)
  })
  const g = a.granularity
  const f = a.forecast
  const metric = metricNames[a.metric]
  const index = a.metric === 'tourism_index'
  const digits = index ? 1 : 0
  const observed = a.observations.filter((o) => o.status === 'OBSERVED' && o.value !== null)
  const last = observed.at(-1)
  const next = f.points[0]
  const created = new Intl.DateTimeFormat('uk-UA', {
    dateStyle: 'long',
    timeZone: 'Europe/Kyiv',
  }).format(new Date(f.generatedAt))

  doc.rect(0, 0, doc.page.width, 104).fill(ink)
  r.text('TourScope · аналітичний звіт', LEFT, 24, { size: 9, color: '#93c5fd' })
  r.text(a.region.name, LEFT, 39, { size: 22, bold: true, color: '#ffffff' })
  r.text(`${metric} · ${granularityNames[g]} · ${created}`, LEFT, 72, {
    size: 9.5,
    color: '#cbd5e1',
  })
  r.y = 122

  const change = last && next && last.value ? (next.value / last.value! - 1) * 100 : null
  r.cards([
    {
      label: 'Останні дані',
      value: last ? fmt(last.value!, digits) : 'Немає',
      note: last
        ? `${period(last.periodStart, g)}${a.summary.yoyChangePct === null ? '' : ` · ${signed(a.summary.yoyChangePct)} за рік`}`
        : 'немає спостережень',
      color: accent,
    },
    ...(next
      ? [
          {
            label: next.status === 'ESTIMATED' ? 'Оцінка' : 'Прогноз',
            value: fmt(next.value, digits),
            note: `${period(next.periodStart, g)}${change === null || g !== 'annual' ? '' : ` · ${signed(change)} до останніх`}`,
            color: amber,
          },
        ]
      : []),
    ...(f.backtest
      ? [
          {
            label: 'Середня похибка моделі',
            value: `${fmt(f.backtest.errorPct, 1)}%`,
            note: `прогноз «без змін»: ${fmt(f.backtest.baselineErrorPct, 1)}%`,
            color: good,
          },
        ]
      : []),
  ])

  if (observed.length) {
    const lastPoint = { x: last!.periodStart, y: last!.value! }
    const path = (points: Array<{ periodStart: string; value: number }>): ChartLine['points'] => [
      ...(points[0]?.periodStart > lastPoint.x ? [lastPoint] : []),
      ...points.map((p) => ({ x: p.periodStart, y: p.value })),
    ]
    const compare = a.mode === 'scenarios' && f.trajectories
    const future: Array<ChartLine & { name: string }> = !f.points.length
      ? []
      : compare
        ? scenarios.map((s) => ({
            name: s.name,
            color: s.color,
            width: 2,
            dash: true,
            dots: true,
            points: path(f.trajectories!.find((t) => t.id === s.id)?.points ?? []),
          }))
        : [
            {
              name: 'Прогноз',
              color: amber,
              width: 2.2,
              dash: true,
              dots: true,
              points: path(f.points),
            },
          ]
    const ranged = f.points.filter((p) => p.lowerBound !== null && p.upperBound !== null)
    const band =
      compare || !ranged.length || ranged[0].periodStart <= lastPoint.x
        ? []
        : [
            { x: lastPoint.x, low: lastPoint.y, high: lastPoint.y },
            ...ranged.map((p) => ({ x: p.periodStart, low: p.lowerBound!, high: p.upperBound! })),
          ]
    r.heading(
      f.points.length ? `Динаміка та прогноз${index ? ', 2021 = 100' : ''}` : 'Динаміка',
      undefined,
      290,
    )
    r.chart(
      [
        {
          color: accent,
          width: 2.4,
          dots: observed.length < 30,
          points: observed.map((o) => ({ x: o.periodStart, y: o.value! })),
        },
        ...future,
      ],
      g,
      compact,
      200,
      band,
    )
    r.legend([{ name: index ? 'Розрахунок' : 'Офіційні дані', color: accent }, ...future])
    if (band.length)
      r.y +=
        r.text(
          `Смуга — можливий діапазон: ${ranged
            .map(
              (p) =>
                `${period(p.periodStart, g)} — від ${fmt(p.lowerBound!, digits)} до ${fmt(p.upperBound!, digits)}`,
            )
            .slice(0, 3)
            .join('; ')}.`,
          LEFT,
          r.y - 6,
          { size: 8, color: muted },
        ) + 6
  }

  if (f.trajectories?.length) {
    const end = f.trajectories[0].points.at(-1)
    r.heading(
      `Сценарії${end ? ` на ${period(end.periodStart, g)}` : ''}`,
      'Темпи взято зі змін у всіх областях після 2022 року. Це не вплив окремих причин.',
      120,
    )
    r.cards(
      scenarios.flatMap((s) => {
        const t = f.trajectories!.find((x) => x.id === s.id)
        const p = t?.points.at(-1)
        return t && p
          ? [
              {
                label: s.name,
                value: fmt(p.value, digits),
                note: `${signed(t.changePct)}\n${s.hint}`,
                color: s.color,
              },
            ]
          : []
      }),
      14,
    )
  }

  if (a.intelligence?.insights.length) {
    r.heading('Головне')
    r.bullets(a.intelligence.insights)
  }

  const overview = (a.overview ?? []).filter((s) => s.points.some((p) => 'changePct' in p))
  if (overview.length) {
    const label = (s: OverviewSeries): string => (s.id === 'demand' ? metric : s.name)
    const start = period(overview[0].points[0].periodStart, g)
    // Same default as on screen: rainfall would flatten every other line.
    const drawn = overview.filter(
      (s) => s.id !== 'precipitation_sum' && s.points.some((p) => p.changePct !== null),
    )
    const toLine = (s: OverviewSeries, forecast: boolean): ChartLine => {
      const known = s.points.filter((p) => !p.forecast)
      const points = forecast ? [known.at(-1)!, ...s.points.filter((p) => p.forecast)] : known
      const demand = s.id === 'demand'
      return {
        color: factorLooks[s.id]?.color ?? muted,
        dash: forecast || factorLooks[s.id]?.dash,
        width: demand ? 2.8 : 1.3,
        dots: demand || g === 'annual',
        points: points
          .filter((p) => p.changePct !== null)
          .map((p) => ({ x: p.periodStart, y: p.changePct! })),
      }
    }
    r.heading('Попит і чинники', `Зміна у відсотках від ${start}. Усі лінії стартують з 0%.`, 320)
    const [demand, ...factors] = drawn
    r.chart(
      [
        ...factors.map((s) => toLine(s, false)),
        toLine(demand, false),
        ...(demand.points.some((p) => p.forecast) ? [toLine(demand, true)] : []),
      ],
      g,
      (v) => signed(v),
      215,
    )
    r.legend(drawn.map((s) => ({ name: label(s), ...(factorLooks[s.id] ?? { color: muted }) })))
    r.table(
      ['Показник', 'Останнє значення', 'Період', 'Зміна за рік', `Від ${start}`],
      [171, 100, 70, 80, 90],
      overview.map((s) => {
        const { value, change: c, changeUnit } = s.latest
        const total = s.points.filter((p) => !p.forecast).at(-1)?.changePct
        return [
          `${label(s)}${s.scope === 'country' && a.region.id !== 'ukraine-total' ? ' (Україна)' : ''}`,
          factorValue(s, value),
          period(s.latest.periodStart, g),
          c === null
            ? '—'
            : changeUnit === '%'
              ? signed(c)
              : `${c > 0 ? '+' : ''}${fmt(c, 1)} ${s.unit === 'percent_change' ? 'в.п.' : '°C'}`,
          total == null ? '—' : signed(total),
        ]
      }),
    )
    r.y +=
      r.text(
        `${index ? 'Чинники входять до індексу з вагою 40%.' : 'Чинники показано для порівняння; прогноз їх не використовує.'} Схожий рух не доводить впливу. Для інфляції останній стовпець — накопичене зростання цін.`,
        LEFT,
        r.y - 8,
        { size: 8, color: muted },
      ) + 12
  }

  const tableHeight = 80 + (a.observations.length + f.points.length) * 19
  r.heading('Дані за періодами', undefined, tableHeight < BOTTOM - 42 ? tableHeight : 100)
  r.table(
    ['Період', metric, 'Можливий діапазон', 'Тип'],
    [90, 135, 166, 120],
    [
      ...a.observations.map((o) => [
        period(o.periodStart, g),
        o.value === null ? '—' : fmt(o.value, digits),
        '—',
        index && o.status === 'OBSERVED' ? 'Розрахунок' : statusNames[o.status],
      ]),
      ...f.points.map((p) => [
        period(p.periodStart, g),
        fmt(p.value, digits),
        p.lowerBound === null || p.upperBound === null
          ? '—'
          : `${fmt(p.lowerBound, digits)} – ${fmt(p.upperBound, digits)}`,
        statusNames[p.status],
      ]),
    ],
  )

  const usedSources = a.sources.filter((s) => a.observations.some((o) => o.sourceId === s.id))
  const ukrainian = (items: string[]): string[] => items.filter((t) => /[іїєґа-я]/i.test(t))
  r.heading('Як це пораховано')
  r.bullets([
    ...(f.modelId
      ? [
          `Метод: ${modelNames[f.modelId] ?? f.modelId}.${f.trainingPeriod ? ` Навчальні дані за роки: ${[...new Set(f.trainingPeriod.map((d) => d.slice(0, 4)))].join('–')}.` : ''}`,
        ]
      : []),
    ...(f.backtest
      ? [
          `Перевірка: модель ${f.backtest.checks} разів передбачала вже відомі значення на один період уперед.`,
        ]
      : []),
    ...(f.points.length && f.intervalMethod ? ukrainian([f.intervalMethod]) : []),
    ...(f.points.length ? ukrainian(f.limitations) : []),
    ...new Set(usedSources.flatMap((s) => sourceNotes[s.id] ?? ukrainian(s.limitations))),
  ])

  r.heading('Джерела')
  for (const s of usedSources) {
    r.need(34)
    r.y += r.text(s.name, LEFT, r.y, { bold: true }) + 1
    r.y += r.text(s.url, LEFT, r.y, { size: 7.5, color: accent }) + 7
  }
  if (overview.length)
    r.y +=
      r.text(
        'Чинники: Держстат, НБУ, ДПС, Open-Meteo / ERA5, відкритий набір повітряних тривог. Повний перелік — на сторінці «Джерела даних».',
        LEFT,
        r.y,
        { size: 8, color: muted },
      ) + 8
  r.need(30)
  r.text(
    `Для відтворення: запуск ${a.runId}; набір даних ${a.datasetVersion.slice(0, 12)}; модель ${f.modelVersion}. Точні неокруглені значення — в експорті CSV.`,
    LEFT,
    r.y,
    { size: 7.5, color: muted },
  )

  const pages = doc.bufferedPageRange().count
  for (let i = 0; i < pages; i++) {
    doc.switchToPage(i)
    // Writing inside the bottom margin would otherwise start a new page.
    doc.page.margins.bottom = 0
    r.text(`TourScope · ${a.region.name} · ${metric}`, LEFT, 808, { size: 7.5, color: muted })
    r.text(`${i + 1} / ${pages}`, LEFT, 808, { size: 7.5, color: muted, align: 'right' })
  }
  doc.end()
  return done
}
