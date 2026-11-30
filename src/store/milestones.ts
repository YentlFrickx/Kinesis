import { useSyncExternalStore } from 'react'
import { MILESTONES, earnedMilestones, type MilestoneId } from '../lib/progress'
import { getGoal } from './goal'
import { getHistory } from './history'

const KEY = 'rw.milestones.v1'

/**
 * Unlocked milestone id -> epoch ms. Stored so a milestone is never lost (e.g. when the goal changes or history is cleared).
 * Only known ids with a numeric time are kept: the History screen counts `id in unlocked`, so a stray key from
 * hand-edited storage could otherwise show a badge as earned.
 */
export function parseUnlocked(data: unknown): Partial<Record<MilestoneId, number>> {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {}
  const o = data as Record<string, unknown>
  return Object.fromEntries(MILESTONES.flatMap((id) => (Object.hasOwn(o, id) && Number.isFinite(o[id]) ? [[id, o[id] as number]] : [])))
}

function read(): Partial<Record<MilestoneId, number>> {
  try {
    return parseUnlocked(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return {}
  }
}

let unlocked = read()
const listeners = new Set<() => void>()
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const useUnlocked = () => useSyncExternalStore(subscribe, () => unlocked)

/** Unlocks any milestones the current history satisfies. Returns the ids that are newly unlocked. */
export function syncMilestones(): MilestoneId[] {
  const fresh = earnedMilestones(getHistory(), getGoal()).filter((id) => !(id in unlocked))
  if (fresh.length) {
    const now = Date.now()
    unlocked = { ...unlocked, ...Object.fromEntries(fresh.map((id) => [id, now])) }
    try {
      localStorage.setItem(KEY, JSON.stringify(unlocked))
    } catch {
      /* storage unavailable: keep in-memory state */
    }
    listeners.forEach((l) => l())
  }
  return fresh
}

// Backfill for people who already have history.
syncMilestones()
