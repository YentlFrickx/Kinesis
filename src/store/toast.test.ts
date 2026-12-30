import { afterEach, beforeEach, expect, it, vi } from 'vitest'

// The current toast is only readable through the hook: read its snapshot without rendering.
vi.mock('react', () => ({ useSyncExternalStore: <T,>(_: unknown, snapshot: () => T) => snapshot() }))
const { dismissToast, holdToast, releaseToast, showToast, useToast } = await import('./toast')

beforeEach(() => void vi.useFakeTimers())
afterEach(() => { dismissToast(); vi.useRealTimers() })

it('shows a toast with its undo action until it expires', () => {
  const undo = vi.fn()
  showToast('Deleted', undo)
  expect(useToast()).toMatchObject({ message: 'Deleted', undo })
  vi.advanceTimersByTime(5999)
  expect(useToast()).not.toBeNull()
  vi.advanceTimersByTime(1)
  expect(useToast()).toBeNull()
})

it('gives a replacing toast its own full time', () => {
  showToast('one')
  vi.advanceTimersByTime(4000)
  showToast('two')
  vi.advanceTimersByTime(4000)
  expect(useToast()?.message).toBe('two')
  dismissToast()
  expect(useToast()).toBeNull()
})

it('stays up while it is held, then gets its full time again', () => {
  showToast('Deleted')
  vi.advanceTimersByTime(5000)
  holdToast()
  vi.advanceTimersByTime(60_000)
  expect(useToast()).not.toBeNull()
  releaseToast()
  vi.advanceTimersByTime(5999)
  expect(useToast()).not.toBeNull()
  vi.advanceTimersByTime(1)
  expect(useToast()).toBeNull()
})

it('is not extended by a release without a hold, and a new toast is not held', () => {
  holdToast() // nothing to hold
  showToast('one')
  vi.advanceTimersByTime(3000)
  releaseToast()
  vi.advanceTimersByTime(3000)
  expect(useToast()).toBeNull()
  showToast('two')
  holdToast()
  showToast('three')
  vi.advanceTimersByTime(6000)
  expect(useToast()).toBeNull()
})
