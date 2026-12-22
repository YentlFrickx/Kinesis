import { afterEach, describe, expect, it, vi } from 'vitest'
import { installStorage } from './testStorage'

afterEach(() => vi.unstubAllGlobals())

const load = async (initial?: Record<string, string>) => {
  const data = installStorage(initial)
  const root = { dataset: {} as Record<string, string>, removeAttribute: vi.fn(() => { delete root.dataset.theme }) }
  const tags = [{ media: '(prefers-color-scheme: light)', content: '' }, { media: '(prefers-color-scheme: dark)', content: '' }]
  vi.stubGlobal('document', { documentElement: root, querySelectorAll: () => tags })
  return { data, root, bar: () => tags.map((m) => m.content), theme: await import('./theme') }
}
const [LIGHT, DARK] = ['#f7f4f2', '#151210']

describe('theme', () => {
  it('follows the system by default', async () => {
    const { root, bar, theme } = await load({ 'rw.theme.v1': 'purple' }) // unknown value
    theme.initTheme()
    expect(root.dataset.theme).toBeUndefined()
    expect(bar()).toEqual([LIGHT, DARK])
  })

  it('applies the saved choice to the page and the browser bar', async () => {
    const { root, bar, theme } = await load({ 'rw.theme.v1': 'dark' })
    theme.initTheme()
    expect(root.dataset.theme).toBe('dark')
    expect(bar()).toEqual([DARK, DARK])
  })

  it('saves a change and can go back to the system theme', async () => {
    const { data, root, bar, theme } = await load()
    theme.setTheme('light')
    expect(data.get('rw.theme.v1')).toBe('light')
    expect(root.dataset.theme).toBe('light')
    expect(bar()).toEqual([LIGHT, LIGHT])
    theme.setTheme('system')
    expect(root.dataset.theme).toBeUndefined()
    expect(bar()).toEqual([LIGHT, DARK])
  })
})
