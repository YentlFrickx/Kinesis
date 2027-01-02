import { afterEach, beforeEach, expect, it, vi } from 'vitest'

// The hook only hands these two to React: call them directly, as there is no DOM to render in.
vi.mock('react', () => ({ useSyncExternalStore: (subscribe: unknown, get: unknown) => ({ subscribe, get }) }))
const { useToday: todayStore } = await import('./today')
const store = todayStore() as unknown as { subscribe: (cb: () => void) => () => void; get: () => number }

const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' })
const win = new EventTarget()
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 0, 6, 23, 59, 30) })
  vi.stubGlobal('document', doc)
  vi.stubGlobal('window', win)
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

it('is local midnight, and the same number all day', () => {
  expect(store.get()).toBe(new Date(2026, 0, 6).getTime())
  vi.advanceTimersByTime(60_000)
  expect(store.get()).toBe(new Date(2026, 0, 7).getTime())
})

it('checks every minute and on returning to the app, until unsubscribed', () => {
  const cb = vi.fn()
  const off = store.subscribe(cb)
  vi.advanceTimersByTime(60_000)
  expect(cb).toHaveBeenCalledTimes(1)
  win.dispatchEvent(new Event('focus'))
  doc.dispatchEvent(new Event('visibilitychange'))
  expect(cb).toHaveBeenCalledTimes(3)
  doc.visibilityState = 'hidden'
  doc.dispatchEvent(new Event('visibilitychange')) // leaving is no reason to check
  expect(cb).toHaveBeenCalledTimes(3)
  off()
  doc.visibilityState = 'visible'
  win.dispatchEvent(new Event('focus'))
  doc.dispatchEvent(new Event('visibilitychange'))
  vi.advanceTimersByTime(120_000)
  expect(cb).toHaveBeenCalledTimes(3)
})
