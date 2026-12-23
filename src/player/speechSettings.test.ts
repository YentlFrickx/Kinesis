import { afterEach, describe, expect, it, vi } from 'vitest'
import { installStorage } from '../store/testStorage'

afterEach(() => vi.unstubAllGlobals())
const load = async (initial?: Record<string, string>) => {
  const data = installStorage(initial)
  return { data, s: await import('./speechSettings') }
}

describe('speech settings store', () => {
  it('takes over the voice saved before there were languages', async () => {
    const { data, s } = await load({ 'rw.voice': 'old-voice' })
    expect(s.getSpeechSettings().voices).toEqual({ en: 'old-voice' })
    s.updateSpeechSettings({ rate: 1.2 }) // the first save migrates it and removes the old key
    expect(JSON.parse(data.get('rw.speech.v1')!).voices).toEqual({ en: 'old-voice' })
    expect(data.has('rw.voice')).toBe(false)
  })

  it('falls back to defaults on corrupt storage', async () => {
    const { s } = await load({ 'rw.speech.v1': '{oops' })
    expect(s.getSpeechSettings()).toEqual({ rate: 1, volume: 1, verbosity: 'reps', voices: {} })
  })

  it('saves changes, clamped, and sets or clears a voice per language', async () => {
    const { data, s } = await load()
    s.updateSpeechSettings({ rate: 9 })
    s.setVoiceFor('nl', 'v1')
    expect(s.getSpeechSettings()).toMatchObject({ rate: 1.4, voices: { nl: 'v1' } })
    expect(JSON.parse(data.get('rw.speech.v1')!)).toEqual(s.getSpeechSettings())
    s.setVoiceFor('nl', null)
    expect(s.getSpeechSettings().voices).toEqual({})
  })
})
