import { useSyncExternalStore } from 'react'
import { MILESTONES, earnedMilestones, type MilestoneId } from '../lib/progress'
import { getGoal } from './goal'
import { getHistory } from './history'
import { onExternalChange } from './externalChange'

const KEY = 'rw.milestones.v1'

/**
 * Unlocked milestone id -> epoch ms. Stored so a milestone is never lost (e.g. when the goal changes or history is cleared).
 * Only known ids with a numeric timestamp are kept, like the other stores, so a corrupt or hand-edited value cannot
 * count towards "n of 5" on the History screen.
 */
function read(): Partial<Record<MilestoneId, number>> {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {}
    return Object.fromEntries(MILESTONES.flatMap((id) => (Number.isFinite(data[id]) ? [[id, data[id]]] : [])))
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

onExternalChange(KEY, () => { unlocked = read(); listeners.forEach((l) => l()) })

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
