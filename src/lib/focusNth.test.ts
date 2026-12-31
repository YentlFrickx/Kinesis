import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { focusNth } from './focusNth'

beforeEach(() => vi.stubGlobal('requestAnimationFrame', (cb: () => void) => cb()))
afterEach(() => vi.unstubAllGlobals())

const element = () => ({ focus: vi.fn() }) as unknown as HTMLElement
const rootWith = (list: HTMLElement[]) => ({ querySelectorAll: () => list }) as unknown as ParentNode

it('focuses the row that took the place of the removed one', () => {
  const rows = [element(), element()]
  focusNth(rootWith(rows), 'button', 0)
  expect(rows[0].focus).toHaveBeenCalledOnce()
  expect(rows[1].focus).not.toHaveBeenCalled()
})

it('focuses the last row when the removed one was at the end', () => {
  const rows = [element(), element()]
  focusNth(rootWith(rows), 'button', 2)
  expect(rows[1].focus).toHaveBeenCalledOnce()
})

it('uses the fallback when nothing is left, or the list itself is gone', () => {
  const fallback = element()
  focusNth(rootWith([]), 'button', 0, fallback)
  focusNth(null, 'button', 0, fallback)
  expect(fallback.focus).toHaveBeenCalledTimes(2)
  expect(() => focusNth(null, 'button', 0)).not.toThrow()
})
