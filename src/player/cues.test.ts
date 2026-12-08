import { afterEach, describe, expect, it, vi } from 'vitest'
import { installStorage } from '../store/testStorage'

interface FakeUtterance { text: string; onend?: () => void; onerror?: () => void }

/** A fake speech engine that records what is spoken; `end()` finishes the current utterance. */
function installSpeech() {
  const spoken: FakeUtterance[] = []
  vi.stubGlobal('SpeechSynthesisUtterance', class { text: string; constructor(text: string) { this.text = text } })
  vi.stubGlobal('speechSynthesis', {
    getVoices: () => [],
    speak: (u: FakeUtterance) => spoken.push(u),
    cancel: () => {},
    resume: () => {},
  })
  return { spoken, end: () => spoken[spoken.length - 1].onend?.() }
}

afterEach(() => vi.unstubAllGlobals())

describe('speak follow-up', () => {
  it('speaks the follow-up after the cue ends (a separate count cue would be dropped)', async () => {
    installStorage()
    const fake = installSpeech()
    const { speak } = await import('./cues')
    speak('Squat', { priority: 'step', followUp: 'Chest up.' })
    expect(speak('Chest up.', { priority: 'count' })).toBe(false) // the old way: dropped
    expect(fake.spoken.map((u) => u.text)).toEqual(['Squat'])
    fake.end()
    expect(fake.spoken.map((u) => u.text)).toEqual(['Squat', 'Chest up.'])
  })

  it('skips the follow-up when another step cue was queued meanwhile', async () => {
    installStorage()
    const fake = installSpeech()
    const { speak } = await import('./cues')
    speak('Squat', { priority: 'step', followUp: 'Chest up.' })
    speak('Rest', { priority: 'step' })
    fake.end()
    expect(fake.spoken.map((u) => u.text)).toEqual(['Squat', 'Rest'])
  })

  it('lets the next step announcement cut off a follow-up', async () => {
    installStorage()
    const fake = installSpeech()
    const { speak } = await import('./cues')
    speak('Squat', { priority: 'step', followUp: 'Chest up.' })
    fake.end()
    expect(speak('Rest', { priority: 'step' })).toBe(true)
    expect(fake.spoken.map((u) => u.text)).toEqual(['Squat', 'Chest up.', 'Rest'])
  })
})
