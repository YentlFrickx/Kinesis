import type { Exercise } from '../data/types'
import type { Params, TranslationKey } from '../i18n/core'
import type { Step } from './engine'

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
