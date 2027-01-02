import { useT } from '../i18n'
import { go } from '../lib/router'
import { sessionsThisWeek } from '../lib/progress'
import { useToday } from '../lib/today'
import { MAX_GOAL, setGoal, useGoal } from '../store/goal'
import { useHistory } from '../store/history'
import { syncMilestones } from '../store/milestones'
import { Icon } from './Icon'

const R = 26
const C = 2 * Math.PI * R

/** A lower goal can already have been met in a past week: unlock that milestone now, not after the next workout. */
const changeGoal = (n: number) => { setGoal(n); syncMilestones() }

export function GoalRing({ editable = false }: { editable?: boolean }) {
  const t = useT()
  const now = useToday()
  const goal = useGoal()
  const done = sessionsThisWeek(useHistory(), now)
  const reached = done >= goal
  const body = (
    <>
      <svg viewBox="0 0 64 64" width="64" height="64" role="img" aria-label={t('goal.aria', { done, goal })}>
        <circle cx="32" cy="32" r={R} fill="none" stroke="var(--ring-bg)" strokeWidth="7" />
        <circle
          cx="32" cy="32" r={R} fill="none" stroke="var(--ring-fg)" strokeWidth="7" strokeLinecap="round"
          strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(1, done / goal))} transform="rotate(-90 32 32)"
        />
        {reached
          ? <path d="M40 26 29 37l-5-5" fill="none" stroke="var(--fg)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          : <text x="32" y="37" textAnchor="middle" fontSize="16" fontWeight="800" fill="var(--fg)">{`${done}/${goal}`}</text>}
      </svg>
      <div>
        <strong>{reached ? t('goal.reached') : t('goal.progress', { done, goal })}</strong>
        <div className="meta">
          {reached ? t('goal.reachedBody', { count: done }) : t('goal.toGo', { count: goal - done })}
        </div>
      </div>
    </>
  )

  if (!editable) {
    return <button className="goal-main link-reset" onClick={() => go('/history')}>{body}</button>
  }
  return (
    <div className="card goal">
      <div className="goal-main">{body}</div>
      <div className="goal-edit">
        <span className="meta">{t('goal.weekly')}</span>
        <button className="btn small" aria-label={t('goal.decrease')} disabled={goal <= 1} onClick={() => changeGoal(goal - 1)}><Icon name="minus" size={16} /></button>
        <strong aria-live="polite">{goal}</strong>
        <button className="btn small" aria-label={t('goal.increase')} disabled={goal >= MAX_GOAL} onClick={() => changeGoal(goal + 1)}><Icon name="plus" size={16} /></button>
      </div>
    </div>
  )
}
