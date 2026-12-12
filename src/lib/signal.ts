/** Change notification for the module-level stores, in the shape `useSyncExternalStore` expects. */
export function createSignal() {
  const listeners = new Set<() => void>()
  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    emit: () => listeners.forEach((l) => l()),
  }
}
