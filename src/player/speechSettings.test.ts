import { afterEach, describe, expect, it, vi } from 'vitest'
import { installStorage } from '../store/testStorage'

afterEach(() => vi.unstubAllGlobals())

describe('speech settings store', () => {
  it('migrates the pre-i18n voice key and drops it once the new settings are saved', async () => {
    const data = installStorage({ 'rw.voice': 'voice-a' })
    const s = await import('./speechSettings')
    expect(s.getSpeechSettings().voices).toEqual({ en: 'voice-a' })
    s.updateSpeechSettings({ rate: 1.2 })
    expect(data.has('rw.voice')).toBe(false)
    expect(JSON.parse(data.get('rw.speech.v1')!)).toMatchObject({ rate: 1.2, voices: { en: 'voice-a' } })
  })
})
