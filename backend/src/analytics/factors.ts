import { readFileSync } from 'fs'
import { resolve, relative } from 'path'
import { createHash } from 'crypto'
import type { FactorBundle, RegionalFactor } from '@flowtrip/shared'

const modelInputs = new Set([
  'usd_uah',
  'cpi_growth',
  'temperature_mean',
  'precipitation_sum',
  'reporting_tax_agents',
])
/** Context factors are only displayed; the models were evaluated on these inputs. */
export const isModelInput = (r: RegionalFactor): boolean => modelInputs.has(r.indicator)

export function loadFactors(root: string): FactorBundle {
  const file = readFileSync(resolve(root, 'data/factors-dataset.json'))
  const bundle = JSON.parse(file.toString()) as FactorBundle
  if (!/^[a-f0-9]{64}$/.test(bundle.version) || !bundle.records.length)
    throw new Error('Invalid factor bundle')
  if (!file.equals(readFileSync(resolve(root, `data/factors/${bundle.version}.json`))))
    throw new Error('Factor snapshot differs from immutable version')
  const hashes = new Map<string, string>()
  for (const source of bundle.sources)
    for (const raw of source.rawFiles) {
      const path = resolve(root, raw.path)
      if (relative(root, path).startsWith('..')) throw new Error('Invalid raw path')
      const hash = createHash('sha256').update(readFileSync(path)).digest('hex')
      if (hash !== raw.sha256) throw new Error(`Factor source checksum mismatch: ${raw.path}`)
      hashes.set(raw.path, hash)
    }
  const keys = new Set<string>()
  for (const r of bundle.records) {
    const definition = bundle.definitions[r.indicator]
    const key = [r.regionId, r.indicator, r.granularity, r.periodStart].join('|')
    const start = new Date(r.periodStart + 'T00:00:00Z')
    const span = { annual: 12, quarterly: 3, monthly: 1 }[r.granularity]
    const end =
      span && Number.isFinite(start.getTime())
        ? new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + span, 0))
            .toISOString()
            .slice(0, 10)
        : ''
    if (
      !definition ||
      !/^\d{4}-\d{2}-01$/.test(r.periodStart) ||
      !span ||
      start.getUTCMonth() % span !== 0 ||
      r.periodEnd !== end ||
      definition.unit !== r.unit ||
      keys.has(key) ||
      !hashes.has(r.rawFile) ||
      !bundle.sources.some((s) => s.id === r.sourceId) ||
      !['annual', 'quarterly', 'monthly'].includes(r.granularity) ||
      r.periodEnd < r.periodStart ||
      !Number.isFinite(Date.parse(r.availableAt)) ||
      (r.value !== null && !Number.isFinite(r.value)) ||
      (r.value !== null &&
        !['temperature_mean', 'cpi_growth'].includes(r.indicator) &&
        r.value < 0) ||
      (r.value === null
        ? !['MISSING', 'SUPPRESSED', 'NOT_APPLICABLE'].includes(r.status)
        : !['OBSERVED', 'ESTIMATED'].includes(r.status))
    )
      throw new Error(`Invalid or duplicate factor: ${key}`)
    keys.add(key)
  }
  return bundle
}
