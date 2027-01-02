import { afterEach, describe, expect, it, vi } from 'vitest'
import { installStorage } from './testStorage'

afterEach(() => vi.unstubAllGlobals())
const load = async (initial?: Record<string, string>) => {
  const data = installStorage(initial)
  return { data, h: await import('./history') }
}

describe('history store', () => {
  it('records newest first and persists', async () => {
    const { data, h } = await load()
    h.recordCompletion('s1', 'One', 61.6, { strength: 2 })
    const e = h.recordCompletion('s2', 'Two', -5)
    expect(e.durationSec).toBe(0)
    expect(h.getHistory().map((x) => x.sessionName)).toEqual(['Two', 'One'])
    expect(h.getHistory()[1]).toMatchObject({ durationSec: 62, categories: { strength: 2 } })
    expect(h.getHistory()[0]).not.toHaveProperty('categories')
    expect(JSON.parse(data.get('rw.history.v1')!).entries).toHaveLength(2)
    expect((await load(Object.fromEntries(data))).h.getHistory()).toHaveLength(2)
  })

  it('files a session that ended earlier (app suspended) under the time it ended', async () => {
    const { h } = await load()
    const now = Date.now()
    h.recordCompletion('s', 'Noticed first', 60, undefined, undefined, now - 1000)
    h.recordCompletion('s', 'Ended before', 60, undefined, undefined, now - 5000)
    expect(h.getHistory().map((x) => [x.sessionName, x.completedAt])).toEqual([['Noticed first', now - 1000], ['Ended before', now - 5000]])
  })

  it('caps at 500 entries, dropping the oldest', async () => {
    const { h } = await load()
    for (let i = 0; i < 505; i++) h.recordCompletion('s', `n${i}`, 1)
    expect(h.getHistory()).toHaveLength(500)
    expect(h.getHistory()[0].sessionName).toBe('n504')
    expect(h.getHistory().at(-1)!.sessionName).toBe('n5')
  })

  it('deletes one entry and clears all', async () => {
    const { h } = await load()
    const a = h.recordCompletion('s', 'a', 1)
    h.recordCompletion('s', 'b', 1)
    h.deleteEntry(a.id)
    expect(h.getHistory().map((x) => x.sessionName)).toEqual(['b'])
    h.clearHistory()
    expect(h.getHistory()).toEqual([])
  })

  it('drops malformed entries and sanitises optional fields', async () => {
    const ok = { id: 'a', sessionId: 's', sessionName: 'A', completedAt: 1, durationSec: 60 }
    const stored = {
      version: 1,
      entries: [
        ok,
        { ...ok, id: 'b', sessionName: 42 },
        { ...ok, id: 'e', completedAt: 1e20 }, // a finite number, but not a date
        { ...ok, id: 'c', items: 'oops', categories: { strength: '3', stretch: 2, bogus: 1 } },
        { ...ok, id: 'd', items: [{ exerciseId: 'plank', value: 30, sets: 2 }, null, { exerciseId: 'plank' }, { exerciseId: 'plank', value: 5, sets: 1, note: { x: 1 }, gear: 'toString' }, { exerciseId: 'plank', value: 5, sets: 1, note: ' 8 kg ', gear: 'band' }] },
        null,
      ],
    }
    const list = (await load({ 'rw.history.v1': JSON.stringify(stored) })).h.getHistory()
    expect(list.map((e) => e.id)).toEqual(['a', 'c', 'd'])
    expect(list[0]).toEqual(ok)
    expect(list[1]).not.toHaveProperty('items')
    expect(list[1].categories).toEqual({ stretch: 2 })
    // A non-string note or unknown gear is dropped rather than shown as "[object Object]".
    expect(list[2].items).toEqual([
      { exerciseId: 'plank', value: 30, sets: 2 },
      { exerciseId: 'plank', value: 5, sets: 1 },
      { exerciseId: 'plank', value: 5, sets: 1, note: '8 kg', gear: 'band' },
    ])
  })

  it('clamps out-of-range numbers', async () => {
    const entry = {
      id: 'a', sessionId: 's', sessionName: 'A', completedAt: 1, durationSec: -60,
      categories: { strength: -2, stretch: 1.4 },
      items: [{ exerciseId: 'plank', value: 1e6, sets: -3 }, { exerciseId: 'plank', value: 0, sets: 99 }],
    }
    const [e] = (await load({ 'rw.history.v1': JSON.stringify({ version: 1, entries: [entry] }) })).h.getHistory()
    expect(e.durationSec).toBe(0)
    expect(e.categories).toEqual({ strength: 0, stretch: 1 })
    expect(e.items).toEqual([{ exerciseId: 'plank', value: 600, sets: 1 }, { exerciseId: 'plank', value: 1, sets: 10 }])
  })

  it('keeps one entry per id, on load and on import', async () => {
    const entry = (id: string, sessionName: string, completedAt: number) => ({ id, sessionId: 's', sessionName, completedAt, durationSec: 1 })
    const { h } = await load({ 'rw.history.v1': JSON.stringify({ version: 1, entries: [entry('a', 'A', 5), entry('a', 'twin', 4)] }) })
    expect(h.getHistory().map((e) => e.sessionName)).toEqual(['A'])
    expect(h.importHistory([entry('a', 'again', 9), entry('b', 'B', 7), entry('b', 'twin', 6), null])).toBe(1)
    expect(h.getHistory().map((e) => e.sessionName)).toEqual(['B', 'A'])
    expect(h.importHistory('nope')).toBe(0)
  })

  it('does not count imported entries that are too old to fit under the cap', async () => {
    const entry = (id: string, completedAt: number) => ({ id, sessionId: 's', sessionName: id, completedAt, durationSec: 1 })
    const full = Array.from({ length: 499 }, (_, i) => entry(`n${i}`, 10_000 - i))
    const { h } = await load({ 'rw.history.v1': JSON.stringify({ version: 1, entries: full }) })
    expect(h.importHistory([entry('old', 2), entry('older', 1)])).toBe(1)
    expect(h.getHistory().at(-1)!.id).toBe('old')
    expect(h.importHistory([entry('older', 1)])).toBe(0)
    expect(h.getHistory()).toHaveLength(500)
  })

  it('undo puts entries back without losing ones added since', async () => {
    const { h } = await load()
    const entry = (id: string, completedAt: number) => ({ id, sessionId: 's', sessionName: id, completedAt, durationSec: 1 })
    h.importHistory([entry('a', 1), entry('b', 3)])
    const snapshot = h.getHistory()
    h.clearHistory()
    h.importHistory([entry('new', 2)])
    h.restoreHistory(snapshot)
    expect(h.getHistory().map((e) => e.id)).toEqual(['b', 'new', 'a'])
  })

  it('ignores corrupt storage', async () => {
    expect((await load({ 'rw.history.v1': 'zzz' })).h.getHistory()).toEqual([])
  })
})
