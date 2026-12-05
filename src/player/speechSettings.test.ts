import { afterEach, describe, expect, it, vi } from 'vitest'
import { installStorage } from '../store/testStorage'

afterEach(() => vi.unstubAllGlobals())

describe('speech settings store', () => {
  it('migrates the pre-i18n voice key once and removes it', async () => {
    const data = installStorage({ 'rw.voice': 'uri-1' })
    const { getSpeechSettings } = await import('./speechSettings')
    expect(getSpeechSettings().voices).toEqual({ en: 'uri-1' })
    expect(data.has('rw.voice')).toBe(false)
    expect(JSON.parse(data.get('rw.speech.v1')!).voices).toEqual({ en: 'uri-1' })
  })

  it('prefers saved settings and falls back to defaults on corrupt storage', async () => {
    installStorage({ 'rw.speech.v1': JSON.stringify({ rate: 1.2, verbosity: 'names' }), 'rw.voice': 'old' })
    expect((await import('./speechSettings')).getSpeechSettings()).toMatchObject({ rate: 1.2, verbosity: 'names', voices: {} })
    installStorage({ 'rw.speech.v1': '{bad' })
    expect((await import('./speechSettings')).getSpeechSettings()).toMatchObject({ rate: 1, verbosity: 'reps' })
  })
})
