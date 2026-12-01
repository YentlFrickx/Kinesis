/**
 * Calls `reload` when another tab or window of the app changes `key` in localStorage (or clears it).
 *
 * The stores keep their state in memory and write the whole value back on every change. Without this, a second tab
 * (or an installed PWA next to a browser tab) works on a stale copy and its next write silently drops what the other
 * one saved, e.g. a workout recorded there. The `storage` event never fires in the tab that made the change.
 */
export function onStorageChange(key: string, reload: () => void) {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return
  window.addEventListener('storage', (e: StorageEvent) => {
    if (e.storageArea !== localStorage) return
    if (e.key === key || e.key === null) reload()
  })
}
