import { useSyncExternalStore } from 'react'
import { EXERCISE_MAP, withGear } from '../data/exercises'
import { t as translate, type TranslationKey } from '../i18n'
import { EQUIPMENT, type Equipment, type Session } from '../data/types'
import { onStorageChange } from '../lib/storageSync'

const KEY = 'rw.equipment.v1'

function read(): Equipment[] {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(data) ? EQUIPMENT.filter((e) => data.includes(e)) : []
  } catch {
    return []
  }
}

let owned: Equipment[] = read()
const listeners = new Set<() => void>()
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
onStorageChange(KEY, () => {
  owned = read()
  listeners.forEach((l) => l())
})

export const useOwnedEquipment = () => useSyncExternalStore(subscribe, () => owned)

export function toggleEquipment(e: Equipment) {
  owned = owned.includes(e) ? owned.filter((x) => x !== e) : EQUIPMENT.filter((x) => x === e || owned.includes(x))
  try {
    localStorage.setItem(KEY, JSON.stringify(owned))
  } catch {
    /* storage unavailable: keep in-memory state */
  }
  listeners.forEach((l) => l())
}

/** Equipment a session needs, in a stable order. Unknown exercises are ignored. */
export const sessionEquipment = (s: Session): Equipment[] =>
  EQUIPMENT.filter((q) => s.items.some((i) => { const e = EXERCISE_MAP.get(i.exerciseId); return e && withGear(e, i.gear).equipment?.includes(q) }))

/** "You'll need: Dumbbells, Resistance band", or null when the session is bodyweight only. */
export const youllNeed = (s: Session, t: (key: TranslationKey, params?: Record<string, string>) => string = translate): string | null => {
  const need = sessionEquipment(s)
  return need.length ? t('equipment.youllNeed', { list: need.map((q) => t(`equipment.${q}`)).join(', ') }) : null
}
