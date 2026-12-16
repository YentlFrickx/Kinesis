/**
 * The next stepper value in direction `dir`, snapped to multiples of `step` and clamped to [min, max].
 * Plain `value ± step` drifts off the grid once a clamp kicks in: with min 1 and step 5, 5 → 1 → 6 → 11…
 * Snapping gives 5 → 1 → 5 → 10, and an imported 32 steps to 35 / 30 rather than 37 / 27.
 */
export function stepValue(value: number, dir: 1 | -1, step: number, min: number, max: number): number {
  const next = dir > 0 ? Math.floor(value / step) * step + step : Math.ceil(value / step) * step - step
  return Math.min(max, Math.max(min, next))
}
