import { afterEach, describe, expect, it, vi } from 'vitest'
import { STARTERS } from '../data/templates'
import { installStorage } from './testStorage'

afterEach(() => vi.unstubAllGlobals())
const load = async (initial?: Record<string, string>) => {
  const data = installStorage(initial)
  return { data, s: await import('./sessions') }
}
const ids = (s: { id: string }[]) => s.map((x) => x.id)

describe('sessions store', () => {
  it('seeds starters once on first launch', async () => {
    const { data, s } = await load()
    expect(JSON.parse(data.get('rw.sessions.v1')!).sessions).toHaveLength(STARTERS.length)
    expect(data.get('rw.seeded.v1')).toBe('1')
    expect(s.missingStarters()).toEqual([])
  })

  it('does not reseed after a starter was deleted, but can restore it', async () => {
    const { data, s } = await load()
    s.deleteSession(STARTERS[0].id)
    expect(s.missingStarters().map((x) => x.id)).toEqual([STARTERS[0].id])
    const again = await load(Object.fromEntries(data))
    expect(again.s.getSession(STARTERS[0].id)).toBeUndefined()
    expect(again.s.restoreStarters()).toBe(1)
    expect(again.s.restoreStarters()).toBe(0)
    expect(again.s.getSession(STARTERS[0].id)).toBeDefined()
  })

  it('creates, updates, duplicates and deletes', async () => {
    const { s } = await load({ 'rw.seeded.v1': '1' })
    const a = s.createSession('A')
    expect(s.getSession(a.id)).toMatchObject({ name: 'A', items: [] })
    s.updateSession(a.id, (x) => ({ ...x, items: [{ exerciseId: 'push-up', value: 5, sets: 2 }] }))
    const copy = s.duplicateSession(a.id)!
    expect(copy.name).toBe('A (copy)')
    expect(copy.id).not.toBe(a.id)
    s.updateSession(copy.id, (x) => ({ ...x, items: [] }))
    expect(s.getSession(a.id)!.items).toHaveLength(1) // copy does not share items
    s.deleteSession(a.id)
    expect(s.getSession(a.id)).toBeUndefined()
    expect(s.duplicateSession('missing')).toBeUndefined()
  })

  it('skips sessions that are already here unchanged and copies changed ones', async () => {
    const { s } = await load({ 'rw.seeded.v1': '1' })
    const a = s.createSession('Mine')
    s.updateSession(a.id, (x) => ({ ...x, items: [{ exerciseId: 'push-up', value: 5, sets: 2, note: 'slow' }] }))
    const backup = s.exportJson()
    expect(s.importJson(backup)).toEqual({ sessions: 0, history: 0 }) // the same backup twice adds nothing
    s.updateSession(a.id, (x) => ({ ...x, items: [{ ...x.items[0], note: 'fast' }] }))
    expect(s.importJson(backup)).toEqual({ sessions: 1, history: 0 }) // edited since: the backup's version comes in as a copy
    const all = JSON.parse(s.exportJson()).sessions
    expect(new Set(ids(all)).size).toBe(2)
    expect(all.map((x: { items: { note: string }[] }) => x.items[0].note)).toEqual(['fast', 'slow'])
    // Two different sessions with one id in a file: the second gets a new id.
    const twice = JSON.stringify({ sessions: [{ id: 'dup', name: 'A', items: [] }, { id: 'dup', name: 'B', items: [] }] })
    expect(s.importJson(twice).sessions).toBe(2)
    expect(s.getSession('dup')!.name).toBe('A')
  })

  it('keeps session ids on a new device, so imported history still points at its session', async () => {
    const { s } = await load({ 'rw.seeded.v1': '1' })
    const h = await import('./history')
    const a = s.createSession('Mine')
    h.recordCompletion(a.id, 'Mine', 60)
    const backup = s.exportJson()

    installStorage() // a fresh device: starters are seeded, so the backup's starters are already there
    const s2 = await import('./sessions')
    const h2 = await import('./history')
    expect(s2.importJson(backup)).toEqual({ sessions: 1, history: 1 })
    expect(s2.getSession(h2.getHistory()[0].sessionId)?.name).toBe('Mine')
    expect(ids(JSON.parse(s2.exportJson()).sessions)).toEqual([...STARTERS.map((x) => x.id), a.id])
  })

  it('keeps, trims and clamps item notes on import', async () => {
    const { s } = await load({ 'rw.seeded.v1': '1' })
    s.importJson(JSON.stringify({ sessions: [{ name: 'x', items: [
      { exerciseId: 'push-up', value: 5, sets: 1, note: '  use the 8 kg dumbbell  ' },
      { exerciseId: 'push-up', value: 5, sets: 1, note: 'n'.repeat(500) },
      { exerciseId: 'push-up', value: 5, sets: 1, note: 42 },
      { exerciseId: 'push-up', value: 5, sets: 1, note: '   ' },
    ] }] }))
    const items = JSON.parse(s.exportJson()).sessions[0].items
    expect(items[0].note).toBe('use the 8 kg dumbbell')
    expect(items[1].note).toHaveLength(200)
    expect('note' in items[2]).toBe(false)
    expect('note' in items[3]).toBe(false)
  })

  it('validates and clamps imports', async () => {
    const { s } = await load({ 'rw.seeded.v1': '1' })
    expect(() => s.importJson('nope')).toThrow()
    expect(() => s.importJson('{"sessions":1}')).toThrow('Not a workout export file')
    const n = s.importJson(JSON.stringify({ sessions: [
      null, { name: 5, items: [] }, { name: 'x', items: 'no' },
      {
        name: 'n'.repeat(200), defaultSetRestSec: 9999, defaultTransitionSec: 'x',
        items: [
          { exerciseId: 'push-up', value: 99999, sets: 0, restAfterSec: -4 },
          { exerciseId: 'does-not-exist', value: 5, sets: 1 },
          { exerciseId: 'forearm-plank', value: 'x', sets: 50, restAfterSec: null },
          { exerciseId: 'forearm-plank', value: 9999, sets: 2 },
        ],
      },
    ] }))
    expect(n.sessions).toBe(1)
    const imported = JSON.parse(s.exportJson()).sessions[0]
    expect(imported.name).toHaveLength(80)
    expect(imported.defaultSetRestSec).toBe(300)
    expect(imported.defaultTransitionSec).toBe(10)
    expect(imported.items.every((i: { id?: string }) => typeof i.id === 'string' && i.id)).toBe(true)
    expect(imported.items.map(({ id: _id, ...rest }: { id?: string }) => rest)).toEqual([
      // Clamped to the editor's ranges (reps max 100, time max 600, sets max 10); a missing value uses the exercise default.
      { exerciseId: 'push-up', value: 100, sets: 1, restAfterSec: 0 },
      { exerciseId: 'forearm-plank', value: 30, sets: 10 },
      { exerciseId: 'forearm-plank', value: 600, sets: 2 },
    ])
  })

  it('includes history in the backup and merges it on import without duplicates', async () => {
    const { s } = await load({ 'rw.seeded.v1': '1' })
    const h = await import('./history')
    h.recordCompletion('a', 'A', 60, { strength: 1 }, [{ exerciseId: 'push-up', value: 5, sets: 2 }])
    const backup = s.exportJson()
    expect(JSON.parse(backup).history).toHaveLength(1)
    expect(s.importJson(backup).history).toBe(0) // same entry id: not added twice

    // A fresh device: the entry comes back in date order with what is already there, and milestones follow.
    const data = installStorage({ 'rw.seeded.v1': '1' })
    const s2 = await import('./sessions')
    const h2 = await import('./history')
    expect(JSON.parse(data.get('rw.milestones.v1') ?? '{}')).toEqual({})
    expect(s2.importJson(backup)).toEqual({ sessions: 0, history: 1 })
    expect(JSON.parse(data.get('rw.milestones.v1')!)).toHaveProperty('first-session')
    h2.recordCompletion('b', 'B', 30)
    expect(h2.getHistory().map((e) => e.sessionName)).toEqual(['B', 'A'])
    expect(h2.getHistory()[1]).toMatchObject({ categories: { strength: 1 }, items: [{ exerciseId: 'push-up', value: 5, sets: 2 }] })
    expect(s2.importJson(JSON.stringify({ sessions: [], history: [null, { id: 'x' }, 'nope'] })).history).toBe(0)
    expect(s2.importJson(JSON.stringify({ sessions: [], history: 'nope' })).history).toBe(0)
  })

  it('survives corrupt or wrong-version storage', async () => {
    const { s } = await load({ 'rw.sessions.v1': '{bad', 'rw.seeded.v1': '1' })
    expect(s.exportJson()).toContain('"sessions": []')
    const v = await load({ 'rw.sessions.v1': JSON.stringify({ version: 99, sessions: [{}] }), 'rw.seeded.v1': '1' })
    expect(JSON.parse(v.s.exportJson()).sessions).toEqual([])
  })
})

describe('item ids', () => {
  it('are saved with the starters on first launch, so they survive a reload', async () => {
    const data = installStorage()
    await import('./sessions')
    const { sessions } = JSON.parse(data.get('rw.sessions.v1')!)
    expect(sessions.length).toBeGreaterThan(0)
    expect(sessions.every((s: { items: { id?: string }[] }) => s.items.every((i) => i.id))).toBe(true)
  })

  it('migrates stored sessions without ids, keeping data and existing ids', async () => {
    const stored = { version: 1, sessions: [{ id: 'x', name: 'X', defaultSetRestSec: 30, defaultTransitionSec: 10,
      items: [{ exerciseId: 'push-up', value: 5, sets: 2, note: 'hi' }, { id: 'keep', exerciseId: 'push-up', value: 6, sets: 1 }] }] }
    const { s } = await load({ 'rw.seeded.v1': '1', 'rw.sessions.v1': JSON.stringify(stored) })
    const items = s.getSession('x')!.items
    expect(items[0]).toMatchObject({ exerciseId: 'push-up', value: 5, sets: 2, note: 'hi' })
    expect(items[0].id).toBeTruthy()
    expect(items[1].id).toBe('keep')
  })

  it('restores a deleted session at its index', async () => {
    const { s } = await load({ 'rw.seeded.v1': '1' })
    const a = s.createSession('A'); s.createSession('B')
    const at = s.sessionIndex(a.id)
    s.deleteSession(a.id)
    s.restoreSession(a, at)
    expect(s.sessionIndex(a.id)).toBe(at)
  })

  it('drops gear that is not real equipment on import', async () => {
    const { s } = await load({ 'rw.seeded.v1': '1' })
    s.importJson(JSON.stringify({ sessions: [{ name: 'x', items: [
      { exerciseId: 'glute-bridge', value: 5, sets: 1, gear: 'toString' },
      { exerciseId: 'glute-bridge', value: 5, sets: 1, gear: 'band' },
    ] }] }))
    const items = JSON.parse(s.exportJson()).sessions[0].items
    expect('gear' in items[0]).toBe(false)
    expect(items[1].gear).toBe('band')
  })

  it('keeps valid stored sessions when one is malformed', async () => {
    const good = { id: 'g', name: 'G', defaultSetRestSec: 30, defaultTransitionSec: 10, items: [{ id: 'i', exerciseId: 'push-up', value: 5, sets: 1 }] }
    const stored = { version: 1, sessions: [good, null, { id: 'b', name: 'B' }, 'junk'] }
    const { s } = await load({ 'rw.seeded.v1': '1', 'rw.sessions.v1': JSON.stringify(stored) })
    expect(JSON.parse(s.exportJson()).sessions).toEqual([good])
  })

  it('drops a corrupt stored item without losing the rest of its session', async () => {
    const item = { id: 'i', exerciseId: 'push-up', value: 5, sets: 1 }
    const stored = { version: 1, sessions: [{ id: 'c', name: 'C', defaultSetRestSec: 30, defaultTransitionSec: 10, items: [null, 7, 'x', item] }] }
    const { s } = await load({ 'rw.seeded.v1': '1', 'rw.sessions.v1': JSON.stringify(stored) })
    expect(s.getSession('c')!.items).toEqual([item])
  })

  it('drops stored items whose exercise is gone and clamps corrupt values', async () => {
    const stored = { version: 1, sessions: [{ id: 's', name: 'S', defaultSetRestSec: 'x', defaultTransitionSec: 9999, items: [
      { id: 'a', exerciseId: 'removed-exercise', value: 5, sets: 1 },
      { id: 'b', exerciseId: 'push-up', value: 5, sets: 'x', gear: 'toString' },
      { exerciseId: 'push-up', value: -3, sets: 2, restAfterSec: 15, note: 'keep me' },
    ] }] }
    const { s } = await load({ 'rw.seeded.v1': '1', 'rw.sessions.v1': JSON.stringify(stored) })
    const session = s.getSession('s')!
    expect(session.defaultSetRestSec).toBe(30)
    expect(session.defaultTransitionSec).toBe(300)
    expect(session.items[0]).toEqual({ id: 'b', exerciseId: 'push-up', value: 5, sets: 1 })
    expect(session.items[1]).toMatchObject({ exerciseId: 'push-up', value: 1, sets: 2, restAfterSec: 15, note: 'keep me' })
    expect(session.items[1].id).toBeTruthy()
    expect(session.items).toHaveLength(2)
  })

  it('drops repeated stored ids and blank names, and keeps only known fields', async () => {
    const one = { id: 'x', name: '  X  ', defaultSetRestSec: 30, defaultTransitionSec: 10, items: [], extra: 'junk' }
    const stored = { version: 1, sessions: [one, { ...one, name: 'Second X' }, { ...one, id: '' }, { ...one, id: 'y', name: '  ' }] }
    const { s } = await load({ 'rw.seeded.v1': '1', 'rw.sessions.v1': JSON.stringify(stored) })
    expect(JSON.parse(s.exportJson()).sessions).toEqual([
      { id: 'x', name: 'X', defaultSetRestSec: 30, defaultTransitionSec: 10, items: [] },
      { id: 'y', name: 'New session', defaultSetRestSec: 30, defaultTransitionSec: 10, items: [] },
    ])
  })

  it('names an imported session with a blank name', async () => {
    const { s } = await load({ 'rw.seeded.v1': '1' })
    s.importJson(JSON.stringify({ sessions: [{ name: '   ', items: [] }] }))
    expect(JSON.parse(s.exportJson()).sessions[0].name).toBe('New session')
  })
})

describe('session names', () => {
  it('fills in a name that was cleared, and leaves others alone', async () => {
    const { s } = await load({ 'rw.seeded.v1': '1' })
    const [a, b] = [s.createSession('A'), s.createSession('B')]
    s.updateSession(a.id, (x) => ({ ...x, name: '  ' }))
    s.fillBlankName(a.id)
    s.fillBlankName(b.id)
    s.fillBlankName('deleted')
    expect(s.getSession(a.id)!.name).toBe('New session')
    expect(s.getSession(b.id)!.name).toBe('B')
  })
  it('keeps the name of a duplicate within the limit', async () => {
    const { s } = await load({ 'rw.seeded.v1': '1' })
    const a = s.createSession('x'.repeat(80))
    const { name } = s.duplicateSession(a.id)!
    expect(name).toHaveLength(80)
    expect(name.endsWith('x (copy)')).toBe(true) // still recognisable as the copy
    expect(s.duplicateSession(a.id, 'Shown name')!.name).toBe('Shown name (copy)')
  })
})

describe('importing the same backup again', () => {
  const names = (s: { exportJson: () => string }) => JSON.parse(s.exportJson()).sessions.map((x: { name: string }) => x.name)

  it('adds a session that was edited here as a copy only once', async () => {
    const { s } = await load({ 'rw.seeded.v1': '1' })
    const a = s.createSession('A')
    const backup = s.exportJson()
    s.updateSession(a.id, (x) => ({ ...x, name: 'A edited' }))
    expect(s.importJson(backup).sessions).toBe(1)
    expect(s.importJson(backup).sessions).toBe(0)
    expect(names(s)).toEqual(['A edited', 'A'])
  })

  it('recognises a session whose name was typed with a trailing space', async () => {
    const { s } = await load({ 'rw.seeded.v1': '1' })
    const a = s.createSession('A')
    s.updateSession(a.id, (x) => ({ ...x, name: 'A ' }))
    expect(s.importJson(s.exportJson()).sessions).toBe(0)
  })

  it('recognises sessions without a usable id by their content', async () => {
    const { s } = await load({ 'rw.seeded.v1': '1' })
    const file = JSON.stringify({ sessions: [{ name: 'No id', items: [] }, { id: 'a/b', name: 'Bad id', items: [] }] })
    expect(s.importJson(file).sessions).toBe(2)
    expect(s.importJson(file).sessions).toBe(0)
    expect(names(s)).toEqual(['No id', 'Bad id'])
  })

  it('replaces an id that cannot be used in a link', async () => {
    const { s } = await load({ 'rw.seeded.v1': '1' })
    s.importJson(JSON.stringify({ sessions: [{ id: 'a/b c', name: 'Odd', items: [] }, { id: 'fine-1', name: 'Fine', items: [] }] }))
    const ids = JSON.parse(s.exportJson()).sessions.map((x: { id: string }) => x.id)
    expect(ids[0]).toMatch(/^[\w-]+$/)
    expect(ids[1]).toBe('fine-1')
  })
})
