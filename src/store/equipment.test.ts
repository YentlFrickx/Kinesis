import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Session } from '../data/types'
import { sessionEquipment, youllNeed } from './equipment'
import { installStorage } from './testStorage'

afterEach(() => vi.unstubAllGlobals())

const session = (...ids: string[]): Session => ({
  id: 's', name: 's', defaultSetRestSec: 30, defaultTransitionSec: 10,
  items: ids.map((exerciseId) => ({ exerciseId, value: 10, sets: 1 })),
})

describe('session equipment', () => {
  it('is empty for bodyweight sessions', () => {
    expect(sessionEquipment(session('push-up', 'plank'))).toEqual([])
    expect(youllNeed(session('push-up'))).toBeNull()
  })

  it('lists each needed item once, in a stable order', () => {
    const s = session('seated-band-row', 'goblet-squat', 'banded-clamshell', 'unknown-id')
    expect(sessionEquipment(s)).toEqual(['dumbbell', 'band'])
    expect(youllNeed(s)).toBe("You'll need: Dumbbells, Resistance band")
  })
})

describe('owned equipment', () => {
  it('toggles in a stable order and drops unknown stored values', async () => {
    const data = installStorage({ 'rw.equipment.v1': '["band","kettlebell"]' })
    const e = await import('./equipment')
    const stored = () => JSON.parse(data.get('rw.equipment.v1')!)
    e.toggleEquipment('dumbbell')
    expect(stored()).toEqual(['dumbbell', 'band'])
    e.toggleEquipment('band')
    expect(stored()).toEqual(['dumbbell'])
  })
})
