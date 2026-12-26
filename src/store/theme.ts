import { useSyncExternalStore } from 'react'
import { onExternalChange } from './externalChange'

const KEY = 'rw.theme.v1'
export type Theme = 'system' | 'light' | 'dark'
const THEMES: Theme[] = ['system', 'light', 'dark']

function read(): Theme {
  try {
    const v = localStorage.getItem(KEY) as Theme | null
    return v && THEMES.includes(v) ? v : 'system'
  } catch {
    return 'system'
  }
}

let theme = read()
const listeners = new Set<() => void>()
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** Page background per scheme (`--bg` in App.css), used for the browser/status bar. */
const BAR_COLOR = { light: '#f7f4f2', dark: '#151210' } as const

/** Bar colour for a `theme-color` tag that applies to the `scheme` system setting: a manual theme wins over it. */
export const themeColor = (choice: Theme, scheme: 'light' | 'dark') => BAR_COLOR[choice === 'system' ? scheme : choice]

function apply() {
  if (theme === 'system') document.documentElement.removeAttribute('data-theme')
  else document.documentElement.dataset.theme = theme
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    m.content = themeColor(theme, m.media.includes('dark') ? 'dark' : 'light')
  })
}

/** Call once at startup so the saved choice is applied before first paint. */
export const initTheme = apply
onExternalChange(KEY, () => { theme = read(); apply(); listeners.forEach((l) => l()) })
export const useTheme = () => useSyncExternalStore(subscribe, () => theme)
export const THEME_OPTIONS = THEMES

export function setTheme(t: Theme) {
  theme = t
  try {
    localStorage.setItem(KEY, t)
  } catch { /* in-memory only */ }
  apply()
  listeners.forEach((l) => l())
}
