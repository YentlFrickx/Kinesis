import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Figure } from '../animation/Figure'
import { EXERCISE_MAP, withGear } from '../data/exercises'
import { formatClock } from '../lib/format'
import { go } from '../lib/router'
import { announce, announcesTimeLeft } from '../player/announce'
import { beep, canSpeak, getAutoReps, isMuted, setAutoReps, setMuted, speak, stopSpeaking, vibrate } from '../player/cues'
import { getSpeechSettings } from '../player/speechSettings'
import { useVoices } from '../player/useVoices'
import { speaksCountdownOn, speaksReps } from '../player/voice'
import { LOCALE_INFO, sessionLabel, useLocale, useLocalize, useT } from '../i18n'
import { activeTime, advance, buildSteps, goTo, initState, next, prev, resumeState, SECONDS_PER_REP, type RunState } from '../player/engine'
import { usePrefersReducedMotion } from '../lib/reducedMotion'
import { Icon } from '../components/Icon'
import { Tips } from '../components/Tips'
import { Sheet } from '../components/Sheet'
import { Toast } from '../components/Toast'
import { youllNeed } from '../store/equipment'
import { comebackDays, sessionCategories, type MilestoneId } from '../lib/progress'
import { getHistory, recordCompletion } from '../store/history'
import { syncMilestones } from '../store/milestones'
import { clearRun, getSavedRun, saveRun, sessionSignature, validateRun } from '../store/run'
import { getSession } from '../store/sessions'
import { showToast } from '../store/toast'
import { copyText } from '../lib/clipboard'
import { noteText, snapshotItems, workoutText } from '../lib/workoutText'

type T = ReturnType<typeof useT>

const sideLabel = (s: 'left' | 'right' | null, t: T) => (s ? t(`side.${s}`) : '')

function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let done = false
    // The browser drops the lock when the page is hidden, so it is re-requested on return. A request that
    // resolves after cleanup (session finished or player closed meanwhile) is released straight away.
    const acquire = () => {
      if (lock && !lock.released) return
      navigator.wakeLock.request('screen').then((l) => { if (done) void l.release(); else lock = l }).catch(() => {})
    }
    acquire()
    const onVis = () => { if (document.visibilityState === 'visible') acquire() }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      done = true
      document.removeEventListener('visibilitychange', onVis)
      void lock?.release()
    }
  }, [active])
}

/** Back to the sessions. The player leaves the browser history: Back would otherwise start the finished or ended session again. */
const leave = () => go('/', { replace: true })

const SAVE_EVERY_MS = 3000

export function Player({ id }: { id: string }) {
  const t = useT()
  const lx = useLocalize()
  const reducedMotion = usePrefersReducedMotion()
  const locale = useLocale()
  const { status: voiceStatus } = useVoices(locale)
  const interrupt = useRef(false) // set when the user navigates, so the new cue cuts off a stale one
  // Taken once: an edit in another tab must not change the steps (and what is recorded) under a run in progress.
  const [session] = useState(() => getSession(id))
  const steps = useMemo(() => (session ? buildSteps(session, (i) => EXERCISE_MAP.get(i)) : []), [session])
  const [autoReps, setAutoRepsState] = useState(getAutoReps)
  // First step index and step count per session item, for the progress segments (the render runs ~10×/s).
  const itemRanges = useMemo(() => {
    const ranges: ({ first: number; count: number } | undefined)[] = (session?.items ?? []).map(() => undefined)
    steps.forEach((s, n) => { const r = ranges[s.itemIndex]; if (r) r.count++; else ranges[s.itemIndex] = { first: n, count: 1 } })
    return ranges
  }, [session, steps])
  // A valid saved run for this session is restored once, on mount (reload, reopened tab or Resume); it
  // starts paused so the user can get back in position. Fresh starts clear the saved run first.
  const [restored] = useState(() => (session ? validateRun(getSavedRun(), session, steps.length) : undefined))
  const [state, setState] = useState<RunState>(() =>
    restored ? resumeState(steps, restored.index, restored.remainingMs, autoReps) : initState(steps, autoReps))
  const [paused, setPaused] = useState(!!restored)
  const [muted, setMutedState] = useState(isMuted)
  const [sheet, setSheet] = useState<'quit' | 'settings' | null>(null)
  const lastSec = useRef<number | null>(null)
  const activeMs = useRef(restored?.activeMs ?? 0)
  const recorded = useRef(false)
  const [reward, setReward] = useState<{ milestones: MilestoneId[]; comeback: number } | null>(null)
  // A manual rep step waits for Done and has no Pause/Resume button, so a pause (a restored run starts paused, or the user
  // skipped here while paused) does not hold it: the figure used to stand still and the time was not logged. The pause
  // itself is kept for the next timed step.
  const held = paused && Number.isFinite(state.remainingMs)
  const nav = (fn: () => void) => { interrupt.current = true; fn() }

  useWakeLock(!state.finished)

  // Persist the run so a reload or OS kill can be resumed: on every step change, on pause/resume (so the
  // remaining time is exact), periodically, and when hidden. A restored run always starts paused.
  const snap = useRef(state)
  snap.current = state
  const persist = useCallback(() => {
    const st = snap.current
    if (!session || st.finished || steps.length === 0) return
    saveRun({
      sessionId: session.id, signature: sessionSignature(session), index: st.index,
      remainingMs: Number.isFinite(st.remainingMs) ? st.remainingMs : null,
      activeMs: activeMs.current, savedAt: Date.now(),
    })
  }, [session, steps])
  useEffect(() => { persist() }, [persist, state.index, paused])
  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && persist()
    const timer = setInterval(persist, SAVE_EVERY_MS)
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', persist)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', persist)
    }
  }, [persist])

  // Timer loop. Timestamp-based: each tick applies the real time elapsed since the last tick, so a
  // throttled/stalled interval (locked screen, background tab) cannot cause drift. On return to the
  // foreground the first tick carries the whole gap through as many steps as it covers.
  useEffect(() => {
    if (held || state.finished || steps.length === 0) return
    let last = Date.now()
    const tick = () => {
      const now = Date.now()
      const dt = Math.max(0, now - last)
      last = now
      activeMs.current += activeTime(steps, snap.current, dt, autoReps)
      setState((s) => advance(steps, s, dt, autoReps))
    }
    const t = setInterval(tick, 100)
    const onVis = () => document.visibilityState === 'visible' && tick()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [held, state.finished, steps, autoReps])

  const step = steps[state.index]

  // The finish screen replaces the button that was just used: move focus to its heading, so keyboard and screen-reader
  // users are not dropped at the top of the document and "Session complete" is read out. "Do it again" does the reverse.
  const heading = useRef<HTMLHeadingElement>(null)
  const wasFinished = useRef(state.finished)
  useEffect(() => {
    if (wasFinished.current === state.finished) return
    wasFinished.current = state.finished
    heading.current?.focus({ preventScroll: true })
  }, [state.finished])

  // Announce each new step
  useEffect(() => {
    lastSec.current = null
    // An empty/unknown session has no steps (initState reports it as finished): nothing to record or announce.
    if (steps.length === 0) return
    if (state.finished) {
      clearRun()
      setSheet(null) // the timer may run out under an open sheet: "Do it again" would start with it still open
      if (!recorded.current && session) {
        recorded.current = true
        const entry = recordCompletion(
          session.id, sessionLabel(session.id, session.name), activeMs.current / 1000,
          sessionCategories(session, (i) => EXERCISE_MAP.get(i)?.category), snapshotItems(session.items),
        )
        setReward({
          milestones: syncMilestones(),
          comeback: comebackDays(getHistory()[1]?.completedAt, entry.completedAt),
        })
      }
      beep(660, 200)
      const chime = setTimeout(() => beep(880, 300), 250)
      speak(t('player.completeSpoken'), { interrupt: true })
      vibrate([200, 100, 200, 100, 400])
      return () => clearTimeout(chime) // no stray beep after leaving the player straight away
    }
    if (!step) return
    beep(step.kind === 'work' ? 1040 : 520, 200)
    // Coaching cues are part of the announcement unless verbosity is names-only.
    speak(announce(step, t, lx, getSpeechSettings().verbosity !== 'names'), { priority: 'step', interrupt: interrupt.current })
    interrupt.current = false
    vibrate(step.kind === 'work' ? 200 : 80)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.index, state.finished])

  // Countdown beeps at 3, 2, 1
  useEffect(() => {
    if (state.finished || !Number.isFinite(state.remainingMs) || paused) return
    const sec = Math.ceil(state.remainingMs / 1000)
    if (sec !== lastSec.current) {
      lastSec.current = sec
      if (sec >= 1 && sec <= 3) {
        // A spoken number replaces the beep when it can be heard; otherwise fall back to the beep.
        const pacedReps = autoReps && step?.kind === 'work' && step.mode === 'reps'
        const spoken = speaksCountdownOn(getSpeechSettings().verbosity, pacedReps) && canSpeak() && speak(String(sec), { priority: 'count' })
        if (!spoken) beep(760, 90)
        vibrate(40)
      }
    }
  }, [state.remainingMs, state.finished, paused, autoReps, step])

  // Screen-reader announcements (polite live region): step changes, plus 10 s / 3 s milestones.
  const [announcement, setAnnouncement] = useState('')
  const [animate, setAnimate] = useState(false)
  useEffect(() => {
    if (state.finished) return
    const name = lx(step.kind === 'work' ? step.exercise : step.next).name
    const parts: string[] = []
    if (step.kind === 'work') {
      parts.push(name)
      if (step.sets > 1) parts.push(t('player.setOf', { set: step.set, sets: step.sets }))
      if (step.side) parts.push(sideLabel(step.side, t))
      if (step.mode === 'reps') parts.push(t('share.reps', { count: step.value }))
    } else {
      parts.push(t('player.upNext', { name }))
      if (step.side) parts.push(sideLabel(step.side, t))
    }
    setAnnouncement(parts.join('. '))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.index, state.finished])
  const secLeft = Number.isFinite(state.remainingMs) ? Math.ceil(state.remainingMs / 1000) : null
  useEffect(() => {
    if (state.finished || paused || secLeft === null || !step) return
    if (announcesTimeLeft(step, secLeft, autoReps)) setAnnouncement(t('player.secondsLeft', { n: secLeft }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secLeft, state.finished, paused])

  // Spoken rep count while auto-advancing rep steps
  const lastRep = useRef(0)
  useEffect(() => {
    if (!speaksReps(getSpeechSettings().verbosity) || !autoReps || paused || state.finished || !step || step.kind !== 'work' || step.mode !== 'reps') return
    const done = step.value - Math.ceil(state.remainingMs / (SECONDS_PER_REP * 1000))
    // The count went backwards: a new step, or the same one restarted (auto reps toggled, "Again"). Count from there.
    if (done < lastRep.current) lastRep.current = done
    if (done > lastRep.current) {
      lastRep.current = done
      if (done < step.value) speak(String(done), { priority: 'count' })
    }
  }, [state.remainingMs, state.index, state.finished, autoReps, paused, step])

  useEffect(() => () => stopSpeaking(), [])

  const toggleAutoReps = useCallback(() => {
    const on = !autoReps
    setAutoReps(on)
    setAutoRepsState(on)
    // Re-seat the current rep step so it switches between manual and paced immediately.
    setState((s) => { const st = steps[s.index]; return !s.finished && st?.kind === 'work' && st.mode === 'reps' ? goTo(steps, s.index, on) : s })
  }, [autoReps, steps])

  // The store write stays out of the state updater (updaters must be pure; StrictMode calls them twice).
  const toggleMute = useCallback(() => {
    setMuted(!muted)
    setMutedState(!muted)
  }, [muted])
  // Memoised: the render runs ~10×/s.
  const need = useMemo(() => (session ? youllNeed(session, t) : null), [session, t])

  if (!session || steps.length === 0) {
    return (
      <div>
        <p className="empty">{t('player.nothing')}</p>
        <button className="btn" onClick={leave}>{t('common.back')}</button>
      </div>
    )
  }

  if (state.finished) {
    return (
      <div className="player done" data-title={sessionLabel(session.id, session.name)}>
        <div className="done-mark" aria-hidden="true"><Icon name="check" size={44} /></div>
        <h1 ref={heading} tabIndex={-1}>{t('player.complete')}</h1>
        <p className="meta">{sessionLabel(session.id, session.name)}</p>
        {reward && (reward.comeback > 0 || reward.milestones.length > 0) && (
          <div className="reward" role="status">
            {reward.comeback > 0 && <p>{t('player.welcomeBack')}</p>}
            {reward.milestones.map((id) => (
              <p key={id}><Icon name="award" size={18} /><span>{t('player.unlocked', { title: t(`milestone.${id}.title`) })}</span></p>
            ))}
          </div>
        )}
        <button className="btn primary wide" onClick={leave}>{t('common.done')}</button>
        <button className="btn wide" onClick={async () => {
          const text = workoutText(sessionLabel(session.id, session.name), session.items, (i, g) => { const e = EXERCISE_MAP.get(i); return e && lx(withGear(e, g)) }, t)
          showToast(t((await copyText(text)) ? 'share.copied' : 'share.failed'))
        }}><Icon name="copy" size={18} />{t('share.copy')}</button>
        <button className="btn wide" onClick={() => nav(() => { recorded.current = false; activeMs.current = 0; setReward(null); setState(initState(steps, autoReps)); setPaused(false) })}>{t('player.again')}</button>
        {/* The player renders without the app shell and its toast, so the copy result was never shown here. */}
        <Toast />
      </div>
    )
  }

  const exercise = lx(step.kind === 'work' ? step.exercise : step.next)
  const isRepWork = step.kind === 'work' && step.mode === 'reps'
  const total = steps.length
  const title =
    step.kind === 'work'
      ? exercise.name
      : step.reason === 'switch'
        ? t('player.heading.switch')
        : step.reason === 'set'
          ? t('player.heading.set')
          : step.reason === 'start' ? t('player.heading.start') : t('player.heading.next')

  const note = noteText(session.items[step.itemIndex])
  const segments = itemRanges.map((r) => (r ? Math.min(1, Math.max(0, (state.index - r.first) / r.count)) : 0))
  const eyebrow = step.kind === 'work' ? t('player.eyebrow.work') : step.reason === 'switch' ? t('player.eyebrow.switch') : step.reason === 'start' ? t('player.eyebrow.start') : t('player.eyebrow.rest')

  return (
    <div className="player" data-title={sessionLabel(session.id, session.name)}>
      <div className="player-top">
        <button className="icon-btn" aria-label={t('player.end')} onClick={() => setSheet('quit')}><Icon name="x" /></button>
        <span className="meta"><span aria-hidden="true">{state.index + 1} / {total}</span><span className="sr-only">{t('player.stepOf', { n: state.index + 1, total })}</span></span>
        <button className="icon-btn" aria-label={t('player.settings')} onClick={() => setSheet('settings')}><Icon name="sliders" /></button>
      </div>
      {!muted && (voiceStatus === 'no-voice' || voiceStatus === 'unsupported') && (
        <p className="meta speech-hint" role="status">
          {t(voiceStatus === 'no-voice' ? 'voice.hint.none' : 'voice.hint.unsupported', { language: LOCALE_INFO[locale].native })}
        </p>
      )}
      <ol className="segs" aria-label={t('player.progress')}>
        {segments.map((f, i) => <li key={i}><i style={{ width: `${f * 100}%` }} /></li>)}
      </ol>

      <div className="player-head">
        <div className="eyebrow">{eyebrow}</div>
        <h1 ref={heading} tabIndex={-1} className="player-title">{title}</h1>
        {step.kind === 'rest' && step.reason === 'start' && need && <p className="sub">{need}</p>}
        {step.kind === 'rest' && <p className="sub">{t('player.upNext', { name: '\u0000' }).split('\u0000').flatMap((part, i) => (i === 0 ? [part] : [<strong key="n">{lx(step.next).name}</strong>, part]))}{step.side ? ` · ${sideLabel(step.side, t)}` : ''}</p>}
        {step.kind === 'work' && (
          <p className="sub">
            {step.sets > 1 ? t('player.setOf', { set: step.set, sets: step.sets }) : ''}
            {step.sets > 1 && step.side ? ' · ' : ''}
            {sideLabel(step.side, t)}
          </p>
        )}
      </div>

      <div className={`player-stage${step.kind === 'rest' ? ' rest' : ''}`}>
        <Figure frames={exercise.animation} props={exercise.props} gear={exercise.gear} playing={!held} forceMotion={animate} label={t('sessions.animation', { name: exercise.name })} className="player-figure" />
      </div>

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announcement}</div>
      {reducedMotion && (
        <button className="btn" aria-pressed={animate} onClick={() => setAnimate((a) => !a)}>
          <Icon name={animate ? 'pause' : 'play'} size={18} />{t(animate ? 'player.animateStop' : 'player.animate')}
        </button>
      )}
      <div className="big" aria-live="off">
        {isRepWork ? <>{step.value}<small>{t('player.repsLabel', { count: step.value })}</small></> : formatClock(state.remainingMs / 1000)}
      </div>

      {note && <p className="note-line">{note}</p>}
      <div className="player-tips"><Tips key={exercise.id} exercise={exercise} /></div>

      <div className="controls">
        <button className="icon-btn" aria-label={t('player.prev')} onClick={() => nav(() => setState(prev(steps, state, autoReps)))} disabled={state.index === 0}><Icon name="prev" /></button>
        {isRepWork && !autoReps ? (
          // Tapping Done means the user is working: also leave a pause (a restored run starts paused, and a pause
          // set earlier is invisible on a manual rep step), so the next timed step counts down instead of sitting frozen.
          <button className="big-btn" onClick={() => nav(() => { setState(next(steps, state, autoReps)); setPaused(false) })}><Icon name="check" />{t('common.done')}</button>
        ) : (
          <button className="big-btn" onClick={() => setPaused((p) => !p)}>{paused ? <><Icon name="play" size={20} />{t('player.resume')}</> : <><Icon name="pause" size={20} />{t('player.pause')}</>}</button>
        )}
        <button className="icon-btn" aria-label={t('player.skip')} onClick={() => nav(() => setState(next(steps, state, autoReps)))}><Icon name="next" /></button>
      </div>

      {sheet === 'quit' && (
        <Sheet title={t('player.quitTitle')} onClose={() => setSheet(null)}>
          <p className="meta">{t('player.quitBody')}</p>
          <button className="btn primary" onClick={() => setSheet(null)}>{t('player.keepGoing')}</button>
          <button className="btn" onClick={() => { clearRun(); leave() }}>{t('player.end')}</button>
        </Sheet>
      )}
      {sheet === 'settings' && (
        <Sheet title={t('player.soundTitle')} onClose={() => setSheet(null)}>
          <button className="opt" role="switch" aria-checked={!muted} onClick={toggleMute}><Icon name={muted ? 'mute' : 'vol'} size={20} />{t('player.sound')}<span className={`sw${muted ? '' : ' on'}`} /></button>
          <button className="opt" role="switch" aria-checked={autoReps} onClick={toggleAutoReps}><Icon name="repeat" size={20} />{t('player.autoReps')}<span className={`sw${autoReps ? ' on' : ''}`} /></button>
        </Sheet>
      )}
    </div>
  )
}
