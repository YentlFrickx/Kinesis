import { useSyncExternalStore } from 'react'
import { CATEGORIES, EQUIPMENT, LIMITS, MAX_NOTE_LENGTH, type Category, type Equipment } from '../data/types'
import type { WorkoutItem } from '../lib/workoutText'
import { onExternalChange } from './externalChange'

export interface HistoryEntry {
  id: string
  sessionId: string
  /** Name at the time of completion (the session may later be renamed or deleted). */
  sessionName: string
  /** Epoch ms when the session was completed. */
  completedAt: number
  /** Time actually spent exercising (excluding pauses), in seconds. */
  durationSec: number
  /** Number of exercises done per category. Absent on entries recorded before this was tracked. */
  categories?: Partial<Record<Category, number>>
  /** The exercises done (sets/reps/notes at the time). Absent on older entries. */
  items?: WorkoutItem[]
}

const KEY = 'rw.history.v1'
const VERSION = 1
const MAX_ENTRIES = 500

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

const clampInt = (n: number, min: number, max = Infinity) => Math.min(max, Math.max(min, Math.round(n)))
/** A number that is also a date: a finite one can still be out of range, and was listed under "Invalid Date". */
const isTime = (v: unknown) => typeof v === 'number' && !Number.isNaN(new Date(v).getTime())
/** Widest value range: the exercise may be gone from the library, so whether this is seconds or reps is unknown. */
const MAX_VALUE = Math.max(LIMITS.time.max, LIMITS.reps.max)

/** A stored item with its optional fields checked (a non-string note used to be pasted into the Copy text as "[object Object]"). */
function cleanItem(i: unknown): WorkoutItem[] {
  if (!isObject(i) || typeof i.exerciseId !== 'string' || !Number.isFinite(i.value) || !Number.isFinite(i.sets)) return []
  const note = typeof i.note === 'string' ? i.note.trim().slice(0, MAX_NOTE_LENGTH) : ''
  const gear = EQUIPMENT.includes(i.gear as Equipment) ? (i.gear as Equipment) : undefined
  return [{ exerciseId: i.exerciseId, value: clampInt(i.value as number, 1, MAX_VALUE), sets: clampInt(i.sets as number, LIMITS.sets.min, LIMITS.sets.max), ...(gear ? { gear } : {}), ...(note ? { note } : {}) }]
}

/**
 * A stored entry with its optional fields sanitised, or undefined when it is malformed (hand-edited or corrupted
 * storage). The screens rely on these shapes: a non-array `items` used to break the Exercises tab ("recent" filter)
 * and the Copy button, and a string category count turned the weekly balance into string concatenation.
 */
function cleanEntry(e: unknown): HistoryEntry | undefined {
  if (!isObject(e) || typeof e.id !== 'string' || typeof e.sessionId !== 'string' || typeof e.sessionName !== 'string') return undefined
  if (!isTime(e.completedAt) || !Number.isFinite(e.durationSec)) return undefined
  const { id, sessionId, sessionName, completedAt, durationSec, categories, items } = e as unknown as HistoryEntry
  const counts = isObject(categories)
    ? Object.fromEntries(CATEGORIES.flatMap((c) => (Number.isFinite(categories[c]) ? [[c, clampInt(categories[c]!, 0)]] : [])))
    : undefined
  // Only known fields are kept, so a backup file cannot smuggle arbitrary data into storage.
  return {
    id, sessionId, sessionName, completedAt, durationSec: clampInt(durationSec, 0),
    ...(counts ? { categories: counts } : {}),
    ...(Array.isArray(items) ? { items: items.flatMap(cleanItem) } : {}),
  }
}

/** The well-formed entries of `raw`, without ids that are `known` or repeated (a repeat would be deleted along with its twin). */
function cleanEntries(raw: unknown[], known = new Set<string>()): HistoryEntry[] {
  return raw.flatMap((e) => {
    const entry = cleanEntry(e)
    if (!entry || known.has(entry.id)) return []
    known.add(entry.id)
    return [entry]
  })
}

function read(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const data = JSON.parse(raw)
    return data?.version === VERSION && Array.isArray(data.entries) ? cleanEntries(data.entries) : []
  } catch {
    return []
  }
}

let entries: HistoryEntry[] = read()
const listeners = new Set<() => void>()

function commit(next: HistoryEntry[]) {
  entries = next
  try {
    localStorage.setItem(KEY, JSON.stringify({ version: VERSION, entries }))
  } catch {
    /* storage unavailable: keep in-memory state */
  }
  listeners.forEach((l) => l())
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

onExternalChange(KEY, () => { entries = read(); listeners.forEach((l) => l()) })

export const getHistory = () => entries

/** Completed sessions, newest first. */
export const useHistory = () => useSyncExternalStore(subscribe, () => entries)

/** Adds a completed session. `completedAt` lies in the past when the run ended while the app was suspended. */
export function recordCompletion(sessionId: string, sessionName: string, durationSec: number, categories?: HistoryEntry['categories'], items?: WorkoutItem[], completedAt = Date.now()): HistoryEntry {
  const entry: HistoryEntry = {
    id: crypto.randomUUID(),
    sessionId,
    sessionName,
    completedAt,
    durationSec: Math.max(0, Math.round(durationSec)),
    ...(categories ? { categories } : {}),
    ...(items ? { items } : {}),
  }
  commit(newestFirst([entry, ...entries]))
  return entry
}

export const deleteEntry = (id: string) => commit(entries.filter((e) => e.id !== id))
export const clearHistory = () => commit([])

const newestFirst = (list: HistoryEntry[]) => [...list].sort((a, b) => b.completedAt - a.completedAt).slice(0, MAX_ENTRIES)

/** Puts the entries of an earlier snapshot back (used by undo), keeping any that were added since it was taken. */
export function restoreHistory(snapshot: HistoryEntry[]) {
  const known = new Set(snapshot.map((e) => e.id))
  commit(newestFirst([...snapshot, ...entries.filter((e) => !known.has(e.id))]))
}

/**
 * Merges entries from a backup file into the history (newest first, capped). Malformed entries and entries that are
 * already present (same id, e.g. when the same backup is imported twice) are skipped. Returns how many were added, not
 * counting ones too old to fit under the cap.
 */
export function importHistory(raw: unknown): number {
  if (!Array.isArray(raw)) return 0
  const added = cleanEntries(raw, new Set(entries.map((e) => e.id)))
  if (!added.length) return 0
  const next = newestFirst([...entries, ...added])
  const kept = new Set(next)
  const count = added.filter((e) => kept.has(e)).length
  if (count) commit(next)
  return count
}
