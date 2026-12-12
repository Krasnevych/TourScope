import { readFileSync } from 'fs'
import { resolve, relative } from 'path'
import { createHash } from 'crypto'
import type { DatasetBundle, Observation, DataSource } from '@flowtrip/shared'
export function mergeHistorical(root: string, base: DatasetBundle): DatasetBundle {
  const extra = JSON.parse(readFileSync(resolve(root, 'data/historical-archive.json'), 'utf8')) as {
    version: string
    sources: DataSource[]
    observations: Observation[]
  }
  const raw = new Map<string, string>()
  for (const source of extra.sources)
    for (const f of source.rawFiles) {
      const path = resolve(root, f.path)
      if (relative(resolve(root, 'data/raw/history-expansion'), path).startsWith('..'))
        throw new Error('Unsafe archive path')
      const bytes = readFileSync(path)
      if (createHash('sha256').update(bytes).digest('hex') !== f.sha256)
        throw new Error('Archive checksum mismatch')
      raw.set(f.path, bytes.toString('utf8'))
    }
  const existing = new Set(
    base.observations.map((o) => [o.regionId, o.metric, o.granularity, o.periodStart].join('|')),
  )
  for (const o of extra.observations) {
    const key = [o.regionId, o.metric, o.granularity, o.periodStart].join('|')
    const year = Number(o.periodStart.slice(0, 4))
    if (
      existing.has(key) ||
      o.granularity !== 'annual' ||
      o.status !== 'OBSERVED' ||
      o.value === null ||
      !Number.isSafeInteger(o.value) ||
      o.value < 0 ||
      o.unit !== 'count' ||
      year < 2000 ||
      year > 2010 ||
      o.periodStart !== `${year}-01-01` ||
      o.periodEnd !== `${year}-12-31` ||
      !['arrivals', 'establishments', 'bed_places', 'rooms'].includes(o.metric) ||
      o.coverage !==
        'historical_hotels_and_other_temporary_accommodation;' +
          (o.regionId === 'lviv' ? 'legal_entities' : 'population_not_specified_in_table')
    )
      throw new Error('Invalid/overlapping historical observation')
    existing.add(key)
    if (
      !extra.sources.some((s) => s.id === o.sourceId && s.url === o.sourceUrl) ||
      !base.regions.some((r) => r.id === o.regionId)
    )
      throw new Error('Unknown archive provenance')
    let values: string[] = []
    let years: number[] = []
    let scale = 1
    if (o.regionId === 'dnipro' && o.sourceId === 'dnipro-hotels-2000-2010') {
      const doc = JSON.parse(raw.get(o.rawFile) ?? '{}') as { tables: string[][][] }
      const table = doc.tables.find(
        (t) =>
          t.length === 6 &&
          t[0].slice(1).join(',') ===
            Array.from({ length: 11 }, (_, i) => String(2000 + i)).join(','),
      )
      const index = { establishments: 1, rooms: 2, bed_places: 4, arrivals: 5 }[
        o.metric as 'establishments' | 'rooms' | 'bed_places' | 'arrivals'
      ]
      if (!table || o.rawRow !== index) throw new Error('Invalid archive row')
      values = table[index].slice(1)
      years = table[0].slice(1).map(Number)
      scale = o.metric === 'arrivals' ? 1000 : 1
    } else if (o.regionId === 'lviv' && o.sourceId === 'lviv-hotels-2000-2010') {
      const text = raw.get(o.rawFile) ?? ''
      years = [2000, 2005, 2007, 2008, 2009, 2010]
      let section = text.slice(text.indexOf('3.1. Основні показники готельних закладів'))
      section = section.split('У міських поселеннях')[0]
      const pattern = {
        establishments: /Кількість закладів, одиниць\s+([\d ]+)/,
        bed_places: /Одноразова місткість, місць\s+([\d ]+)/,
        rooms: /Кількість номерів на кінець року,\s*одиниць\s+([\d ]+)/,
        arrivals: /^Усього\s+([\d ]+)$/m,
      }[o.metric as 'establishments' | 'rooms' | 'bed_places' | 'arrivals']
      if (o.metric === 'arrivals')
        section = text
          .slice(text.indexOf('4.9. Обслуговано приїжджих у готельних закладах'))
          .split('4.10.')[0]
      const match = section.match(pattern)
      if (!match) throw new Error('Missing archive PDF row')
      values = match[1].trim().split(/\s+/)
    } else throw new Error('Unregistered archive source')
    if (
      values.length !== years.length ||
      Number(values[years.indexOf(year)]?.replace(',', '.')) * scale !== o.value
    )
      throw new Error('Archive value differs from published table')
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
