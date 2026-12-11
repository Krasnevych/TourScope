import { createHash } from 'crypto'
import { readFileSync } from 'fs'
import { resolve, relative } from 'path'
import type { DatasetBundle, Observation } from '@flowtrip/shared'

export function parseCsv(input: string): Record<string, string>[] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  input = input.replace(/^\uFEFF/, '')
  for (let i = 0; i < input.length; i++) {
    const c = input[i]
    if (c === '"') {
      if (quoted && input[i + 1] === '"') {
        field += '"'
        i++
      } else quoted = !quoted
    } else if (c === ',' && !quoted) {
      row.push(field)
      field = ''
    } else if ((c === '\n' || c === '\r') && !quoted) {
      if (c === '\r' && input[i + 1] === '\n') i++
      row.push(field)
      if (row.some(Boolean)) rows.push(row)
      row = []
      field = ''
    } else field += c
  }
  if (quoted) throw new Error('Unclosed CSV quote')
  if (field || row.length) {
    row.push(field)
    rows.push(row)
  }
  const header = rows.shift()
  if (!header || new Set(header).size !== header.length) throw new Error('Invalid CSV header')
  return rows.map((r) => {
    if (r.length !== header.length) throw new Error('CSV column mismatch')
    return Object.fromEntries(header.map((k, i) => [k, r[i]]))
  })
}
const metricIndicators: Record<string, string> = {
  overnight_stays: 'NIGHTS_NUM_LEGAL',
  arrivals: 'GUESTS_NUM_LEGAL',
  establishments: 'COL_ACCOM_NUM_LEGAL',
  bed_places: 'PLACES_NUM_LEGAL',
  rooms: 'HOTEL_ROOMS_NUM_LEGAL',
}
export function validateBundle(bundle: DatasetBundle): void {
  if (!bundle.version || !bundle.observations.length || !bundle.sources.length)
    throw new Error('Empty/unversioned dataset')
  const regions = new Map(bundle.regions.map((r) => [r.id, r]))
  const sources = new Map(bundle.sources.map((s) => [s.id, s]))
  const ids = new Set<string>()
  for (const o of bundle.observations) {
    if (ids.has(o.id)) throw new Error('Duplicate observation')
    ids.add(o.id)
    if (!regions.has(o.regionId) || !sources.has(o.sourceId))
      throw new Error('Unknown region/source')
    if (o.unit !== 'count' || !metricIndicators[o.metric])
      throw new Error('Unsupported unit/metric')
    if (!['annual', 'quarterly', 'monthly'].includes(o.granularity))
      throw new Error('Unknown granularity')
    if (o.status === 'OBSERVED') {
      if (
        o.value === null ||
        !Number.isFinite(o.value) ||
        o.value < 0 ||
        !Number.isSafeInteger(o.value)
      )
        throw new Error('Invalid observed count')
    } else if (!['MISSING', 'SUPPRESSED', 'NOT_APPLICABLE'].includes(o.status) || o.value !== null)
      throw new Error('Production imports require observed or explicit missing statuses')
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(o.periodStart) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(o.periodEnd) ||
      o.periodEnd < o.periodStart
    )
      throw new Error('Invalid observation period')
    if (
      !o.coverage ||
      !o.methodologicalVersion ||
      !o.rawFile ||
      !o.rawRow ||
      !o.ingestedAt ||
      !o.sourceUrl.startsWith('https://stat.gov.ua/')
    )
      throw new Error('Incomplete provenance')
  }
}
export function loadVerifiedBundle(root: string): DatasetBundle {
  const bundle = JSON.parse(
    readFileSync(resolve(root, 'data/verified-dataset.json'), 'utf8'),
  ) as DatasetBundle
  validateBundle(bundle)
  const raw = new Map<string, Record<string, string>[]>()
  for (const source of bundle.sources) {
    for (const f of source.rawFiles) {
      const filename = resolve(root, f.path)
      if (relative(resolve(root, 'data/raw'), filename).startsWith('..'))
        throw new Error('Raw file outside data directory')
      const bytes = readFileSync(filename)
      if (createHash('sha256').update(bytes).digest('hex') !== f.sha256)
        throw new Error('Raw data hash mismatch')
      raw.set(f.path, parseCsv(bytes.toString('utf8')))
    }
  }
  for (const o of bundle.observations) {
    const row = raw.get(o.rawFile)?.[o.rawRow - 2]
    const region = bundle.regions.find((r) => r.id === o.regionId)
    if (
      !row ||
      row.INDICATOR !== metricIndicators[o.metric] ||
      row.REGION !== region?.code ||
      row.BREAKDOWN !== '_T' ||
      row.BREAKDOWN_CATEGORY !== '_T' ||
      row.UNITS_OF_MEASURE !== '1750'
    )
      throw new Error('Observation does not match raw source dimensions')
    const gran =
      row.FREQ === 'A'
        ? 'annual'
        : row.FREQ === 'M'
          ? 'monthly'
          : row.FREQ === 'Q'
            ? 'quarterly'
            : 'invalid'
    if (gran === 'invalid') throw new Error('Unknown raw frequency')
    const year = Number(row.TIME_PERIOD.slice(0, 4))
    const month =
      row.FREQ === 'A'
        ? 1
        : row.FREQ === 'M'
          ? Number(row.TIME_PERIOD.slice(-2))
          : 1 + (Number(row.TIME_PERIOD.slice(-1)) - 1) * 3
    const start = `${year}-${String(month).padStart(2, '0')}-01`
    const end = new Date(
      Date.UTC(year, month - 1 + ({ annual: 12, monthly: 1, quarterly: 3 }[gran] ?? 0), 0),
    )
      .toISOString()
      .slice(0, 10)
    const flag = row.OBS_FLAG
    const status =
      flag === 'c'
        ? 'SUPPRESSED'
        : flag === 'n' || flag === '_N' || (row.OBS_VALUE === '' && flag !== '0')
          ? 'MISSING'
          : 'OBSERVED'
    if (!['', 'c', '0', 'n', '_N'].includes(flag)) throw new Error('Unknown raw observation flag')
    const value =
      status === 'OBSERVED'
        ? flag === '0'
          ? 0
          : Number(row.OBS_VALUE) * 10 ** Number(row.SCALE)
        : null
    if (
      o.granularity !== gran ||
      o.periodStart !== start ||
      o.periodEnd !== end ||
      o.value !== value ||
      o.status !== status
    )
      throw new Error('Observation differs from raw source value/status/period')
    const [day, mon, y] = row.UPDATED.split('.')
    const publicationDate = row.UPDATED ? `${y}-${mon}-${day}` : null
    if (o.publicationDate !== publicationDate)
      throw new Error('Publication date differs from raw source')
  }
  return bundle
}
export function activityIndex(
  observations: Observation[],
  baseline = '2019',
): {
  baseline: string
  points: Array<{ periodStart: string; value: number | null; reason: string | null }>
  limitation: string | null
} {
  const base = observations.find(
    (o) =>
      o.periodStart === `${baseline}-01-01` &&
      o.granularity === 'annual' &&
      o.status === 'OBSERVED',
  )
  const limitation = !base || !base.value ? 'Comparable nonzero annual baseline unavailable.' : null
  return {
    baseline,
    limitation,
    points: observations.map((o) => {
      const reason =
        limitation ??
        (o.status !== 'OBSERVED'
          ? 'Observation unavailable.'
          : o.coverage !== base?.coverage || o.methodologicalVersion !== base?.methodologicalVersion
            ? 'Coverage or methodology differs from baseline.'
            : null)
      return {
        periodStart: o.periodStart,
        value:
          reason === null && base?.value && o.value !== null ? (o.value / base.value) * 100 : null,
        reason,
      }
    }),
  }
}
