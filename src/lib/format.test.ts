import { describe, expect, it } from 'vitest'
import { setLocale } from '../i18n'
import { formatClock, formatDuration, formatList, isoDate } from './format'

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

describe('formatList', () => {
  it('joins with the words of the current language', () => {
    expect(formatList(['Dumbbells'])).toBe('Dumbbells')
    expect(formatList(['Dumbbells', 'Resistance band'])).toBe('Dumbbells and Resistance band')
    expect(formatList(['strength', 'stretch'], 'disjunction')).toBe('strength or stretch')
    setLocale('nl')
    try {
      expect(formatList(['Halters', 'Weerstandsband'])).toBe('Halters en Weerstandsband')
      expect(formatList(['kracht', 'stretch', 'mobiliteit'], 'disjunction')).toBe('kracht, stretch of mobiliteit')
    } finally {
      setLocale('en')
    }
  })
})
