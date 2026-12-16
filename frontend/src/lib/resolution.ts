import type { Granularity } from '@flowtrip/shared'
export const HORIZONS: Record<Granularity, number[]> = {
  annual: [1, 2],
  quarterly: [1, 2, 4],
  monthly: [1, 3, 6, 12],
}
export function resolveGranularity(
  preferred: Granularity,
  supported: Granularity[],
): Granularity | null {
  return supported.includes(preferred)
    ? preferred
    : ((['annual', 'quarterly', 'monthly'] as const).find((g) => supported.includes(g)) ?? null)
}
export function clampHorizon(h: number, g: Granularity): number {
  return HORIZONS[g].filter((v) => v <= h).at(-1) ?? 1
}
export const resolutionNames = { annual: 'річні', quarterly: 'квартальні', monthly: 'місячні' }
