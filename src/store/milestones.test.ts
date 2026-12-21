import { afterEach, describe, expect, it, vi } from 'vitest'
import { installStorage } from './testStorage'

afterEach(() => vi.unstubAllGlobals())

describe('milestones store', () => {
  it('unlocks once and never relocks after history is cleared', async () => {
    const data = installStorage()
    const h = await import('./history')
    const m = await import('./milestones')
    expect(m.syncMilestones()).toEqual([])
    h.recordCompletion('s', 'a', 60)
    const fresh = m.syncMilestones()
    expect(fresh.length).toBeGreaterThan(0)
    expect(m.syncMilestones()).toEqual([])
    const stored = JSON.parse(data.get('rw.milestones.v1')!)
    expect(Object.keys(stored).sort()).toEqual([...fresh].sort())
    h.clearHistory()
    expect(m.syncMilestones()).toEqual([])
    expect(JSON.parse(data.get('rw.milestones.v1')!)).toEqual(stored)
  })

  it('keeps only known milestones with a timestamp from storage', async () => {
    const data = installStorage({
      'rw.goal.v1': JSON.stringify({ weekly: 1 }),
      'rw.milestones.v1': JSON.stringify({ 'first-session': 1700000000000, 'sessions-10': 'yes', bogus: 1, toString: 2 }),
    })
    const h = await import('./history')
    const m = await import('./milestones')
    h.recordCompletion('s', 'a', 60)
    // "first-session" was already unlocked; a corrupt "sessions-10" never counted, and one session does not earn it.
    expect(m.syncMilestones()).toEqual(['goal-week'])
    const stored = JSON.parse(data.get('rw.milestones.v1')!)
    expect(Object.keys(stored).sort()).toEqual(['first-session', 'goal-week'])
    expect(stored['first-session']).toBe(1700000000000)
  })

  it('tolerates corrupt storage', async () => {
    installStorage({ 'rw.milestones.v1': '[1]' })
    const m = await import('./milestones')
    expect(m.syncMilestones()).toEqual([])
  })
})
