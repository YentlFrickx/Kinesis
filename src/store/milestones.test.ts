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

  it('keeps only known milestone ids with a numeric unlock time', async () => {
    installStorage({ 'rw.milestones.v1': JSON.stringify({ 'first-session': 5, 'sessions-10': 'yes', bogus: 1, toString: 2 }) })
    const m = await import('./milestones')
    expect(m.parseUnlocked(JSON.parse(localStorage.getItem('rw.milestones.v1')!))).toEqual({ 'first-session': 5 })
    expect(m.parseUnlocked(null)).toEqual({})
    expect(m.parseUnlocked([1])).toEqual({})
  })

  it('tolerates corrupt storage', async () => {
    installStorage({ 'rw.milestones.v1': '[1]' })
    const m = await import('./milestones')
    expect(m.syncMilestones()).toEqual([])
  })
})
