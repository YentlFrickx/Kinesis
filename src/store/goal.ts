import { useSyncExternalStore } from 'react'
import { onExternalChange } from './externalChange'

const KEY = 'rw.goal.v1'
export const DEFAULT_GOAL = 3
export const MAX_GOAL = 7

/** A whole number of sessions in 1..MAX_GOAL; anything that is not a finite number falls back to the default. */
const clamp = (n: unknown) =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(MAX_GOAL, Math.max(1, Math.round(n))) : DEFAULT_GOAL

function read(): number {
  try {
    // Only a real number counts: `Number(null)` / `Number('')` used to turn a corrupt value into a goal of 1.
    return clamp(JSON.parse(localStorage.getItem(KEY) ?? 'null')?.weekly)
  } catch {
    return DEFAULT_GOAL
  }
}

let weekly = read()
const listeners = new Set<() => void>()
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

onExternalChange(KEY, () => { weekly = read(); listeners.forEach((l) => l()) })

export const getGoal = () => weekly
export const useGoal = () => useSyncExternalStore(subscribe, () => weekly)

export function setGoal(n: number) {
  weekly = clamp(n)
  try {
    localStorage.setItem(KEY, JSON.stringify({ weekly }))
  } catch {
    /* storage unavailable: keep in-memory state */
  }
  listeners.forEach((l) => l())
}
