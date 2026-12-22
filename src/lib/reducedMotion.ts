import { useSyncExternalStore } from 'react'

const QUERY = '(prefers-reduced-motion: reduce)'
const mq = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(QUERY) : null)

const prefersReducedMotion = () => mq()?.matches ?? false

// Module-level, so the subscription survives re-renders (the player renders ~10×/s).
const subscribe = (cb: () => void) => {
  const m = mq()
  m?.addEventListener('change', cb)
  return () => m?.removeEventListener('change', cb)
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, prefersReducedMotion, () => false)
}
