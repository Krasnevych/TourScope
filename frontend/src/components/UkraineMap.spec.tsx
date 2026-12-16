import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { UkraineMap, mapRegionIds, mapDisplayValue } from './UkraineMap'
import type { AnalyticsRegion } from '@flowtrip/shared'
afterEach(cleanup)
const regions: AnalyticsRegion[] = [
  { id: 'lviv', name: 'Львівська область', code: 'UA46' },
  { id: 'kyiv-city', name: 'м. Київ', code: 'UA80' },
  { id: 'kyiv-oblast', name: 'Київська область', code: 'UA32' },
]
describe('Ukraine administrative map', () => {
  it('contains exactly 27 distinct internationally recognized entities', () => {
    expect(mapRegionIds).toHaveLength(27)
    expect(new Set(mapRegionIds).size).toBe(27)
    for (const id of ['crimea', 'sevastopol', 'kyiv-city', 'kyiv-oblast'])
      expect(mapRegionIds).toContain(id)
  })
  it('keeps missing demand distinct from observed zero', () => {
    expect(mapDisplayValue(undefined, 'observed')).toBeNull()
    expect(mapDisplayValue({ regionId: 'lviv', value: 0 }, 'observed')).toBe(0)
  })
  it('draws the selected outline above every region', () => {
    const { container } = render(
      <UkraineMap
        regions={regions}
        values={[]}
        selected="rivne"
        onSelect={vi.fn()}
        mode="observed"
        metricLabel="Прибуття"
      />,
    )
    const paths = [...container.querySelectorAll('svg path')]
    const outline = screen.getByTestId('map-outline')
    expect(paths.at(-1)).toBe(outline)
    expect(outline).toHaveAttribute('fill', 'none')
    expect(outline).toHaveAttribute('aria-hidden', 'true')
  })
  it('preserves keyboard focus and draws both outlines without adding buttons', () => {
    const select = vi.fn()
    const props = {
      regions,
      values: [],
      onSelect: select,
      mode: 'observed' as const,
      metricLabel: 'Прибуття',
    }
    const { rerender } = render(<UkraineMap {...props} selected="rivne" />)
    const kyiv = screen.getByRole('button', { name: 'Київська область: немає даних' })
    kyiv.focus()
    fireEvent.focus(kyiv)
    expect(screen.getByTestId('map-focus-outline')).toHaveAttribute('pointer-events', 'none')
    fireEvent.keyDown(kyiv, { key: 'Enter' })
    rerender(<UkraineMap {...props} selected="kyiv-oblast" />)
    expect(document.activeElement).toBe(kyiv)
    expect(select).toHaveBeenCalledWith('kyiv-oblast')
    expect(screen.getByTestId('map-outline')).toHaveAttribute('d', kyiv.getAttribute('d'))
    expect(screen.getAllByRole('button')).toHaveLength(30)
  })
  it('supports click, keyboard and controlled selection with unavailable regions retained', () => {
    const select = vi.fn()
    const { rerender } = render(
      <UkraineMap
        regions={regions}
        values={[{ regionId: 'lviv', value: 100, status: 'OBSERVED' }]}
        selected="ukraine-total"
        onSelect={select}
        mode="observed"
        metricLabel="Прибуття"
      />,
    )
    const lviv = screen.getByRole('button', { name: 'Львівська область: 100' })
    fireEvent.click(lviv)
    expect(select).toHaveBeenLastCalledWith('lviv')
    fireEvent.keyDown(screen.getByRole('button', { name: 'Київська область: немає даних' }), {
      key: 'Enter',
    })
    expect(select).toHaveBeenLastCalledWith('kyiv-oblast')
    rerender(
      <UkraineMap
        regions={regions}
        values={[]}
        selected="lviv"
        onSelect={select}
        mode="observed"
        metricLabel="Прибуття"
      />,
    )
    expect(
      screen
        .getByRole('button', { name: 'Львівська область: немає даних' })
        .getAttribute('aria-pressed'),
    ).toBe('true')
  })
})
