import { useSyncExternalStore } from 'react'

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

/** Page background per colour scheme (`--bg` in App.css), used as the browser / status bar colour. */
const BAR_COLOR = { light: '#f7f4f2', dark: '#151210' } as const

/** The theme-color for the `<meta>` that index.html declares for `scheme`: a manual theme overrides the system scheme. */
export const themeColor = (t: Theme, scheme: 'light' | 'dark') => BAR_COLOR[t === 'system' ? scheme : t]

function apply() {
  if (theme === 'system') document.documentElement.removeAttribute('data-theme')
  else document.documentElement.dataset.theme = theme
  // Without this a manual Dark theme on a light system (or vice versa) kept the other scheme's bar colour.
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    m.content = themeColor(theme, m.media.includes('dark') ? 'dark' : 'light')
  })
}

/** Call once at startup so the saved choice is applied before first paint. */
export const initTheme = apply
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
