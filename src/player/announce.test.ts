import { describe, expect, it } from 'vitest'
import { EXERCISE_MAP } from '../data/exercises'
import type { Exercise, Session } from '../data/types'
import { translate, type Params, type TranslationKey } from '../i18n/core'
import { announce, announcesTimeLeft } from './announce'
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

describe('announcesTimeLeft', () => {
  const at = (reason: string) => steps.find((s) => s.kind === 'rest' && s.reason === reason)!
  const work = steps.find((s) => s.kind === 'work')! // 20 s

  it('speaks up at 10 and 3 seconds only', () => {
    expect(Array.from({ length: 20 }, (_, i) => 20 - i).filter((s) => announcesTimeLeft(work, s))).toEqual([10, 3])
  })

  it('does not talk over the announcement of a step that starts with that much time', () => {
    expect(announcesTimeLeft(at('start'), 10)).toBe(false) // a 10 s rest: "Up next: …" comes first
    expect(announcesTimeLeft(at('start'), 3)).toBe(true)
  })

  it('counts paced rep steps at their paced length', () => {
    const reps = buildSteps({ ...session, items: [{ exerciseId: 'push-up', value: 5, sets: 1 }] }, (id) => EXERCISE_MAP.get(id)).find((s) => s.kind === 'work')!
    expect(announcesTimeLeft(reps, 10, true)).toBe(true) // 5 reps at 3 s
  })
})
