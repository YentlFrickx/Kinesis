import { describe, expect, it } from 'vitest'
import { stepValue } from './stepper'

describe('stepValue', () => {
  it('steps by `step` on the grid', () => {
    expect(stepValue(30, 1, 5, 1, 600)).toBe(35)
    expect(stepValue(30, -1, 5, 1, 600)).toBe(25)
    expect(stepValue(7, 1, 1, 1, 100)).toBe(8)
  })

  it('returns to the grid after clamping at the minimum', () => {
    expect(stepValue(5, -1, 5, 1, 600)).toBe(1)
    expect(stepValue(1, 1, 5, 1, 600)).toBe(5)
    expect(stepValue(5, 1, 5, 1, 600)).toBe(10)
  })

  it('snaps off-grid values (e.g. from an import) to the nearest multiple in that direction', () => {
    expect(stepValue(32, 1, 5, 1, 600)).toBe(35)
    expect(stepValue(32, -1, 5, 1, 600)).toBe(30)
  })

  it('clamps to the range', () => {
    expect(stepValue(598, 1, 5, 1, 600)).toBe(600)
    expect(stepValue(0, -1, 5, 0, 300)).toBe(0)
    expect(stepValue(300, 1, 5, 0, 300)).toBe(300)
  })
})
