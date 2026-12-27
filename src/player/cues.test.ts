import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installStorage } from '../store/testStorage'

class FakeUtterance {
  text: string
  voice: unknown = null
  lang = ''
  rate = 1
  volume = 1
  onend: (() => void) | null = null
  onerror: (() => void) | null = null
  constructor(text: string) { this.text = text }
}

let spoken: FakeUtterance[]

beforeEach(() => {
  spoken = []
  vi.useFakeTimers()
  vi.setSystemTime(0)
  installStorage()
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance)
  vi.stubGlobal('speechSynthesis', {
    getVoices: () => [], // voices not reported yet: speak with the default voice
    speak: (u: FakeUtterance) => spoken.push(u),
    cancel: vi.fn(),
    resume: vi.fn(),
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const texts = () => spoken.map((u) => u.text)

describe('spoken cue queue', () => {
  it('plays a waiting step announcement when the current one ends', async () => {
    const { speak } = await import('./cues')
    expect(speak('Plank')).toBe(true)
    expect(speak('Rest')).toBe(true)
    expect(texts()).toEqual(['Plank'])
    spoken[0].onend!()
    expect(texts()).toEqual(['Plank', 'Rest'])
  })

  it('drops a count while something is playing', async () => {
    const { speak } = await import('./cues')
    speak('Plank')
    expect(speak('3', { priority: 'count' })).toBe(false)
    spoken[0].onend!()
    expect(texts()).toEqual(['Plank'])
  })

  it('drops a cue that waited behind one the engine never finished', async () => {
    const { speak } = await import('./cues')
    speak('Plank') // this engine never fires `end`
    speak('Rest') // waits behind it
    vi.setSystemTime(9000) // the first cue is considered stuck after a few seconds
    speak('Squat')
    expect(texts()).toEqual(['Plank', 'Squat'])
    spoken[1].onend!()
    // "Rest" is long out of date by now: it must not be spoken after the current exercise.
    expect(texts()).toEqual(['Plank', 'Squat'])
  })

  it('reports that nothing can be heard at volume 0, so the countdown beeps instead', async () => {
    const { canSpeak } = await import('./cues')
    const { updateSpeechSettings } = await import('./speechSettings')
    expect(canSpeak()).toBe(true)
    updateSpeechSettings({ volume: 0 })
    expect(canSpeak()).toBe(false)
  })

  it('gives voices a moment to load, then reports that a device without any cannot speak', async () => {
    const { VOICES_WAIT_MS, canSpeak } = await import('./cues')
    vi.setSystemTime(60_000) // the wait starts when voices are first asked for, not at launch
    expect(canSpeak()).toBe(true)
    vi.setSystemTime(60_000 + VOICES_WAIT_MS)
    expect(canSpeak()).toBe(false)
  })

  it('can speak only with a voice for the language', async () => {
    const { canSpeak } = await import('./cues')
    const voices = [{ name: 'Anna', lang: 'de-DE', voiceURI: 'anna', localService: true }]
    vi.stubGlobal('speechSynthesis', { ...speechSynthesis, getVoices: () => voices })
    expect(canSpeak()).toBe(false)
    voices.push({ name: 'Daniel', lang: 'en-GB', voiceURI: 'daniel', localService: true })
    expect(canSpeak()).toBe(true)
  })

  it('stays silent when muted unless forced', async () => {
    const { setMuted, speak } = await import('./cues')
    setMuted(true)
    expect(speak('Plank')).toBe(false)
    expect(speak('Test', { force: true })).toBe(true)
    expect(texts()).toEqual(['Test'])
  })
})

describe('sound preferences', () => {
  it('are stored, and muting cuts off speech and whatever was waiting', async () => {
    const { getAutoReps, isMuted, setAutoReps, setMuted, speak } = await import('./cues')
    expect([getAutoReps(), isMuted()]).toEqual([false, false])
    setAutoReps(true)
    speak('Plank')
    speak('Rest')
    setMuted(true)
    expect([getAutoReps(), isMuted()]).toEqual([true, true])
    expect(speechSynthesis.cancel).toHaveBeenCalled()
    spoken[0].onend!()
    expect(texts()).toEqual(['Plank'])
  })
})

describe('beeps', () => {
  const stubAudio = (state = 'suspended') => {
    const osc = { frequency: { value: 0 }, connect: (n: unknown) => n, start: vi.fn(), stop: vi.fn() }
    const gain = { gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn() }
    const resume = vi.fn(() => Promise.reject(new Error('needs a user gesture')))
    class FakeAudioContext {
      state = state
      currentTime = 1
      destination = {}
      resume = resume
      createOscillator = () => osc
      createGain = () => gain
    }
    vi.stubGlobal('window', { AudioContext: FakeAudioContext })
    return { osc, resume }
  }

  it('play a short tone, waking a suspended audio context, and are silent when muted', async () => {
    const { osc, resume } = stubAudio()
    const { beep, setMuted } = await import('./cues')
    beep(660, 200)
    expect(resume).toHaveBeenCalled()
    expect(osc.frequency.value).toBe(660)
    expect(osc.stop).toHaveBeenCalledWith(1.2)
    setMuted(true)
    beep()
    expect(osc.start).toHaveBeenCalledTimes(1)
  })

  it.each([['interrupted', 1], ['running', 0]])('resume an audio context that is %s: %i time(s)', async (state, times) => {
    const { resume } = stubAudio(state) // iOS: "interrupted" after a phone call or a locked screen
    const { beep } = await import('./cues')
    beep()
    expect(resume).toHaveBeenCalledTimes(times)
  })

  it('do nothing without audio support', async () => {
    vi.stubGlobal('window', {})
    const { beep } = await import('./cues')
    expect(() => beep()).not.toThrow()
  })
})

it('primes speech once, silently, on the first user gesture', async () => {
  const handlers = new Map<string, () => void>()
  vi.stubGlobal('window', {})
  vi.stubGlobal('document', {
    addEventListener: (e: string, h: () => void) => handlers.set(e, h),
    removeEventListener: (e: string) => handlers.delete(e),
  })
  const { installSpeechPrime } = await import('./cues')
  installSpeechPrime()
  const tap = handlers.get('pointerdown')!
  tap()
  tap()
  expect(spoken.map((u) => u.volume)).toEqual([0])
  expect(handlers.size).toBe(0)
})
