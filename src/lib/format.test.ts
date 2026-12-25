import { describe, expect, it } from 'vitest'
import { describe as amount, formatClock, formatDate, formatDuration, formatTime, formatTotal, isoDate, weekdayLetters } from './format'

describe('formatDuration', () => {
  it('formats seconds, minutes and both', () => {
    expect(formatDuration(45)).toBe('45s')
    expect(formatDuration(120)).toBe('2 min')
    expect(formatDuration(125)).toBe('2 min 5s')
  })

  it('rounds the total before splitting, never showing 60 seconds', () => {
    expect(formatDuration(59.6)).toBe('1 min')
    expect(formatDuration(119.6)).toBe('2 min')
    expect(formatDuration(0.4)).toBe('0s')
  })
})

describe('formatTotal', () => {
  it('switches to hours from an hour up', () => {
    expect(formatTotal(125)).toBe('2 min 5s')
    expect(formatTotal(3599)).toBe('1 h') // never "60 min"
    expect(formatTotal(7200)).toBe('2 h')
    expect(formatTotal(43_512)).toBe('12 h 5 min')
  })
})

describe('dates', () => {
  it('follow the current language', () => {
    const time = new Date(2026, 0, 5, 9, 7).getTime()
    expect(formatDate(time, { weekday: 'long', month: 'long' })).toContain('January')
    expect(formatTime(time, { hour: '2-digit', minute: '2-digit' })).toContain('07')
    expect(weekdayLetters()).toEqual(['M', 'T', 'W', 'T', 'F', 'S', 'S'])
  })
})

describe('formatClock', () => {
  it('rounds up to whole seconds', () => {
    expect(formatClock(0)).toBe('0:00')
    expect(formatClock(59.2)).toBe('1:00')
    expect(formatClock(125)).toBe('2:05')
  })
})

describe('isoDate', () => {
  it('formats the local calendar date with zero padding', () => {
    expect(isoDate(new Date(2026, 0, 5, 23, 59).getTime())).toBe('2026-01-05')
    expect(isoDate(new Date(2026, 10, 28, 0, 0).getTime())).toBe('2026-11-28')
  })
})

describe('describe', () => {
  it('lists sets, amount and side, with a singular rep', () => {
    expect(amount('time', 30, 2, true)).toBe('2 × 30s / side')
    expect(amount('reps', 12, 1, false)).toBe('12 reps')
    expect(amount('reps', 1, 1, false)).toBe('1 rep')
  })
})
