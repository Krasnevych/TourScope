import { readFileSync } from 'fs'
import { resolve, relative } from 'path'
import { createHash } from 'crypto'
import type { DatasetBundle, Observation, DataSource } from '@flowtrip/shared'
export function mergeCollectiveArchive(root: string, base: DatasetBundle): DatasetBundle {
  const extra = JSON.parse(readFileSync(resolve(root, 'data/collective-archive.json'), 'utf8')) as {
    version: string
    sources: DataSource[]
    observations: Observation[]
    extractionProofs: Array<{
      id: string
      table: string
      column: number
      sourceText: string
      scale: number
    }>
  }
  const raw = new Map<string, string>()
  for (const s of extra.sources)
    for (const f of s.rawFiles) {
      const path = resolve(root, f.path)
      if (relative(resolve(root, 'data/raw/history-expansion'), path).startsWith('..'))
        throw new Error('Unsafe archive path')
      const bytes = readFileSync(path)
      if (createHash('sha256').update(bytes).digest('hex') !== f.sha256)
        throw new Error('Archive checksum mismatch')
      raw.set(f.path, bytes.toString('utf8'))
    }
  const seen = new Set(
    base.observations.map((o) => [o.regionId, o.metric, o.granularity, o.periodStart].join('|')),
  )
  const tables: Record<string, string> = {
    establishments: '2.1',
    bed_places: '2.3',
    arrivals: '2.4',
    overnight_stays: '2.7',
  }
  for (const o of extra.observations) {
    const year = Number(o.periodStart.slice(0, 4))
    const key = [o.regionId, o.metric, o.granularity, o.periodStart].join('|')
    const p = extra.extractionProofs.find((p) => p.id === o.id)
    if (
      seen.has(key) ||
      o.regionId !== 'lviv' ||
      year < 2011 ||
      year > 2014 ||
      o.periodStart !== `${year}-01-01` ||
      o.periodEnd !== `${year}-12-31` ||
      o.granularity !== 'annual' ||
      o.status !== 'OBSERVED' ||
      o.unit !== 'count' ||
      o.sourceId !== 'archive-lviv-collective-2011-2014' ||
      o.coverage !==
        'collective_accommodation;legal_entities_and_individual_entrepreneurs;pre2018_archive' ||
      !p ||
      p.table !== tables[o.metric] ||
      p.column !== year - 2011 ||
      p.scale !== (o.metric === 'overnight_stays' ? 1000 : 1) ||
      !Number.isSafeInteger(o.value) ||
      o.value! < 0
    )
      throw new Error('Invalid archive record')
    const source = extra.sources.find((s) => s.id === o.sourceId)
    if (!source || source.url !== o.sourceUrl) throw new Error('Invalid archive source')
    const text = raw.get(o.rawFile) ?? ''
    const pattern = new RegExp('^' + p.table.replace('.', '\\.') + '\\.\\s+', 'm')
    const match = text.match(pattern)
    if (!match?.index) throw new Error('Missing archive table')
    const section = text.slice(match.index)
    const values = section
      .match(/^\s*Усього\s+([\d, ]+)/m)?.[1]
      .trim()
      .split(/\s+/)
    if (
      !values ||
      values.length !== 7 ||
      values[p.column] !== p.sourceText ||
      Number(p.sourceText.replace(',', '.')) * p.scale !== o.value
    )
      throw new Error('Archive value mismatch')
    seen.add(key)
  }
  return {
    ...base,
    version: createHash('sha256')
      .update(base.version + extra.version)
      .digest('hex'),
    sources: [...base.sources, ...extra.sources],
    observations: [...base.observations, ...extra.observations],
  }
}
