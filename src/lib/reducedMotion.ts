import { useSyncExternalStore } from 'react'

const QUERY = '(prefers-reduced-motion: reduce)'
// One shared query: every animated figure reads it on each frame.
const media = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(QUERY) : null

const prefersReducedMotion = () => media?.matches ?? false

// Module-level, so the subscription survives re-renders (the player renders ~10×/s).
const subscribe = (cb: () => void) => {
  media?.addEventListener('change', cb)
  return () => media?.removeEventListener('change', cb)
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, prefersReducedMotion, () => false)
}
