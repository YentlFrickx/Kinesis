import { useSyncExternalStore } from 'react'

const QUERY = '(prefers-reduced-motion: reduce)'
// One MediaQueryList for the app. `subscribe` must be a stable function: useSyncExternalStore re-subscribes whenever
// it changes, and Figure (which calls this hook) re-renders ~30×/s while animating, which used to mean a fresh
// matchMedia() call plus a remove/add of the change listener for every figure on every frame.
const mql = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(QUERY) : null

const subscribe = (cb: () => void) => {
  mql?.addEventListener('change', cb)
  return () => mql?.removeEventListener('change', cb)
}
const prefersReducedMotion = () => mql?.matches ?? false

export const usePrefersReducedMotion = (): boolean => useSyncExternalStore(subscribe, prefersReducedMotion, () => false)
