import { useState } from 'react'
import { ComposableMap, Geographies, Geography } from 'react-simple-maps'
import type { AnalyticsRegion } from '@flowtrip/shared'
import geometry from '../assets/ukraine-adm1.json'
import { formatNumber } from '../api/analytics'
export interface MapValue {
  regionId: string
  value: number | null
  periodStart?: string | null
  periodEnd?: string | null
  status?: string
  yoyChangePct?: number | null
  activityIndex?: number | null
  forecastValue?: number | null
  availability?: string
}
export type MapMode = 'observed' | 'change' | 'index' | 'availability' | 'forecast'
export const mapRegionIds = geometry.features.map((f) => f.properties.regionId)
interface Props {
  regions: AnalyticsRegion[]
  values: MapValue[]
  selected: string
  onSelect: (id: string) => void
  mode: MapMode
  metricLabel: string
  loading?: boolean
}
export function mapDisplayValue(row: MapValue | undefined, mode: MapMode): number | null {
  return mode === 'change'
    ? (row?.yoyChangePct ?? null)
    : mode === 'index'
      ? (row?.activityIndex ?? null)
      : mode === 'forecast'
        ? (row?.forecastValue ?? null)
        : (row?.value ?? null)
}
const blue = ['#eff6ff', '#dbeafe', '#bfdbfe', '#93c5fd', '#60a5fa', '#2563eb']
export function UkraineMap({
  regions,
  values,
  selected,
  onSelect,
  mode,
  metricLabel,
  loading,
}: Props) {
  const [active, setActive] = useState<string | null>(null)
  const rows = new Map(values.map((v) => [v.regionId, v]))
  const names = new Map(regions.map((r) => [r.id, r.name]))
  const finite = values
    .filter((v) => v.regionId !== 'ukraine-total')
    .map((v) => mapDisplayValue(v, mode))
    .filter((v): v is number => v !== null)
  const max = Math.max(...finite, 1)
  function fill(id: string) {
    const row = rows.get(id)
    const v = mapDisplayValue(row, mode)
    if (mode === 'availability')
      return row?.value === null || !row ? 'url(#missing-region)' : '#93c5fd'
    if (v === null) return 'url(#missing-region)'
    if (mode === 'change') return v < 0 ? '#fca5a5' : v === 0 ? '#f1f5f9' : '#86efac'
    return blue[Math.min(5, Math.floor((v / max) * 5))]
  }
  const current = active ? rows.get(active) : undefined
  return (
    <div className="ts-map-wrap" aria-busy={loading}>
      <div className="ts-map-canvas">
        <ComposableMap
          projection="geoMercator"
          projectionConfig={{ center: [31.5, 48.5], scale: 2100 }}
          width={800}
          height={500}
          role="group"
          aria-label="Інтерактивна карта областей України"
        >
          <defs>
            <pattern id="missing-region" width="7" height="7" patternUnits="userSpaceOnUse">
              <rect width="7" height="7" fill="#f1f5f9" />
              <path d="M0 7L7 0" stroke="#cbd5e1" strokeWidth="1" />
            </pattern>
          </defs>
          <Geographies geography={geometry}>
            {({ geographies }) =>
              geographies.map((geo) => {
                const id = geo.properties.regionId
                const name = names.get(id) ?? geo.properties.shapeName
                const row = rows.get(id)
                return (
                  <Geography
                    key={id}
                    geography={geo}
                    role="button"
                    tabIndex={0}
                    aria-label={`${name}: ${mapDisplayValue(row, mode) === null ? 'немає даних' : formatNumber(mapDisplayValue(row, mode))}`}
                    aria-pressed={selected === id}
                    onClick={() => {
                      onSelect(id)
                      setActive(id)
                    }}
                    onFocus={() => setActive(id)}
                    onBlur={() => setActive(null)}
                    onMouseEnter={() => setActive(id)}
                    onMouseLeave={() => setActive(null)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onSelect(id)
                        setActive(id)
                      }
                    }}
                    fill={fill(id)}
                    stroke={selected === id ? '#172033' : '#fff'}
                    strokeWidth={selected === id ? 2.7 : 1.1}
                    style={{
                      default: { outline: 'none' },
                      hover: { fill: '#60a5fa', cursor: 'pointer', outline: 'none' },
                      pressed: { outline: 'none' },
                    }}
                    className="ts-map-region"
                  />
                )
              })
            }
          </Geographies>
        </ComposableMap>
        {active && (
          <div className="ts-map-tooltip" role="status">
            <strong>{names.get(active) ?? active}</strong>
            <span>
              {metricLabel}: {formatNumber(mapDisplayValue(current, mode))}
              {mode === 'change' ? '%' : ''}
            </span>
            <small>
              {current?.periodEnd ?? 'Спостереження відсутні'} ·{' '}
              {current?.status === 'OBSERVED'
                ? 'Зафіксовані дані'
                : (current?.status ?? 'Немає даних')}
            </small>
          </div>
        )}
      </div>
      <div className="ts-map-legend">
        <span>
          {mode === 'availability'
            ? 'Наявні спостереження'
            : mode === 'change'
              ? 'Зменшення / без зміни / зростання'
              : mode === 'index'
                ? 'Індекс, порівнянна база 2019 = 100'
                : mode === 'forecast'
                  ? 'Прогнозовані значення'
                  : 'Менше'}
        </span>
        {mode !== 'change' && (
          <div className="ts-map-scale">
            {blue.map((c) => (
              <i key={c} style={{ background: c }} />
            ))}
          </div>
        )}
        <span>{mode === 'observed' ? 'Більше' : ''}</span>
        <span className="ts-missing-key" /> <span>Немає даних</span>
      </div>
      <p className="ts-map-credit">
        Межі:{' '}
        <a
          href="https://www.geoboundaries.org/api/current/gbOpen/UKR/ADM1/"
          target="_blank"
          rel="noreferrer"
        >
          geoBoundaries / © OpenStreetMap contributors
        </a>{' '}
        · ODbL 1.0. Міжнародно визнані кордони України.
      </p>
      <div className="ts-small-regions" aria-label="Вибір малих адміністративних одиниць">
        {['kyiv-city', 'sevastopol', 'crimea'].map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => onSelect(id)}
            aria-pressed={selected === id}
          >
            {names.get(id) ?? id}
          </button>
        ))}
      </div>
    </div>
  )
}
