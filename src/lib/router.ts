import { useEffect, useState } from 'react'

const current = () => location.hash.replace(/^#/, '') || '/'

export function useRoute(): string {
  const [route, setRoute] = useState(current)
  useEffect(() => {
    const on = () => setRoute(current())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}

/**
 * Opens `path` at the top. Hash routing keeps the scroll position, so a page used to open as far down as the previous
 * one was scrolled. (The browser's own Back/Forward does not come through here.)
 * With `replace` the current page is dropped from the browser history, so Back does not return to it.
 */
export const go = (path: string, { replace = false } = {}) => {
  if (replace) location.replace(`#${path}`)
  else location.hash = path
  window.scrollTo(0, 0)
}
