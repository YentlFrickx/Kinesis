import { afterEach, describe, expect, it, vi } from 'vitest'
import { installStorage } from '../store/testStorage'

afterEach(() => vi.unstubAllGlobals())

/** A stand-in for `window` that can deliver `storage` events like a browser does for changes made in other tabs. */
function fakeWindow() {
  const target = new EventTarget()
  vi.stubGlobal('window', target)
  return (key: string | null, storageArea: unknown = localStorage) =>
    target.dispatchEvent(Object.assign(new Event('storage'), { key, storageArea }))
}

describe('onStorageChange', () => {
  it('reloads on a change to its key or a clear, not for other keys or other storage areas', async () => {
    installStorage()
    const fire = fakeWindow()
    const { onStorageChange } = await import('./storageSync')
    const reload = vi.fn()
    onStorageChange('rw.a', reload)
    fire('rw.b')
    fire('rw.a', {}) // e.g. sessionStorage
    expect(reload).not.toHaveBeenCalled()
    fire('rw.a')
    fire(null)
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('does nothing without a window (unit tests, SSR)', async () => {
    const { onStorageChange } = await import('./storageSync')
    expect(() => onStorageChange('rw.a', () => {})).not.toThrow()
  })
})

describe('history across tabs', () => {
  it('picks up a workout recorded in another tab, so a later write here keeps it', async () => {
    const data = installStorage()
    const fire = fakeWindow()
    const h = await import('../store/history')
    // Another tab records a workout: it writes storage directly, and this tab gets a `storage` event.
    const other = { id: 'x', sessionId: 's', sessionName: 'Other tab', completedAt: 1, durationSec: 60 }
    data.set('rw.history.v1', JSON.stringify({ version: 1, entries: [other] }))
    fire('rw.history.v1')
    expect(h.getHistory().map((e) => e.sessionName)).toEqual(['Other tab'])
    h.recordCompletion('s', 'This tab', 30)
    expect(JSON.parse(data.get('rw.history.v1')!).entries.map((e: { sessionName: string }) => e.sessionName)).toEqual(['This tab', 'Other tab'])
  })
})
