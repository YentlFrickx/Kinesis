/**
 * The next stepper value in `direction`: the nearest multiple of `step` on that side, clamped to the range.
 * Plain `value ± step` drifted off the grid for good once the clamp kicked in (5 → 1 → 6 → 11 with min 1, step 5).
 */
export function stepValue(value: number, direction: 1 | -1, step: number, min: number, max: number): number {
  const next = direction === 1 ? (Math.floor(value / step) + 1) * step : (Math.ceil(value / step) - 1) * step
  return Math.min(max, Math.max(min, next))
}
