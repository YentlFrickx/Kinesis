import { describe, expect, it } from 'vitest'
import { themeColor } from './theme'

describe('themeColor', () => {
  it('follows the colour scheme of each meta tag for the system theme', () => {
    expect(themeColor('system', 'light')).toBe('#f7f4f2')
    expect(themeColor('system', 'dark')).toBe('#151210')
  })

  it('uses the chosen theme for every meta tag when set manually', () => {
    expect(themeColor('dark', 'light')).toBe('#151210')
    expect(themeColor('light', 'dark')).toBe('#f7f4f2')
  })
})
