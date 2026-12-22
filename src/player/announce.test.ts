import { describe, expect, it } from 'vitest'
import { EXERCISE_MAP } from '../data/exercises'
import type { Exercise, Session } from '../data/types'
import { translate, type Params, type TranslationKey } from '../i18n/core'
import { announce } from './announce'
import { buildSteps } from './engine'

const t = (key: TranslationKey, params?: Params) => translate('en', key, params)
const lx = (e: Exercise) => e
const session: Session = {
  id: 's', name: 's', defaultSetRestSec: 10, defaultTransitionSec: 10,
  items: [{ exerciseId: 'side-plank', value: 20, sets: 2 }],
}
const steps = buildSteps(session, (id) => EXERCISE_MAP.get(id))
const { name, cues } = EXERCISE_MAP.get('side-plank')!

describe('announce', () => {
  it('says the first coaching cue once per exercise: first set, first side', () => {
    expect(cues?.[0]).toBeTruthy()
    const said = steps.map((s) => announce(s, t, lx, true))
    expect(said.filter((s) => s.includes(cues![0]))).toHaveLength(1)
    const first = steps.findIndex((s) => s.kind === 'work')
    expect(said[first]).toContain(name)
    expect(said[first].endsWith(`. ${cues![0]}`)).toBe(true)
  })

  it('leaves the cue out without coaching', () => {
    expect(steps.some((s) => announce(s, t, lx).includes(cues![0]))).toBe(false)
  })

  it('names the kind of rest', () => {
    const rest = (reason: string) => announce(steps.find((s) => s.kind === 'rest' && s.reason === reason)!, t, lx, true)
    expect(rest('start')).toBe(t('player.say.getReady', { name }))
    expect(rest('switch')).toBe(t('player.say.switch'))
    expect(rest('set')).toBe(t('player.say.rest'))
  })
})
