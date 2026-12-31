import { Icon } from '../components/Icon'
import { EXERCISE_MAP, withGear } from '../data/exercises'
import { copyText } from '../lib/clipboard'
import { focusNth } from '../lib/focusNth'
import { workoutText } from '../lib/workoutText'
import { getSession } from '../store/sessions'
import { Sheet } from '../components/Sheet'
import { useRef, useState } from 'react'
import { Balance } from '../components/Balance'
import { GoalRing } from '../components/GoalRing'
import { Heatmap } from '../components/Heatmap'
import { formatDate, formatDuration, formatTime, formatTotal } from '../lib/format'
import { sessionLabel, useLocalize, useT } from '../i18n'
import { MILESTONES } from '../lib/progress'
import { useToday } from '../lib/today'
import { clearHistory, deleteEntry, getHistory, restoreHistory, useHistory, type HistoryEntry } from '../store/history'
import { showToast } from '../store/toast'
import { useUnlocked } from '../store/milestones'

const dayKey = (t: number) => new Date(t).toDateString()
/** "Today" / "Yesterday" relative to `now` (from useToday, so the labels roll over in an app left open past midnight). */
const dayLabel = (time: number, now: number, t: ReturnType<typeof useT>) => {
  const d = new Date(time)
  const today = new Date(now)
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1) // calendar day, not "24 h ago" (wrong around DST changes)
  if (d.toDateString() === today.toDateString()) return t('history.today')
  if (d.toDateString() === yesterday.toDateString()) return t('history.yesterday')
  return formatDate(time, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

export function History() {
  const t = useT()
  const lx = useLocalize()
  const [confirmClear, setConfirmClear] = useState(false)
  const entries = useHistory()
  const page = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const focusEntry = (index: number) => focusNth(page.current, '.remove-entry', index, heading.current)
  const unlocked = useUnlocked()
  const now = useToday()
  // Entries recorded before items were stored fall back to the session as it is now (if it still exists).
  const items = (e: HistoryEntry) => e.items ?? getSession(e.sessionId)?.items
  const copy = async (e: HistoryEntry) => {
    const text = workoutText(sessionLabel(e.sessionId, e.sessionName), items(e) ?? [], (i, g) => { const x = EXERCISE_MAP.get(i); return x && lx(withGear(x, g)) }, t)
    showToast(t((await copyText(text)) ? 'share.copied' : 'share.failed'))
  }
  // Single removals can be undone too (like clearing), by putting the previous list back.
  const remove = (e: HistoryEntry) => {
    const snapshot = getHistory()
    deleteEntry(e.id)
    showToast(t('history.removed', { name: sessionLabel(e.sessionId, e.sessionName) }), () => restoreHistory(snapshot))
    focusEntry(snapshot.indexOf(e))
  }
  const totalSec = entries.reduce((n, e) => n + e.durationSec, 0)

  const groups: { key: string; label: string; items: typeof entries }[] = []
  for (const e of entries) {
    const key = dayKey(e.completedAt)
    const last = groups[groups.length - 1]
    if (last?.key === key) last.items.push(e)
    else groups.push({ key, label: dayLabel(e.completedAt, now, t), items: [e] })
  }

  return (
    <div ref={page}>
      <h1 ref={heading} tabIndex={-1}>{t('history.title')}</h1>
      <GoalRing editable />
      <Balance />
      <h2 className="meta">{t('history.last12')}</h2>
      <Heatmap />
      <h2 className="meta">{t('history.milestones', { done: MILESTONES.filter((m) => m in unlocked).length, total: MILESTONES.length })}</h2>
      <ul className="badges">
        {MILESTONES.map((m) => (
          <li key={m} className={`badge${m in unlocked ? '' : ' locked'}`}>
            <div className="medal" aria-hidden="true"><Icon name="award" size={20} /></div>
            <strong>{t(`milestone.${m}.title`)}</strong>
            <div className="meta">{t(`milestone.${m}.desc`)}</div>
          </li>
        ))}
      </ul>
      {entries.length === 0 ? (
        <p className="empty">{t('history.empty')}</p>
      ) : (
        <>
          <p className="meta">
            {t('history.total', { count: entries.length, duration: formatTotal(totalSec) })}
          </p>
          {groups.map((g) => (
            <section key={g.key}>
              <h2 className="meta">{g.label}</h2>
              <ul className="session-list">
                {g.items.map((e) => (
                  <li key={e.id} className="card">
                    <div className="session-top">
                      <div>
                        <strong>{sessionLabel(e.sessionId, e.sessionName)}</strong>
                        <div className="meta">
                          {formatTime(e.completedAt, { hour: '2-digit', minute: '2-digit' })} · {formatDuration(e.durationSec)}
                        </div>
                      </div>
                      <div className="actions">
                      {items(e) && (
                        <button className="btn small" onClick={() => copy(e)} aria-label={t('share.copyAria', { name: sessionLabel(e.sessionId, e.sessionName) })}><Icon name="copy" size={16} />{t('common.copy')}</button>
                      )}
                      <button className="btn small danger remove-entry" onClick={() => remove(e)} aria-label={t('history.removeAria', { name: sessionLabel(e.sessionId, e.sessionName) })}>{t('common.remove')}</button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <div className="actions footer-actions">
            <button className="btn small danger" onClick={() => setConfirmClear(true)}>{t('history.clear')}</button>
          </div>
        </>
      )}
      {confirmClear && (
        <Sheet title={t('history.clearTitle')} onClose={() => setConfirmClear(false)}>
          <p className="meta">{t('history.clearBody')}</p>
          <button className="btn primary" onClick={() => setConfirmClear(false)}>{t('history.keep')}</button>
          <button className="btn danger" onClick={() => {
            const snapshot = getHistory()
            clearHistory()
            showToast(t('history.cleared'), () => restoreHistory(snapshot))
            setConfirmClear(false)
            focusEntry(0) }}>{t('history.clear')}</button>
        </Sheet>
      )}
    </div>
  )
}
