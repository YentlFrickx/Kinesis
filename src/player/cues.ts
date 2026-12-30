import { LOCALE_INFO } from '../i18n/core'
import { getLocale } from '../i18n'
import { getSpeechSettings } from './speechSettings'
import { pickVoice, scheduleCue, voicesFor, type CuePriority } from './voice'

const MUTE_KEY = 'rw.muted'
const AUTO_REPS_KEY = 'rw.autoReps'

/** An on/off preference. When it cannot be saved (storage blocked or full) it still holds until the app is closed. */
function storedFlag(key: string) {
  let unsaved: boolean | undefined
  return {
    get(): boolean {
      if (unsaved !== undefined) return unsaved
      try { return localStorage.getItem(key) === '1' } catch { return false }
    },
    set(on: boolean) {
      try {
        localStorage.setItem(key, on ? '1' : '0')
        unsaved = undefined
      } catch {
        unsaved = on
      }
    },
  }
}

const autoReps = storedFlag(AUTO_REPS_KEY)
/** Auto-advance rep steps at SECONDS_PER_REP (off by default: tap "Done" instead). */
export const getAutoReps = autoReps.get
export const setAutoReps = autoReps.set

const muted = storedFlag(MUTE_KEY)
export const isMuted = muted.get
export const setMuted = (m: boolean) => {
  muted.set(m)
  if (m) stopSpeaking()
}

let ctx: AudioContext | null = null
function audio(): AudioContext | null {
  try {
    return (ctx ??= new (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)())
  } catch {
    return null
  }
}

function tone(a: AudioContext, freq: number, ms: number) {
  const osc = a.createOscillator()
  const gain = a.createGain()
  osc.frequency.value = freq
  gain.gain.setValueAtTime(0.15, a.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + ms / 1000)
  osc.connect(gain).connect(a.destination)
  osc.start()
  osc.stop(a.currentTime + ms / 1000)
}

/** A beep that has to wait longer than this for the audio to wake up is dropped. */
export const LATE_BEEP_MS = 500

export function beep(freq = 880, ms = 120) {
  if (isMuted()) return
  const a = audio()
  if (!a) return
  // Not only 'suspended': iOS reports 'interrupted' after a call or a locked screen, and stayed silent from then on.
  if (a.state === 'running') return tone(a, freq, ms)
  // The clock of a context that is not running stands still: tones started on it all sounded together once it woke up.
  const asked = Date.now()
  a.resume().then(() => { if (!isMuted() && Date.now() - asked < LATE_BEEP_MS) tone(a, freq, ms) }).catch(() => {}) // refused without a user gesture
}

export const speechSupported = () => typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined'

/** Most browsers load voices asynchronously, and some never report any when none exist: an empty list means "none" after this long. */
export const VOICES_WAIT_MS = 2000
let voicesAskedAt: number | null = null

/** The voices on this device (empty while they are loading, or when speech is not supported). */
export function deviceVoices(): SpeechSynthesisVoice[] {
  if (!speechSupported()) return []
  voicesAskedAt ??= Date.now()
  return speechSynthesis.getVoices()
}

/**
 * True when a spoken cue could be heard: supported, not muted, volume above zero, and a voice exists for the language
 * (benefit of the doubt while voices are loading). Otherwise the countdown beeps instead of being silent.
 */
export function canSpeak(): boolean {
  if (isMuted() || !speechSupported() || getSpeechSettings().volume === 0) return false
  const voices = deviceVoices()
  if (voices.length === 0) return Date.now() - voicesAskedAt! < VOICES_WAIT_MS
  return voicesFor(voices, getLocale()).length > 0
}

// One cue plays at a time. Step announcements wait for the previous one instead of cutting it off;
// countdown/rep numbers are dropped when they would be late (see scheduleCue).
const STALE_MS = 8000 // some engines never fire `end`; do not stay "busy" forever
let current: { priority: CuePriority; startedAt: number } | null = null
let queued: { text: string; opts: SpeakOptions } | null = null

interface SpeakOptions {
  /** Ignore the mute toggle (used by "Test voice"). */
  force?: boolean
  priority?: CuePriority
  /** Cut off whatever is playing, e.g. because the user skipped a step. */
  interrupt?: boolean
}

function busy(): CuePriority | null {
  if (current && Date.now() - current.startedAt > STALE_MS) {
    // The engine never reported the end of that cue. Whatever was waiting behind it is late by now: without
    // clearing it, it would be spoken after the next cue (e.g. an old exercise name after the current one).
    current = null
    queued = null
  }
  return current?.priority ?? null
}

function play(text: string, opts: SpeakOptions): boolean {
  const language = getLocale()
  const settings = getSpeechSettings()
  const voices = deviceVoices()
  const voice = pickVoice(voices, language, settings.voices[language])
  if (voices.length > 0 && !voice) return false // no voice for this language: beeps only
  const u = new SpeechSynthesisUtterance(text)
  if (voice) u.voice = voice
  u.lang = voice?.lang ?? LOCALE_INFO[language].tag
  u.rate = settings.rate
  u.volume = settings.volume
  const mine = { priority: opts.priority ?? 'step', startedAt: Date.now() }
  current = mine
  const finished = () => {
    if (current !== mine) return
    current = null
    if (queued) {
      const next = queued
      queued = null
      try { play(next.text, next.opts) } catch { /* ignore */ }
    }
  }
  u.onend = finished
  u.onerror = finished
  speechSynthesis.resume() // some browsers leave the engine paused after a long idle
  speechSynthesis.speak(u)
  return true
}

/** Speaks `text` in the selected language. Returns false when nothing was (or will be) spoken. */
export function speak(text: string, opts: SpeakOptions = {}): boolean {
  if ((isMuted() && !opts.force) || !speechSupported()) return false
  try {
    const action = scheduleCue(busy(), { priority: opts.priority ?? 'step', interrupt: opts.interrupt })
    if (action === 'drop') return false
    if (action === 'queue') {
      queued = { text, opts }
      return true
    }
    if (action === 'interrupt') {
      queued = null
      current = null
      speechSynthesis.cancel()
    }
    return play(text, opts)
  } catch {
    return false
  }
}

export function stopSpeaking() {
  current = null
  queued = null
  try { speechSynthesis?.cancel() } catch { /* ignore */ }
}

let primed = false
/** iOS only allows speech after a user gesture: speak a silent utterance (and resume audio) on the first one. */
function primeSpeech() {
  if (primed) return
  primed = true
  void audio()?.resume().catch(() => {})
  if (!speechSupported()) return
  try {
    const u = new SpeechSynthesisUtterance(' ')
    u.volume = 0
    speechSynthesis.speak(u)
  } catch { /* ignore */ }
}

export function installSpeechPrime() {
  // Not `pointerdown`: for touch it is not a user gesture yet, so priming there was refused and never tried again.
  const events = ['touchend', 'keydown', 'click'] as const
  const handler = () => {
    // Neither is every one of these (Escape, the end of a scroll): wait for one that counts, where the browser can tell.
    if (navigator.userActivation?.isActive === false) return
    primeSpeech()
    events.forEach((e) => document.removeEventListener(e, handler, true))
  }
  events.forEach((e) => document.addEventListener(e, handler, true))
}

export const vibrate = (pattern: number | number[]) => {
  try { navigator.vibrate?.(pattern) } catch { /* ignore */ }
}
