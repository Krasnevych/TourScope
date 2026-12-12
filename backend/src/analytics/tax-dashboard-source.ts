import { existsSync, readFileSync } from 'fs'
import { resolve, relative } from 'path'
import { createHash } from 'crypto'
import type { DatasetBundle, DataSource, Observation } from '@flowtrip/shared'
/** Prefer current direct quarterly declarations over older republications from the same lineage. */
export function mergeTaxDashboard(root: string, base: DatasetBundle): DatasetBundle {
  const path = resolve(root, 'data/tax-dashboard-observations.json')
  if (!existsSync(path)) return base
  const extra = JSON.parse(readFileSync(path, 'utf8')) as {
    version: string
    sources: DataSource[]
    observations: Observation[]
  }
  if (extra.sources.length !== 1 || extra.sources[0].id !== 'dps-public-dashboard')
    throw new Error('Unknown tax dashboard source')
  const source = extra.sources[0]
  if (new URL(source.url).origin !== 'https://app.powerbi.com')
    throw new Error('Unsupported dashboard URL')
  const snapshots = new Map<
    string,
    {
      year: number
      quarter: number
      selectedLeafIds: string[]
      periodLabel: string
      rows: Record<string, Array<{ column: number; text: string }>>
    }
  >()
  for (const file of source.rawFiles) {
    const filename = resolve(root, file.path)
    if (relative(resolve(root, 'data/raw/v2/tax-public'), filename).startsWith('..'))
      throw new Error('Unsafe tax snapshot path')
    const raw = readFileSync(filename)
    if (createHash('sha256').update(raw).digest('hex') !== file.sha256 || file.url !== source.url)
      throw new Error('Tax snapshot hash or URL mismatch')
    const snapshot = JSON.parse(raw.toString('utf8'))
    const leaf = `0:${snapshot.year - 2023},1:${snapshot.quarter}`
    const roman = ['I', 'II', 'III', 'IV'][snapshot.quarter - 1]
    if (
      snapshot.selectedLeafIds.length !== 1 ||
      snapshot.selectedLeafIds[0] !== leaf ||
      !snapshot.periodLabel.includes(`Дані за ${roman} квартал ${snapshot.year} року`)
    )
      throw new Error('Tax quarter is not independently selected')
    snapshots.set(file.path, snapshot)
  }
  const keys = new Set<string>()
  const key = (o: Observation): string =>
    [o.regionId, o.metric, o.granularity, o.periodStart].join('|')
  for (const o of extra.observations) {
    const snapshot = snapshots.get(o.rawFile)
    const region = base.regions.find((r) => r.id === o.regionId)
    if (
      !snapshot ||
      !region ||
      o.regionId === 'ukraine-total' ||
      o.sourceId !== source.id ||
      o.sourceUrl !== source.url ||
      o.metric !== 'taxable_accommodation_nights' ||
      o.granularity !== 'quarterly' ||
      o.unit !== 'count' ||
      o.status !== 'OBSERVED' ||
      o.isCumulative ||
      o.value === null ||
      !Number.isSafeInteger(o.value) ||
      o.value < 0 ||
      o.upstreamLineage !== 'state-tax-service:tourism-tax-declarations'
    )
      throw new Error('Invalid direct tax observation')
    const label = o.regionId === 'kyiv-city' ? 'Київ' : region.name.replace(/ область$/, '')
    const row = snapshot.rows[label]
    if (!row) throw new Error('Missing exact regional tax row')
    const count = (column: number): number => {
      const text = row.find((c) => c.column === column)?.text.split('\n')[0] ?? ''
      if (!/^[\d\s]+$/u.test(text)) throw new Error('Tax count is missing or rounded')
      return Number(text.replace(/\s/g, ''))
    }
    const month = snapshot.quarter * 3
    const start = `${snapshot.year}-${String(month - 2).padStart(2, '0')}-01`
    const end = new Date(Date.UTC(snapshot.year, month, 0)).toISOString().slice(0, 10)
    if (o.periodStart !== start || o.periodEnd !== end || o.value !== count(3) + count(5))
      throw new Error('Tax quarter/value mismatch')
    if (keys.has(key(o))) throw new Error('Duplicate direct tax quarter')
    keys.add(key(o))
  }
  const retained = base.observations.filter(
    (o) => !(o.sourceId === 'dart-tax-declarations' && keys.has(key(o))),
  )
  return {
    ...base,
    version: createHash('sha256')
      .update(base.version + extra.version)
      .digest('hex'),
    sources: [...base.sources, source],
    observations: [...retained, ...extra.observations],
  }
}
