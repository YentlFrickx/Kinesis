import { useSyncExternalStore } from 'react'

export interface Toast {
  id: number
  message: string
  undo?: () => void
}

const DURATION_MS = 6000
/** After a hold ends, the toast stays at least this long (time to reach Undo again). */
const AFTER_HOLD_MS = 2000

let current: Toast | null = null
let nextId = 1
let timer: ReturnType<typeof setTimeout> | undefined
/** When the current toast auto-dismisses; while held, the time it had left. */
let deadline = 0
let remaining = 0
let held = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

function schedule(ms: number) {
  clearTimeout(timer)
  deadline = Date.now() + ms
  timer = setTimeout(dismissToast, ms)
}

export function dismissToast() {
  clearTimeout(timer)
  timer = undefined
  held = false
  current = null
  emit()
}

/** Shows a toast (replacing any current one); with `undo` it offers an Undo button for a few seconds. */
export function showToast(message: string, undo?: () => void) {
  held = false
  current = { id: nextId++, message, undo }
  schedule(DURATION_MS)
  emit()
}

/**
 * Pauses auto-dismiss while the pointer is over the toast or its Undo button has focus, so it does not vanish
 * from under someone reaching for Undo (WCAG 2.2.1). `releaseToast` resumes it with the time it had left.
 */
export function holdToast() {
  if (!current || held) return
  held = true
  clearTimeout(timer)
  timer = undefined
  remaining = deadline - Date.now()
}

export function releaseToast() {
  if (!current || !held) return
  held = false
  schedule(Math.max(remaining, AFTER_HOLD_MS))
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
export const useToast = () => useSyncExternalStore(subscribe, () => current)
export const getToast = () => current
