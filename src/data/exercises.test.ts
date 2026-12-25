import { describe, expect, it } from 'vitest'
import { COACHING } from './coaching'
import { GEAR_OPTIONS } from './gearOptions'
import { EXERCISES, EXERCISE_MAP, withGear } from './exercises'
import { BODY_AREAS } from './types'

describe('exercises', () => {
  it('have unique ids', () => {
    expect(new Set(EXERCISES.map((e) => e.id)).size).toBe(EXERCISES.length)
  })

  it('declare the equipment their gear needs', () => {
    for (const e of EXERCISES) {
      for (const g of e.gear ?? []) {
        const need = g.kind === 'band' ? 'band' : 'dumbbell'
        expect(e.equipment, e.id).toContain(need)
      }
    }
  })
})

describe('exercise data integrity', () => {
  const inBox = ([x, y]: readonly [number, number]) => x >= 0 && x <= 200 && y >= 0 && y <= 140

  it('keeps every animation point inside the 200x140 box', () => {
    for (const e of EXERCISES) {
      expect(e.animation.length, e.id).toBeGreaterThan(0)
      for (const f of e.animation) {
        expect(f.ms, e.id).toBeGreaterThan(0)
        for (const [j, p] of Object.entries(f.pose)) expect(inBox(p), `${e.id} ${j} ${p}`).toBe(true)
      }
      for (const p of e.props ?? []) expect(p.x >= 0 && p.y >= 0 && p.x + p.w <= 200 && p.y + p.h <= 140, `${e.id} prop`).toBe(true)
    }
  })

  it('uses valid categories, body areas and defaults', () => {
    for (const e of EXERCISES) {
      expect(['strength', 'stretch', 'mobility'], e.id).toContain(e.category)
      expect(e.bodyAreas.length, e.id).toBeGreaterThan(0)
      for (const a of e.bodyAreas) expect(BODY_AREAS, e.id).toContain(a)
      expect(['time', 'reps'], e.id).toContain(e.mode)
      expect(e.defaultValue, e.id).toBeGreaterThan(0)
      expect(e.defaultSets, e.id).toBeGreaterThan(0)
      expect(e.instructions.length, e.id).toBeGreaterThan(0)
    }
  })
})

describe('coaching content', () => {
  it('gives every exercise cues and mistakes', () => {
    for (const e of EXERCISES) {
      expect(e.cues?.length, e.id).toBeGreaterThan(0)
      expect(e.commonMistakes?.length, e.id).toBeGreaterThan(0)
    }
  })
  it('points easier/harder at existing, different exercises', () => {
    for (const e of EXERCISES) {
      for (const id of [e.easier, e.harder]) {
        if (id === undefined) continue
        expect(EXERCISE_MAP.has(id), `${e.id} -> ${id}`).toBe(true)
        expect(id, e.id).not.toBe(e.id)
      }
    }
  })
})

describe('easier and harder', () => {
  it('never lead back to the same exercise (A harder than B and B harder than A)', () => {
    const harder = new Map<string, string[]>(EXERCISES.map((e) => [e.id, []]))
    for (const e of EXERCISES) {
      if (e.harder) harder.get(e.id)!.push(e.harder)
      if (e.easier) harder.get(e.easier)!.push(e.id)
    }
    const loops: string[] = []
    const walk = (id: string, path: string[]) => {
      if (path.includes(id)) { if (path[0] === id) loops.push([...path, id].join(' < ')); return }
      for (const next of harder.get(id)!) walk(next, [...path, id])
    }
    for (const e of EXERCISES) walk(e.id, [])
    expect(loops).toEqual([])
  })
})

describe('gear options', () => {
  it('and coaching are only keyed by exercises in the library', () => {
    // Both are merged in by id, so a key left behind after a rename would silently do nothing.
    expect([...Object.keys(COACHING), ...Object.keys(GEAR_OPTIONS)].filter((id) => !EXERCISE_MAP.has(id))).toEqual([])
  })

  it('only use valid gear drawings', () => {
    for (const e of EXERCISES) {
      for (const [q, drawn] of Object.entries(e.gearOptions ?? {})) {
        expect(['dumbbell', 'band'], e.id).toContain(q)
        for (const g of drawn) expect(g.kind === 'band' ? 'band' : 'dumbbell', e.id).toBe(q)
      }
    }
  })

  it('withGear ignores unsupported and non-equipment values', () => {
    const bridge = EXERCISE_MAP.get('glute-bridge')!
    expect(withGear(bridge, 'dumbbell').gearUsed).toBe('dumbbell')
    expect(withGear(EXERCISE_MAP.get('push-up')!, 'dumbbell')).toBe(EXERCISE_MAP.get('push-up'))
    for (const junk of ['toString', '__proto__', 'constructor']) {
      expect(withGear(bridge, junk as 'band')).toBe(bridge)
    }
  })
})
