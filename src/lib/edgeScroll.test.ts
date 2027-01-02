import { expect, it } from 'vitest'
import { edgeScroll } from './edgeScroll'

it('does not scroll away from the edges', () => {
  expect(edgeScroll(300, 0, 600)).toBe(0)
  expect(edgeScroll(70, 0, 600)).toBe(0)
  expect(edgeScroll(530, 0, 600)).toBe(0)
})

it('scrolls towards the edge the pointer is near, faster when closer', () => {
  expect(edgeScroll(60, 0, 600)).toBeLessThan(0)
  expect(edgeScroll(10, 0, 600)).toBeLessThan(edgeScroll(60, 0, 600))
  expect(edgeScroll(540, 0, 600)).toBeGreaterThan(0)
  expect(edgeScroll(590, 0, 600)).toBeGreaterThan(edgeScroll(540, 0, 600))
})

it('has a top speed, also outside the window', () => {
  expect(edgeScroll(-500, 0, 600)).toBe(edgeScroll(0, 0, 600))
  expect(edgeScroll(5000, 0, 600)).toBe(edgeScroll(600, 0, 600))
})
