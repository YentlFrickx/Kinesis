import { getIntlTag, t } from '../i18n'

export function formatDuration(totalSec: number): string {
  // Round first: rounding only the seconds part turned 119.6 into "1 min 60s".
  const total = Math.round(totalSec)
  const m = Math.floor(total / 60)
  const s = total % 60
  return m === 0 ? t('unit.seconds', { n: s }) : s === 0 ? t('unit.minutes', { n: m }) : t('unit.minutesSeconds', { m, s })
}

/** A total over many sessions: hours and minutes from an hour up ("12 h 5 min" rather than "725 min 12s"). */
export function formatTotal(totalSec: number): string {
  const min = Math.round(totalSec / 60)
  return min < 60 ? formatDuration(totalSec) : min % 60 === 0 ? t('unit.hours', { h: min / 60 }) : t('unit.hoursMinutes', { h: Math.floor(min / 60), m: min % 60 })
}

export function formatClock(sec: number): string {
  const tt = Math.ceil(sec)
  return `${Math.floor(tt / 60)}:${String(tt % 60).padStart(2, '0')}`
}

export const describe = (mode: 'time' | 'reps', value: number, sets: number, perSide: boolean) =>
  `${sets > 1 ? `${t('unit.sets', { n: sets })} ` : ''}${mode === 'time' ? t('unit.seconds', { n: value }) : t('share.reps', { count: value })}${perSide ? ` ${t('unit.perSide')}` : ''}`

/** Locale-aware date/time formatting (Intl) in the current language and the user's region. */
export const formatDate = (time: number, opts: Intl.DateTimeFormatOptions) => new Date(time).toLocaleDateString(getIntlTag(), opts)
export const formatTime = (time: number, opts: Intl.DateTimeFormatOptions) => new Date(time).toLocaleTimeString(getIntlTag(), opts)

/** Narrow weekday letters, Monday first. */
export const weekdayLetters = () => {
  const f = new Intl.DateTimeFormat(getIntlTag(), { weekday: 'narrow' })
  return Array.from({ length: 7 }, (_, i) => f.format(new Date(2024, 0, 1 + i))) // 2024-01-01 is a Monday
}

/** Local calendar date as YYYY-MM-DD (e.g. for file names; not localised). */
export const isoDate = (time: number) => {
  const d = new Date(time)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
