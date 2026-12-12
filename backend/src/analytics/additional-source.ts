import { readFileSync, existsSync } from 'fs'
import { resolve, relative } from 'path'
import { createHash } from 'crypto'
import type { DatasetBundle, Observation, DataSource } from '@flowtrip/shared'
export function mergeAdditional(root: string, base: DatasetBundle): DatasetBundle {
  const path = resolve(root, 'data/additional-observations.json')
  if (!existsSync(path)) return base
  const extra = JSON.parse(readFileSync(path, 'utf8')) as {
    version: string
    sources: DataSource[]
    observations: Observation[]
  }
  const raw = new Map<string, string>()
  for (const source of extra.sources) {
    if (source.id !== 'dart-tax-declarations') throw new Error('Unregistered additional source')
    for (const file of source.rawFiles) {
      const filename = resolve(root, file.path)
      if (relative(resolve(root, 'data/raw/v2'), filename).startsWith('..'))
        throw new Error('Unsafe publication path')
      const bytes = readFileSync(filename)
      if (createHash('sha256').update(bytes).digest('hex') !== file.sha256)
        throw new Error('Publication hash mismatch')
      raw.set(
        file.path,
        bytes
          .toString('utf8')
          .replace(/<[^>]+>/g, ' ')
          .replace(/&nbsp;|&#160;/g, ' ')
          .replace(/\s+/g, ' '),
      )
    }
  }
  const keys = new Set<string>()
  for (const o of extra.observations) {
    if (
      o.metric !== 'taxable_accommodation_nights' ||
      o.unit !== 'count' ||
      o.status !== 'OBSERVED' ||
      o.value === null ||
      !Number.isSafeInteger(o.value) ||
      o.value < 0 ||
      o.granularity !== 'quarterly' ||
      o.sourceId !== 'dart-tax-declarations'
    )
      throw new Error('Invalid taxable-night observation')
    const region = base.regions.find((r) => r.id === o.regionId)
    if (!region) throw new Error('Unknown publication region')
    const key = [o.regionId, o.periodStart, o.metric, o.coverage].join('|')
    if (keys.has(key)) throw new Error('Duplicate upstream publication')
    keys.add(key)
    const text = raw.get(o.rawFile)
    if (!text) throw new Error('Missing raw publication')
    const quarter = o.periodStart === '2026-01-01' ? 1 : o.periodStart === '2026-04-01' ? 2 : 0
    if (!quarter || o.periodEnd !== (quarter === 1 ? '2026-03-31' : '2026-06-30'))
      throw new Error('Invalid publication period')
    let section = text
    if (quarter === 1) {
      section = text.split('Перелік областей за кількістю ночівель')[1]?.split('Водночас')[0] ?? ''
    } else {
      const first = text.indexOf('Рейтинг областей')
      const second = text.indexOf('Рейтинг областей', first + 1)
      if (second < 0) throw new Error('Missing quarterly ranking')
      section = text.slice(second, text.indexOf('Абсолютним лідером', second))
    }
    const label = region.id === 'kyiv-city' ? 'м. Київ' : region.name.replace(/ область$/, '')
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const pattern =
      o.regionId === 'ukraine-total'
        ? /у І кварталі 2026 року ([\d ]+) туристичних ночівель/
        : new RegExp('(?:^|[^а-яА-ЯіІїЇєЄґҐ-])' + escaped + ':\\s*([\\d\\s]+)\\s+ноч', 'u')
    const matches = [
      ...(o.regionId === 'ukraine-total' ? text : section).matchAll(
        new RegExp(pattern.source, 'gu'),
      ),
    ]
    if (matches.length !== 1 || Number(matches[0][1].replace(/\s/g, '')) !== o.value)
      throw new Error('Published regional value mismatch')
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
