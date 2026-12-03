import { LOCALE_INFO, getLocale, t } from '../i18n'

export function formatDuration(totalSec: number): string {
  // Round first: rounding only the seconds part turned 119.6 into "1 min 60s".
  const total = Math.round(totalSec)
  const m = Math.floor(total / 60)
  const s = total % 60
  return m === 0 ? t('unit.seconds', { n: s }) : s === 0 ? t('unit.minutes', { n: m }) : t('unit.minutesSeconds', { m, s })
}

export function formatClock(sec: number): string {
  const tt = Math.ceil(sec)
  return `${Math.floor(tt / 60)}:${String(tt % 60).padStart(2, '0')}`
}

export const describe = (mode: 'time' | 'reps', value: number, sets: number, perSide: boolean) =>
  `${sets > 1 ? `${t('unit.sets', { n: sets })} ` : ''}${mode === 'time' ? t('unit.seconds', { n: value }) : t('unit.reps', { n: value })}${perSide ? ` ${t('unit.perSide')}` : ''}`

/**
 * The BCP-47 tag for Intl in the current language (e.g. en-GB), the same one plural rules and speech use. A bare
 * "en" resolves to US conventions ("December 3", "02:30 PM") while the rest of the app is British English.
 */
const intlTag = () => LOCALE_INFO[getLocale()].tag

/** Locale-aware date/time formatting (Intl) in the current language. */
export const formatDate = (time: number, opts: Intl.DateTimeFormatOptions) => new Date(time).toLocaleDateString(intlTag(), opts)
export const formatTime = (time: number, opts: Intl.DateTimeFormatOptions) => new Date(time).toLocaleTimeString(intlTag(), opts)

/** Narrow weekday letters, Monday first. */
export const weekdayLetters = () => {
  const f = new Intl.DateTimeFormat(intlTag(), { weekday: 'narrow' })
  return Array.from({ length: 7 }, (_, i) => f.format(new Date(2024, 0, 1 + i))) // 2024-01-01 is a Monday
}

/** Local calendar date as YYYY-MM-DD (e.g. for file names; not localised). */
export const isoDate = (time: number) => {
  const d = new Date(time)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
