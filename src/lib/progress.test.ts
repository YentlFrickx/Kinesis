import { describe, expect, it } from 'vitest'
import type { HistoryEntry } from '../store/history'
import { missingCategories, comebackDays, earnedMilestones, heatmap, sessionCategories, sessionsThisWeek, startOfWeek, weekDays, weeklyBalance } from './progress'

// Wed 2026-11-18 12:00 local
const NOW = new Date(2026, 10, 18, 12).getTime()
const at = (y: number, m: number, d: number, sessionId = 's'): HistoryEntry => ({
  id: `${y}-${m}-${d}-${Math.random()}`, sessionId, sessionName: sessionId,
  completedAt: new Date(y, m - 1, d, 9).getTime(), durationSec: 600,
})

describe('weeks', () => {
  it('starts on Monday', () => {
    expect(new Date(startOfWeek(NOW)).getDay()).toBe(1)
    expect(new Date(startOfWeek(new Date(2026, 10, 22, 23).getTime())).getDate()).toBe(16) // Sunday -> Mon 16
  })
  it('counts only the current week', () => {
    const e = [at(2026, 11, 16), at(2026, 11, 18), at(2026, 11, 15), at(2026, 11, 23)]
    expect(sessionsThisWeek(e, NOW)).toBe(2)
  })
})

describe('weekDays', () => {
  it('returns Monday-first days with per-day counts and marks today', () => {
    const days = weekDays([at(2026, 11, 16), at(2026, 11, 16), at(2026, 11, 18), at(2026, 11, 15)], NOW)
    expect(days.map((d) => d.count)).toEqual([2, 0, 1, 0, 0, 0, 0])
    expect(days.map((d) => d.today)).toEqual([false, false, true, false, false, false, false])
  })
})

describe('heatmap', () => {
  it('has requested weeks of 7 days, flags future days and counts', () => {
    const h = heatmap([at(2026, 11, 18), at(2026, 11, 18)], NOW, 4)
    expect(h).toHaveLength(4)
    expect(h.every((w) => w.length === 7)).toBe(true)
    const wed = h[3][2]
    expect(wed.count).toBe(2)
    expect(wed.future).toBe(false)
    expect(h[3][3].future).toBe(true)
    expect(h[0][0].future).toBe(false)
  })
})

describe('milestones', () => {
  it('awards count milestones', () => {
    expect(earnedMilestones([], 3)).toEqual([])
    expect(earnedMilestones([at(2026, 11, 1)], 3)).toEqual(['first-session'])
    const ten = Array.from({ length: 10 }, (_, i) => at(2026, 10, i + 1))
    expect(earnedMilestones(ten, 99)).toContain('sessions-10')
  })
  it('awards goal week on any week meeting the goal', () => {
    const e = [at(2026, 11, 2), at(2026, 11, 3), at(2026, 11, 4)]
    expect(earnedMilestones(e, 3)).toContain('goal-week')
    expect(earnedMilestones(e, 4)).not.toContain('goal-week')
  })
  it('awards all-starters', () => {
    const e = [at(2026, 11, 1, 'starter-runner-strength'), at(2026, 11, 2, 'starter-feet-calves-stretch')]
    expect(earnedMilestones(e, 9)).toContain('all-starters')
  })
})

describe('session count milestones', () => {
  it('unlock at 10 and 50', () => {
    const many = (n: number) => Array.from({ length: n }, () => at(2026, 11, 2))
    expect(earnedMilestones(many(9), 99)).toEqual(['first-session'])
    expect(earnedMilestones(many(10), 99)).toEqual(['first-session', 'sessions-10'])
    expect(earnedMilestones(many(50), 99)).toEqual(['first-session', 'sessions-10', 'sessions-50'])
  })
})

describe('comebackDays', () => {
  it('only triggers after a week or more', () => {
    expect(comebackDays(undefined, NOW)).toBe(0)
    expect(comebackDays(at(2026, 11, 12).completedAt, NOW)).toBe(0) // 6 days
    expect(comebackDays(at(2026, 11, 11).completedAt, NOW)).toBe(7)
  })

  it('counts calendar days across clock changes (tests run in Europe/Brussels, see vite.config.ts)', () => {
    // Summer time starts Sun 29 Mar 2026 (that week is an hour short) and ends Sun 25 Oct 2026.
    expect(new Date(2026, 2, 30).getTimezoneOffset()).not.toBe(new Date(2026, 2, 23).getTimezoneOffset())
    expect(comebackDays(at(2026, 3, 23).completedAt, new Date(2026, 2, 30, 9).getTime())).toBe(7)
    expect(comebackDays(at(2026, 3, 24).completedAt, new Date(2026, 2, 30, 9).getTime())).toBe(0)
    expect(comebackDays(at(2026, 10, 19).completedAt, new Date(2026, 9, 26, 9).getTime())).toBe(7)
    expect(comebackDays(at(2026, 10, 20).completedAt, new Date(2026, 9, 26, 9).getTime())).toBe(0)
  })
})

describe('sessionCategories', () => {
  it('counts exercises per category, ignoring unknown ones', () => {
    const items = ['a', 'b', 'c', 'gone'].map((exerciseId) => ({ exerciseId, value: 1, sets: 1 }))
    const session = { id: 's', name: 's', items, defaultSetRestSec: 0, defaultTransitionSec: 0 }
    const category = { a: 'strength', b: 'stretch', c: 'strength' } as const
    expect(sessionCategories(session, (id) => category[id as keyof typeof category])).toEqual({ strength: 2, stretch: 1 })
  })
})

describe('balance', () => {
  const withCats = (e: HistoryEntry, categories: HistoryEntry['categories']): HistoryEntry => ({ ...e, categories })
  it('sums categories for the current week, skipping old entries without data', () => {
    const e = [
      withCats(at(2026, 11, 16), { strength: 5, stretch: 1 }),
      withCats(at(2026, 11, 17), { strength: 2, mobility: 3 }),
      withCats(at(2026, 11, 9), { strength: 9 }), // last week
      at(2026, 11, 18), // no category data
    ]
    expect(weeklyBalance(e, NOW)).toEqual({ strength: 7, stretch: 1, mobility: 3 })
  })
  it('reports only missing categories, and none on an empty week', () => {
    expect(missingCategories({ strength: 0, stretch: 0, mobility: 0 })).toEqual([])
    expect(missingCategories({ strength: 3, stretch: 1, mobility: 1 })).toEqual([])
    expect(missingCategories({ strength: 3, stretch: 0, mobility: 0 })).toEqual(['stretch', 'mobility'])
    expect(missingCategories({ strength: 3, stretch: 2, mobility: 0 })).toEqual(['mobility'])
  })
})
