import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installStorage } from './testStorage'

let handlers: ((e: { key: string | null }) => void)[]
let data: Map<string, string>

beforeEach(() => {
  handlers = []
  vi.stubGlobal('addEventListener', (type: string, h: (typeof handlers)[number]) => { if (type === 'storage') handlers.push(h) })
  data = installStorage({ 'rw.seeded.v1': '1' })
})
afterEach(() => vi.unstubAllGlobals())

/** What this tab sees when another one writes `value`. */
const otherTabWrites = (key: string, value: unknown) => {
  data.set(key, typeof value === 'string' ? value : JSON.stringify(value))
  handlers.forEach((h) => h({ key }))
}
const entry = (id: string) => ({ id, sessionId: 's', sessionName: 'S', completedAt: 1, durationSec: 60 })
const session = (id: string) => ({ id, name: id, items: [], defaultSetRestSec: 30, defaultTransitionSec: 10 })

describe('changes made in another tab', () => {
  it('are kept when this tab saves next, instead of being overwritten', async () => {
    const history = await import('./history')
    const sessions = await import('./sessions')
    otherTabWrites('rw.history.v1', { version: 1, entries: [entry('theirs')] })
    otherTabWrites('rw.sessions.v1', { version: 1, sessions: [session('theirs')] })
    history.recordCompletion('s', 'Mine', 30)
    sessions.createSession('Mine')
    expect(JSON.parse(data.get('rw.history.v1')!).entries.map((e: { sessionName: string }) => e.sessionName)).toEqual(['Mine', 'S'])
    expect(JSON.parse(data.get('rw.sessions.v1')!).sessions.map((s: { name: string }) => s.name)).toEqual(['theirs', 'Mine'])
  })

  it('reach the smaller stores too', async () => {
    const { getGoal } = await import('./goal')
    const { getFavorites } = await import('./favorites')
    const { getSavedRun } = await import('./run')
    const { getSpeechSettings } = await import('../player/speechSettings')
    const { getLocale } = await import('../i18n')
    const { toggleEquipment } = await import('./equipment')
    const { syncMilestones } = await import('./milestones')
    const history = await import('./history')

    otherTabWrites('rw.goal.v1', { weekly: 5 })
    otherTabWrites('rw.favorites.v1', { version: 1, ids: ['push-up'] })
    otherTabWrites('rw.run.v1', { version: 1, run: { sessionId: 'x' } })
    otherTabWrites('rw.speech.v1', { rate: 1.2 })
    otherTabWrites('rw.lang.v1', 'nl')
    otherTabWrites('rw.equipment.v1', ['band'])
    otherTabWrites('rw.milestones.v1', { 'first-session': 1 })
    expect(getGoal()).toBe(5)
    expect(getFavorites()).toEqual(['push-up'])
    expect(getSavedRun()).toEqual({ sessionId: 'x' })
    expect(getSpeechSettings().rate).toBe(1.2)
    expect(getLocale()).toBe('nl')
    toggleEquipment('dumbbell')
    expect(JSON.parse(data.get('rw.equipment.v1')!)).toEqual(['dumbbell', 'band'])
    history.recordCompletion('s', 'S', 60)
    expect(syncMilestones()).toEqual([]) // already unlocked over there
  })

  it('apply a new theme to the page', async () => {
    const root = { dataset: {} as Record<string, string>, removeAttribute: vi.fn() }
    vi.stubGlobal('document', { documentElement: root, querySelectorAll: () => [] })
    await import('./theme')
    otherTabWrites('rw.theme.v1', 'dark')
    expect(root.dataset.theme).toBe('dark')
  })

  it('are ignored for other keys, and cleared storage empties the store', async () => {
    const { getGoal, setGoal, DEFAULT_GOAL } = await import('./goal')
    setGoal(6)
    data.clear()
    handlers.forEach((h) => h({ key: 'something.else' }))
    expect(getGoal()).toBe(6)
    handlers.forEach((h) => h({ key: null }))
    expect(getGoal()).toBe(DEFAULT_GOAL)
  })
})
