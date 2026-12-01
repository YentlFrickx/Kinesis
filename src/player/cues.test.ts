import { afterEach, describe, expect, it, vi } from 'vitest'
import { installStorage } from '../store/testStorage'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

class Utterance {
  voice: unknown = null
  lang = ''
  rate = 1
  volume = 1
  onend: (() => void) | null = null
  onerror: (() => void) | null = null
  text: string
  constructor(text: string) { this.text = text }
}

async function setup() {
  installStorage()
  const spoken: Utterance[] = []
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance)
  vi.stubGlobal('speechSynthesis', { getVoices: () => [], speak: (u: Utterance) => spoken.push(u), cancel: () => {}, resume: () => {} })
  return { spoken, cues: await import('./cues') }
}

describe('speak', () => {
  it('queues a step announcement behind the current one', async () => {
    const { spoken, cues } = await setup()
    cues.speak('A')
    cues.speak('B')
    expect(spoken.map((u) => u.text)).toEqual(['A'])
    spoken[0].onend?.()
    expect(spoken.map((u) => u.text)).toEqual(['A', 'B'])
  })

  it('drops a cue left waiting behind an utterance that never ended', async () => {
    vi.useFakeTimers()
    const { spoken, cues } = await setup()
    cues.speak('A') // this engine never fires `end` for it
    cues.speak('B') // waits for A
    vi.advanceTimersByTime(9000) // A is considered stale
    cues.speak('C')
    spoken.at(-1)!.onend?.()
    expect(spoken.map((u) => u.text)).toEqual(['A', 'C']) // B is not spoken late, after C
  })
})
