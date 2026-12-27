import { withGear } from '../data/exercises'
import type { Exercise, Session } from '../data/types'

export const SWITCH_SECONDS = 5
export const SECONDS_PER_REP = 3

export type Side = 'left' | 'right'
export type RestReason = 'start' | 'set' | 'switch' | 'exercise'

export interface WorkStep {
  kind: 'work'
  exercise: Exercise
  mode: 'time' | 'reps'
  value: number
  set: number
  sets: number
  side: Side | null
  itemIndex: number
}

export interface RestStep {
  kind: 'rest'
  reason: RestReason
  seconds: number
  /** The exercise coming up next, shown as a preview. */
  next: Exercise
  side: Side | null
  itemIndex: number
}

export type Step = WorkStep | RestStep

/**
 * Expands a session into a flat list of steps.
 * Order per exercise: for each set -> (left, switch, right) or a single work step,
 * with a rest between sets. A rest/"get ready" step precedes each exercise
 * (the session start uses the default transition; later ones use the previous
 * exercise's `restAfterSec` override if set). Zero-length rests are omitted.
 */
export function buildSteps(session: Session, lookup: (id: string) => Exercise | undefined): Step[] {
  const steps: Step[] = []
  let prevRestAfter: number | undefined
  let first = true
  session.items.forEach((item, itemIndex) => {
    const base = lookup(item.exerciseId)
    if (!base) return
    const ex = withGear(base, item.gear)
    const sets = Math.max(1, item.sets)
    const sides: (Side | null)[] = ex.perSide ? ['left', 'right'] : [null]

    const lead = first ? session.defaultTransitionSec : (prevRestAfter ?? session.defaultTransitionSec)
    if (lead > 0) {
      steps.push({ kind: 'rest', reason: first ? 'start' : 'exercise', seconds: lead, next: ex, side: sides[0], itemIndex })
    }
    first = false
    prevRestAfter = item.restAfterSec

    for (let set = 1; set <= sets; set++) {
      sides.forEach((side, i) => {
        if (i > 0) steps.push({ kind: 'rest', reason: 'switch', seconds: SWITCH_SECONDS, next: ex, side, itemIndex })
        steps.push({ kind: 'work', exercise: ex, mode: ex.mode, value: item.value, set, sets, side, itemIndex })
      })
      if (set < sets && session.defaultSetRestSec > 0) {
        steps.push({ kind: 'rest', reason: 'set', seconds: session.defaultSetRestSec, next: ex, side: sides[0], itemIndex })
      }
    }
  })
  return steps
}

/** Estimated total seconds (reps are assumed to take SECONDS_PER_REP each). */
export function estimateSeconds(steps: Step[]): number {
  return steps.reduce(
    (sum, s) => sum + (s.kind === 'rest' ? s.seconds : s.mode === 'time' ? s.value : s.value * SECONDS_PER_REP),
    0,
  )
}

/** Duration of a step in ms; Infinity for rep-based steps unless `autoReps` paces them (user taps "done"). */
export function stepMs(s: Step, autoReps = false): number {
  if (s.kind === 'rest') return s.seconds * 1000
  if (s.mode === 'time') return s.value * 1000
  return autoReps ? s.value * SECONDS_PER_REP * 1000 : Infinity
}

export interface RunState {
  index: number
  remainingMs: number
  finished: boolean
}

export function goTo(steps: Step[], index: number, autoReps = false): RunState {
  if (index >= steps.length) return { index: steps.length - 1, remainingMs: 0, finished: true }
  const i = Math.max(0, index)
  return { index: i, remainingMs: stepMs(steps[i], autoReps), finished: false }
}

export const initState = (steps: Step[], autoReps = false): RunState => goTo(steps, 0, autoReps)

/**
 * State for resuming a saved run at `index` with `remainingMs` left (null = a manual rep step at save time).
 * Rep steps follow the *current* auto-reps setting, so a run saved in one mode never gets stuck in the other;
 * timed steps keep their saved remaining time (capped at the step length).
 */
export function resumeState(steps: Step[], index: number, remainingMs: number | null, autoReps = false): RunState {
  const st = goTo(steps, index, autoReps)
  if (st.finished || !Number.isFinite(st.remainingMs) || remainingMs === null) return st
  return { ...st, remainingMs: Math.min(remainingMs, st.remainingMs) }
}

/**
 * Advances the run by `dtMs`, which may span many steps (e.g. after the screen was locked):
 * leftover time carries into the following steps. Stops at manual (rep) steps and at the end.
 */
export function advance(steps: Step[], st: RunState, dtMs: number, autoReps = false): RunState {
  let cur = st
  let left = dtMs
  while (!cur.finished && Number.isFinite(cur.remainingMs)) {
    if (cur.remainingMs > left) return { ...cur, remainingMs: cur.remainingMs - left }
    left -= cur.remainingMs
    cur = goTo(steps, cur.index + 1, autoReps)
  }
  return cur
}

/** The most that one gap between ticks can add for a manual (rep) step. */
export const MAX_MANUAL_GAP_MS = 5 * 60_000

/**
 * How much of a gap of `dtMs` since the last tick counts as workout time. Normally all of it, but after a suspended app
 * (locked phone) one late tick covers the whole absence: time after the end does not count, and a manual step, which
 * waits for the user however long they are away, counts for at most MAX_MANUAL_GAP_MS.
 */
export function activeTime(steps: Step[], st: RunState, dtMs: number, autoReps = false): number {
  if (st.finished) return 0
  let counted = st.remainingMs
  for (let i = st.index + 1; i < steps.length && Number.isFinite(counted); i++) {
    const ms = stepMs(steps[i], autoReps)
    if (!Number.isFinite(ms)) return Math.min(dtMs, counted + MAX_MANUAL_GAP_MS)
    counted += ms
  }
  return Math.min(dtMs, Number.isFinite(counted) ? counted : MAX_MANUAL_GAP_MS)
}

export const next = (steps: Step[], st: RunState, autoReps = false): RunState => goTo(steps, st.index + 1, autoReps)
export const prev = (steps: Step[], st: RunState, autoReps = false): RunState => goTo(steps, st.index - 1, autoReps)
