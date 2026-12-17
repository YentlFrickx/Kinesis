import { useSyncExternalStore } from 'react'
import { CATEGORIES, EQUIPMENT, LIMITS, MAX_NOTE_LENGTH, type Category, type Equipment } from '../data/types'
import type { WorkoutItem } from '../lib/workoutText'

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

const clampInt = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(n)))
/** Widest value range of any mode: the exercise may since have left the library, so its mode is not known here. */
const VALUE_MAX = Math.max(LIMITS.time.max, LIMITS.reps.max)

/**
 * A stored item with its fields checked (a non-string note used to be pasted into the Copy text as "[object Object]").
 * Numbers are clamped like session items are, so a corrupted or hand-edited backup cannot copy "-3 sets x 1e9 reps".
 */
function cleanItem(i: unknown): WorkoutItem[] {
  if (!isObject(i) || typeof i.exerciseId !== 'string' || !Number.isFinite(i.value) || !Number.isFinite(i.sets)) return []
  const note = typeof i.note === 'string' ? i.note.trim().slice(0, MAX_NOTE_LENGTH) : ''
  const gear = EQUIPMENT.includes(i.gear as Equipment) ? (i.gear as Equipment) : undefined
  return [{
    exerciseId: i.exerciseId,
    value: clampInt(i.value as number, 1, VALUE_MAX),
    sets: clampInt(i.sets as number, LIMITS.sets.min, LIMITS.sets.max),
    ...(gear ? { gear } : {}), ...(note ? { note } : {}),
  }]
}

/**
 * A stored entry with its optional fields sanitised, or undefined when it is malformed (hand-edited or corrupted
 * storage). The screens rely on these shapes: a non-array `items` used to break the Exercises tab ("recent" filter)
 * and the Copy button, and a string category count turned the weekly balance into string concatenation.
 */
function cleanEntry(e: unknown): HistoryEntry | undefined {
  if (!isObject(e) || typeof e.id !== 'string' || typeof e.sessionId !== 'string' || typeof e.sessionName !== 'string') return undefined
  if (!Number.isFinite(e.completedAt) || !Number.isFinite(e.durationSec)) return undefined
  const { id, sessionId, sessionName, completedAt, durationSec, categories, items } = e as unknown as HistoryEntry
  // Counts and durations are whole and non-negative, as recordCompletion writes them (a negative count would
  // shrink the weekly balance bars, a negative duration the History total).
  const counts = isObject(categories)
    ? Object.fromEntries(CATEGORIES.flatMap((c) => (Number.isFinite(categories[c]) ? [[c, Math.max(0, Math.round(categories[c]!))]] : [])))
    : undefined
  // Only known fields are kept, so a backup file cannot smuggle arbitrary data into storage.
  return {
    id, sessionId, sessionName, completedAt, durationSec: Math.max(0, Math.round(durationSec)),
    ...(counts ? { categories: counts } : {}),
    ...(Array.isArray(items) ? { items: items.flatMap(cleanItem) } : {}),
  }
}

function read(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const data = JSON.parse(raw)
    return data?.version === VERSION && Array.isArray(data.entries) ? data.entries.flatMap((e: unknown) => cleanEntry(e) ?? []) : []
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

export const getHistory = () => entries

/** Completed sessions, newest first. */
export const useHistory = () => useSyncExternalStore(subscribe, () => entries)

export function recordCompletion(sessionId: string, sessionName: string, durationSec: number, categories?: HistoryEntry['categories'], items?: WorkoutItem[]): HistoryEntry {
  const entry: HistoryEntry = {
    id: crypto.randomUUID(),
    sessionId,
    sessionName,
    completedAt: Date.now(),
    durationSec: Math.max(0, Math.round(durationSec)),
    ...(categories ? { categories } : {}),
    ...(items ? { items } : {}),
  }
  commit([entry, ...entries].slice(0, MAX_ENTRIES))
  return entry
}

export const deleteEntry = (id: string) => commit(entries.filter((e) => e.id !== id))
export const clearHistory = () => commit([])

/** Replaces the whole history (used by undo). */
export const restoreHistory = (list: HistoryEntry[]) => commit(list)

/**
 * Merges entries from a backup file into the history (newest first, capped). Malformed entries and entries that are
 * already present (same id, e.g. when the same backup is imported twice) are skipped. Returns how many were added.
 */
export function importHistory(raw: unknown): number {
  if (!Array.isArray(raw)) return 0
  const known = new Set(entries.map((e) => e.id))
  const added = raw.flatMap((e: unknown) => {
    const entry = cleanEntry(e)
    if (!entry || known.has(entry.id)) return []
    known.add(entry.id)
    return [entry]
  })
  if (added.length) commit([...entries, ...added].sort((a, b) => b.completedAt - a.completedAt).slice(0, MAX_ENTRIES))
  return added.length
}
