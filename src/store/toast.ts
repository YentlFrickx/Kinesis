import { useSyncExternalStore } from 'react'
import { createSignal } from '../lib/signal'

export interface Toast {
  id: number
  message: string
  undo?: () => void
}

const DURATION_MS = 6000

let current: Toast | null = null
let nextId = 1
let timer: ReturnType<typeof setTimeout> | undefined
const { subscribe, emit } = createSignal()

export function dismissToast() {
  clearTimeout(timer)
  current = null
  emit()
}

/** Shows a toast (replacing any current one); with `undo` it offers an Undo button for a few seconds. */
export function showToast(message: string, undo?: () => void) {
  clearTimeout(timer)
  current = { id: nextId++, message, undo }
  emit()
  timer = setTimeout(dismissToast, DURATION_MS)
}

export const useToast = () => useSyncExternalStore(subscribe, () => current)
