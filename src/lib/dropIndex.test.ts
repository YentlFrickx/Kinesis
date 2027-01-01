import { describe, expect, it } from 'vitest'
import { dropIndex } from './dropIndex'

/** Boxes of rows stacked from 0 with a 10 px gap. */
const stack = (heights: number[]) => {
  let y = 0
  return heights.map((h) => { const box = { top: y, bottom: y + h }; y += h + 10; return box })
}
const move = (list: number[], from: number, to: number) => { const out = [...list]; out.splice(to, 0, out.splice(from, 1)[0]); return out }

describe('dropIndex', () => {
  it('swaps rows of the same height as soon as the pointer reaches them', () => {
    const rows = stack([50, 50, 50])
    expect(dropIndex(rows, 0, 61)).toBe(1)
    expect(dropIndex(rows, 2, 109)).toBe(1)
    expect(dropIndex(rows, 0, 130)).toBe(2)
  })

  it('stays put over itself, in a gap and for a missing row', () => {
    const rows = stack([50, 50])
    for (const y of [20, 55]) expect(dropIndex(rows, 0, y)).toBe(0)
    for (const y of [-5, 20, 500]) expect(dropIndex(rows, 7, y)).toBe(7)
    expect(dropIndex([], 0, 20)).toBe(0)
  })

  it('goes to the first or last place when the pointer is past that end of the list', () => {
    const rows = stack([50, 200, 50])
    for (const from of [0, 1, 2]) {
      expect(dropIndex(rows, from, -5)).toBe(0)
      expect(dropIndex(rows, from, 500)).toBe(2)
    }
  })

  it('waits until the dragged row fits under the pointer in a taller one', () => {
    const rows = stack([50, 200, 50])
    expect(dropIndex(rows, 0, 70)).toBe(0)
    expect(dropIndex(rows, 0, 215)).toBe(1)
    expect(dropIndex(rows, 2, 200)).toBe(2)
    expect(dropIndex(rows, 2, 100)).toBe(1)
  })

  it('never swaps back while the pointer stays where it is', () => {
    const heights = [50, 200, 80, 120]
    const total = stack(heights).at(-1)!.bottom
    for (let from = 0; from < heights.length; from++) {
      for (let y = -5; y <= total + 5; y++) {
        const to = dropIndex(stack(heights), from, y)
        // Moving one short of the row under the pointer may continue on the next event, but only further the same way.
        const again = dropIndex(stack(move(heights, from, to)), to, y)
        expect(Math.sign(again - to) * Math.sign(to - from)).toBeGreaterThanOrEqual(0)
        if (to === from) expect(again).toBe(to)
      }
    }
  })
})
