import { it, expect } from 'vitest'
import { resolveGranularity, clampHorizon } from './resolution'
it('preserves preference and chooses a deterministic fallback', () => {
  expect(resolveGranularity('annual', ['quarterly'])).toBe('quarterly')
  expect(resolveGranularity('annual', ['monthly', 'annual'])).toBe('annual')
  expect(resolveGranularity('monthly', ['quarterly', 'annual'])).toBe('annual')
  expect(resolveGranularity('annual', [])).toBeNull()
})
it('clamps horizons to supported values', () => {
  expect(clampHorizon(4, 'annual')).toBe(2)
  expect(clampHorizon(4, 'quarterly')).toBe(4)
  expect(clampHorizon(NaN, 'monthly')).toBe(1)
})
