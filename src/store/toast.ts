import { useSyncExternalStore } from 'react'

interface Toast {
  id: number
  message: string
  undo?: () => void
}

const DURATION_MS = 6000

let current: Toast | null = null
let nextId = 1
let timer: ReturnType<typeof setTimeout> | undefined
let held = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function dismissToast() {
  clearTimeout(timer)
  held = false
  current = null
  emit()
}

/** Shows a toast (replacing any current one); with `undo` it offers an Undo button for a few seconds. */
export function showToast(message: string, undo?: () => void) {
  clearTimeout(timer)
  held = false
  current = { id: nextId++, message, undo }
  emit()
  timer = setTimeout(dismissToast, DURATION_MS)
}

/** Keeps the toast up while the user is on it (focus or mouse), so Undo does not vanish just before it is used. */
export function holdToast() {
  if (!current) return
  clearTimeout(timer)
  held = true
}

/** Gives a held toast its full time again. */
export function releaseToast() {
  if (!held) return
  held = false
  timer = setTimeout(dismissToast, DURATION_MS)
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
export const useToast = () => useSyncExternalStore(subscribe, () => current)
