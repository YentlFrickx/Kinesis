/**
 * Runs `reload` when another tab or window (e.g. the installed app next to a browser tab) changes `key`, so this one
 * does not keep a stale copy: its next write would silently overwrite what was saved there.
 * The browser never fires `storage` in the document that made the change.
 */
export function onExternalChange(key: string, reload: () => void) {
  if (typeof addEventListener !== 'function') return // unit tests run without a DOM
  addEventListener('storage', (e) => {
    if (e.key === key || e.key === null) reload() // null: storage was cleared
  })
}
