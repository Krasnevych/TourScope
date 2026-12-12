import { resolve } from 'path'
import { mergeHistorical } from './historical-source'
import { mergeCollectiveArchive } from './collective-archive'
import { loadVerifiedBundle } from './dataset'
describe('Verified collective accommodation archive', () => {
  const root = resolve(__dirname, '../../..')
  it('adds sixteen observed non-overlapping 2011–2014 values with explicit broader coverage', () => {
    const base = mergeHistorical(root, loadVerifiedBundle(root))
    const b = mergeCollectiveArchive(root, base)
    const rows = b.observations.filter((o) => o.sourceId === 'archive-lviv-collective-2011-2014')
    expect(rows).toHaveLength(16)
    expect(
      rows.find((o) => o.metric === 'overnight_stays' && o.periodStart === '2011-01-01')?.value,
    ).toBe(4246100)
    expect(
      rows.every(
        (o) =>
          o.coverage.includes('individual_entrepreneurs') &&
          o.status === 'OBSERVED' &&
          o.periodStart < '2015-01-01',
      ),
    ).toBe(true)
    expect(b.observations.filter((o) => o.periodStart >= '2015')).toEqual(
      base.observations.filter((o) => o.periodStart >= '2015'),
    )
    expect(() => mergeCollectiveArchive(root, b)).toThrow('Invalid archive')
  })
})
