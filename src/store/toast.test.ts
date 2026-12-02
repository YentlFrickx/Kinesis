import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dismissToast, getToast, holdToast, releaseToast, showToast } from './toast'

describe('toast', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    dismissToast()
    vi.useRealTimers()
  })

  it('dismisses itself after a few seconds', () => {
    showToast('Saved')
    vi.advanceTimersByTime(5999)
    expect(getToast()?.message).toBe('Saved')
    vi.advanceTimersByTime(1)
    expect(getToast()).toBeNull()
  })

  it('stays while held and resumes with the time it had left', () => {
    showToast('Removed', () => {})
    vi.advanceTimersByTime(1000)
    holdToast()
    vi.advanceTimersByTime(60_000)
    expect(getToast()?.message).toBe('Removed')
    releaseToast()
    vi.advanceTimersByTime(4999)
    expect(getToast()).not.toBeNull()
    vi.advanceTimersByTime(1)
    expect(getToast()).toBeNull()
  })

  it('leaves time to reach Undo after a hold that outlasted the deadline', () => {
    showToast('Removed', () => {})
    vi.advanceTimersByTime(5900)
    holdToast()
    releaseToast()
    vi.advanceTimersByTime(1999)
    expect(getToast()).not.toBeNull()
    vi.advanceTimersByTime(1)
    expect(getToast()).toBeNull()
  })

  it('does not carry a hold over to the next toast', () => {
    showToast('First')
    holdToast()
    showToast('Second')
    vi.advanceTimersByTime(6000)
    expect(getToast()).toBeNull()
  })
})
