import { afterEach, expect, it, vi } from 'vitest'

vi.mock('react', () => ({ useSyncExternalStore: (subscribe: unknown, get: unknown) => ({ subscribe, get }) }))
type Store = { subscribe: (cb: () => void) => () => void; get: () => boolean }
const load = async () => {
  vi.resetModules()
  return (await import('./reducedMotion')).usePrefersReducedMotion() as unknown as Store
}
afterEach(() => vi.unstubAllGlobals())

it('follows the system setting until unsubscribed', async () => {
  const media = Object.assign(new EventTarget(), { matches: true })
  vi.stubGlobal('window', { matchMedia: () => media })
  const { subscribe, get } = await load()
  expect(get()).toBe(true)
  const cb = vi.fn()
  const off = subscribe(cb)
  media.matches = false
  media.dispatchEvent(new Event('change'))
  expect(cb).toHaveBeenCalledTimes(1)
  expect(get()).toBe(false)
  off()
  media.dispatchEvent(new Event('change'))
  expect(cb).toHaveBeenCalledTimes(1)
})

it('animates where the setting cannot be read', async () => {
  const { subscribe, get } = await load()
  expect(get()).toBe(false)
  expect(() => subscribe(() => {})()).not.toThrow()
})
