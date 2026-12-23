import { afterEach, beforeEach, expect, it, vi } from 'vitest'

// The current toast is only readable through the hook: read its snapshot without rendering.
vi.mock('react', () => ({ useSyncExternalStore: <T,>(_: unknown, snapshot: () => T) => snapshot() }))
const { dismissToast, showToast, useToast } = await import('./toast')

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
