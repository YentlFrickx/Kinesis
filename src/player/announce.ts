import type { Exercise } from '../data/types'
import type { Params, TranslationKey } from '../i18n/core'
import { stepMs, type Step } from './engine'

type T = (key: TranslationKey, params?: Params) => string

/**
 * What is said when a step starts. With `coaching`, the exercise's first cue follows its name once, at the start of the
 * exercise (first set, first side). It is part of the same utterance: as a separate low-priority cue the scheduler
 * always dropped it, because the name had just started playing.
 */
export function announce(step: Step, t: T, lx: (e: Exercise) => Exercise, coaching = false): string {
  if (step.kind === 'work') {
    const { name, cues } = lx(step.exercise)
    const said = step.side ? t('player.say.workSide', { name, side: t(`side.${step.side}Short`) }) : t('player.say.work', { name })
    const cue = coaching && step.set === 1 && step.side !== 'right' ? cues?.[0] : undefined
    return cue ? `${said.replace(/[.!]$/, '')}. ${cue}` : said
  }
  if (step.reason === 'switch') return t('player.say.switch')
  if (step.reason === 'set') return t('player.say.rest')
  return t('player.say.getReady', { name: lx(step.next).name })
}

/**
 * Whether the screen-reader region says "{secLeft} seconds left" now: at 10 and at 3 seconds, but not when the step only
 * just started with that much time. There it replaced the step's own announcement in the same render, so with the default
 * 10 s rest between exercises "Up next: …" was never read out.
 */
export const announcesTimeLeft = (step: Step, secLeft: number, autoReps = false): boolean =>
  (secLeft === 10 || secLeft === 3) && stepMs(step, autoReps) > secLeft * 1000
