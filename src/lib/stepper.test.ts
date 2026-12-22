import { describe, expect, it } from 'vitest'
import { stepValue } from './stepper'

const seconds = (v: number, d: 1 | -1) => stepValue(v, d, 5, 1, 600)

describe('stepValue', () => {
  it('returns to the grid after hitting a minimum that is not a multiple of the step', () => {
    expect(seconds(5, -1)).toBe(1)
    expect(seconds(1, 1)).toBe(5)
    expect(seconds(5, 1)).toBe(10)
  })

  it('snaps an off-grid (imported) value to the neighbouring multiple', () => {
    expect(seconds(32, 1)).toBe(35)
    expect(seconds(32, -1)).toBe(30)
  })

  it('stays within the range', () => {
    expect(seconds(600, 1)).toBe(600)
    expect(seconds(1, -1)).toBe(1)
    expect(stepValue(0, -1, 5, 0, 300)).toBe(0)
  })

  it('steps by one for reps and sets', () => {
    expect(stepValue(8, 1, 1, 1, 100)).toBe(9)
    expect(stepValue(8, -1, 1, 1, 100)).toBe(7)
  })
})
