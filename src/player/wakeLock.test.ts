import { afterEach, describe, expect, it, vi } from 'vitest'
import { holdWakeLock } from './wakeLock'

afterEach(() => vi.unstubAllGlobals())

type Lock = { released: boolean; release: () => void }

/** Wake locks that are only granted when `grant` is called, and a page that can be hidden and shown. */
function setup() {
  const waiting: ((l: Lock) => void)[] = []
  const locks: Lock[] = []
  const listeners = new Set<() => void>()
  const request = vi.fn(() => new Promise<Lock>((done) => { waiting.push(done) }))
  const doc = {
    visibilityState: 'visible',
    addEventListener: (_: string, l: () => void) => listeners.add(l),
    removeEventListener: (_: string, l: () => void) => listeners.delete(l),
  }
  vi.stubGlobal('navigator', { wakeLock: { request } })
  vi.stubGlobal('document', doc)
  const flush = () => new Promise((done) => setTimeout(done))
  return {
    request, locks, listeners, flush,
    grant: async () => {
      for (const done of waiting.splice(0)) {
        const lock: Lock = { released: false, release: () => { lock.released = true } }
        locks.push(lock)
        done(lock)
      }
      await flush()
    },
    show: (state: 'visible' | 'hidden') => { doc.visibilityState = state; listeners.forEach((l) => l()) },
  }
}

describe('screen wake lock', () => {
  it('is held until released', async () => {
    const { grant, listeners, locks } = setup()
    const release = holdWakeLock()
    await grant()
    expect(locks.map((l) => l.released)).toEqual([false])
    release()
    expect(locks.map((l) => l.released)).toEqual([true])
    expect(listeners.size).toBe(0)
  })

  it('is requested again when the page returns, but only if the browser dropped it', async () => {
    const { grant, locks, request, show } = setup()
    holdWakeLock()
    await grant()
    show('visible')
    expect(request).toHaveBeenCalledTimes(1)
    locks[0].released = true // what the browser does when the page is hidden
    show('hidden')
    expect(request).toHaveBeenCalledTimes(1)
    show('visible')
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('leaves no lock behind when the page returns before the first request is answered', async () => {
    const { grant, locks, show } = setup()
    const release = holdWakeLock()
    show('hidden')
    show('visible')
    await grant()
    release()
    expect(locks.length).toBeGreaterThan(0)
    expect(locks.every((l) => l.released)).toBe(true)
  })

  it('is given back at once when granted after release', async () => {
    const { grant, locks } = setup()
    holdWakeLock()()
    await grant()
    expect(locks.map((l) => l.released)).toEqual([true])
  })

  it('tries again after a refusal, and does nothing without support', async () => {
    const { flush, request, show } = setup()
    request.mockImplementationOnce(() => Promise.reject(new Error('low battery')))
    holdWakeLock()
    await flush()
    show('visible')
    expect(request).toHaveBeenCalledTimes(2)
    vi.stubGlobal('navigator', {})
    expect(() => holdWakeLock()()).not.toThrow()
  })
})
