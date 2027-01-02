import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Figure } from '../animation/Figure'
import { Icon } from '../components/Icon'
import { Stepper } from '../components/Stepper'
import { Tips } from '../components/Tips'
import { sessionLabel, useLocalize, useT } from '../i18n'
import { EXERCISE_MAP, withGear } from '../data/exercises'
import { EQUIPMENT, LIMITS, MAX_NAME_LENGTH, MAX_NOTE_LENGTH, type Exercise, type Session, type SessionItem } from '../data/types'
import { describe, formatDuration } from '../lib/format'
import { dropIndex } from '../lib/dropIndex'
import { edgeScroll } from '../lib/edgeScroll'
import { focusNth } from '../lib/focusNth'
import { go } from '../lib/router'
import { buildSteps, estimateSeconds } from '../player/engine'
import { youllNeed } from '../store/equipment'
import { startSession } from '../store/run'
import { fillBlankName, getSession, updateSession, useSessions } from '../store/sessions'
import { showToast } from '../store/toast'
import { ExerciseBrowser } from './ExerciseBrowser'

export function Editor({ id }: { id: string }) {
  useSessions() // re-render on changes
  const t = useT()
  const lx = useLocalize()
  const session = getSession(id)
  const [picking, setPicking] = useState(false)
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set())
  const [dragging, setDragging] = useState<number | null>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const pickerHeading = useRef<HTMLHeadingElement>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const barRef = useRef<HTMLDivElement>(null)

  // The picker replaces the editor in place: open it at the top (not as far down as the Add button was), and come back
  // to that button, next to what was just added. Either way focus moves along instead of getting lost.
  const wasPicking = useRef(false)
  useEffect(() => {
    if (picking === wasPicking.current) return
    wasPicking.current = picking
    if (picking) window.scrollTo(0, 0)
    else addButton.current?.scrollIntoView({ block: 'center' })
    const target = picking ? pickerHeading.current : addButton.current
    target?.focus({ preventScroll: true })
  }, [picking])

  // Leaving with the browser's Back button removes the name field without a blur event.
  useEffect(() => () => fillBlankName(id), [id])

  if (!session) {
    return (
      <div>
        <p className="empty">{t('editor.notFound')}</p>
        <button className="btn" onClick={() => go('/')}>{t('common.back')}</button>
      </div>
    )
  }

  const inSeconds = (n: number) => t('unit.seconds', { n })
  const patch = (fn: (s: Session) => Session) => updateSession(id, fn)
  const setItem = (idx: number, p: Partial<SessionItem>) =>
    patch((s) => ({ ...s, items: s.items.map((it, i) => (i === idx ? { ...it, ...p } : it)) }))
  /** Moves the item at `from` to position `to`. */
  const moveTo = (from: number, to: number) =>
    patch((s) => {
      if (from === to || to < 0 || to >= s.items.length) return s
      const items = [...s.items]
      items.splice(to, 0, items.splice(from, 1)[0])
      return { ...s, items }
    })
  const remove = (idx: number, name: string) => {
    const removed = session.items[idx]
    patch((s) => ({ ...s, items: s.items.filter((_, i) => i !== idx) }))
    showToast(t('editor.removed', { name }), () =>
      patch((s) => {
        if (s.items.some((i) => i.id === removed.id)) return s
        const items = [...s.items]
        items.splice(Math.min(idx, items.length), 0, removed)
        return { ...s, items }
      }))
    focusNth(listRef.current, '.item-toggle', idx, addButton.current)
  }
  const duplicateItem = (idx: number) =>
    patch((s) => {
      const items = [...s.items]
      items.splice(idx + 1, 0, { ...items[idx], id: crypto.randomUUID() })
      return { ...s, items }
    })

  // Pointer drag (mouse, touch, pen) on the grip: the item follows the pointer by swapping live. The listeners are on the
  // window: swapping moves the grip in the document, which releases pointer capture, so on the grip itself a quick drag
  // lost the pointer and never saw it released (the next grip that was hovered then went on dragging).
  // Near the top of the window or the bar at the bottom the page scrolls along, to reach rows that are off screen.
  const onGripDown = (e: PointerEvent<HTMLButtonElement>, idx: number) => {
    if (e.button !== 0 || dragging !== null) return
    const { pointerId } = e
    const startY = e.clientY
    let at = idx
    let y = startY
    let moved = false // a grip that is already near an edge must not scroll the page when it is only pressed
    let frame = 0
    let last: number | null = null
    setDragging(at)
    const reorder = () => {
      if (!listRef.current) return
      const to = dropIndex(Array.from(listRef.current.children, (r) => r.getBoundingClientRect()), at, y)
      if (to === at) return
      moveTo(at, to)
      at = to
      setDragging(to)
    }
    const scroll = (now: number) => {
      if (!listRef.current) return // the editor was closed during the drag
      const speed = moved ? edgeScroll(y, 0, barRef.current?.getBoundingClientRect().top ?? window.innerHeight) : 0
      if (speed && last !== null) {
        // Whole pixels, at least one: browsers may round a smaller step down to nothing.
        window.scrollBy(0, Math.sign(speed) * Math.max(1, Math.round((Math.abs(speed) * Math.min(50, now - last)) / 1000)))
        reorder()
      }
      last = now
      frame = requestAnimationFrame(scroll)
    }
    frame = requestAnimationFrame(scroll)
    const move = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      y = ev.clientY
      moved ||= Math.abs(y - startY) > 8
      reorder()
    }
    const end = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      setDragging(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }
  // Keyboard on the grip: arrows move, Home/End jump; the new position is announced via the toast region.
  const onGripKey = (e: KeyboardEvent<HTMLButtonElement>, idx: number, name: string) => {
    const last = session.items.length - 1
    const to = e.key === 'ArrowUp' ? idx - 1 : e.key === 'ArrowDown' ? idx + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? last : null
    if (to === null) return
    e.preventDefault()
    const clamped = Math.min(last, Math.max(0, to))
    if (clamped === idx) return
    moveTo(idx, clamped)
    showToast(t('editor.moved', { name, pos: clamped + 1, total: last + 1 }))
    focusNth(listRef.current, '.grip', clamped)
  }
  const add = (e: Exercise) =>
    patch((s) => ({ ...s, items: [...s.items, { exerciseId: e.id, value: e.defaultValue, sets: e.defaultSets }] }))

  const keyOf = (it: SessionItem, idx: number) => it.id ?? String(idx)
  const toggle = (k: string) =>
    setCollapsed((c) => { const n = new Set(c); if (n.has(k)) n.delete(k); else n.add(k); return n })
  const allCollapsed = session.items.length > 0 && session.items.every((it, i) => collapsed.has(keyOf(it, i)))
  const toggleAll = () => setCollapsed(allCollapsed ? new Set() : new Set(session.items.map(keyOf)))

  const steps = buildSteps(session, (i) => EXERCISE_MAP.get(i))
  const need = youllNeed(session)
  const countOf = (exId: string) => session.items.filter((i) => i.exerciseId === exId).length

  if (picking) {
    return (
      <div>
        <div className="head-row">
          <h1 ref={pickerHeading} tabIndex={-1}>{t('editor.addExercises')}</h1>
          <button className="btn primary" onClick={() => setPicking(false)}>{t('common.done')}</button>
        </div>
        <ExerciseBrowser onAdd={add} addedCount={countOf} inSession={new Set(session.items.map((i) => i.exerciseId))} />
      </div>
    )
  }

  return (
    <div className="editor">
      <button className="link" onClick={() => go('/')}>{t('common.backToSessions')}</button>
      {/* The name is an input, so without this the page had no heading: no tab title and no focus target on navigation. */}
      <h1 className="sr-only">{sessionLabel(session.id, session.name)}</h1>
      <input className="name-input" value={sessionLabel(session.id, session.name)} maxLength={MAX_NAME_LENGTH} aria-label={t('editor.sessionName')}
        onChange={(e) => patch((s) => ({ ...s, name: e.target.value }))}
        // A blank name would leave an unlabeled row (and "Start " buttons) in the sessions list.
        onBlur={() => fillBlankName(id)} />
      {need && <p className="gear-note">{need}</p>}

      <div className="card rest-settings">
        <div>
          <span className="meta">{t('editor.restSets')}</span>
          <Stepper label={t('editor.restSetsAria')} value={session.defaultSetRestSec} min={LIMITS.rest.min} max={LIMITS.rest.max} step={5} format={inSeconds}
            onChange={(v) => patch((s) => ({ ...s, defaultSetRestSec: v }))} />
        </div>
        <div>
          <span className="meta">{t('editor.restExercises')}</span>
          <Stepper label={t('editor.restExercisesAria')} value={session.defaultTransitionSec} min={LIMITS.rest.min} max={LIMITS.rest.max} step={5} format={inSeconds}
            onChange={(v) => patch((s) => ({ ...s, defaultTransitionSec: v }))} />
        </div>
      </div>

      {session.items.length === 0 && <p className="empty">{t('editor.noExercises')}</p>}
      {session.items.length > 1 && (
        <button className="link tiny collapse-all" onClick={toggleAll}>{allCollapsed ? t('editor.expandAll') : t('editor.collapseAll')}</button>
      )}
      <ol className="items" ref={listRef}>
        {session.items.map((item, idx) => {
          const raw = EXERCISE_MAP.get(item.exerciseId)
          if (!raw) return null
          const ex = lx(withGear(raw, item.gear))
          const options = EQUIPMENT.filter((q) => raw.gearOptions?.[q])
          const k = keyOf(item, idx)
          const open = !collapsed.has(k)
          return (
            <li key={item.id ?? idx} className={`card item${dragging === idx ? ' dragging' : ''}${open ? '' : ' collapsed'}`}>
              <div className="item-head">
                <button className="item-toggle" aria-expanded={open} onClick={() => toggle(k)}>
                  <Figure frames={ex.animation} props={ex.props} gear={ex.gear} label={t('sessions.illustration', { name: ex.name })} className="thumb" />
                  <span className="ex-text">
                    <strong>{ex.name}</strong>
                    <span className="meta">{describe(ex.mode, item.value, item.sets, ex.perSide)}</span>
                  </span>
                  <span className="fold" aria-hidden="true"><Icon name="chev" size={18} /></span>
                </button>
                <button className="icon-btn grip" aria-label={t('editor.dragHandle', { name: ex.name })}
                  onPointerDown={(e) => onGripDown(e, idx)}
                  onKeyDown={(e) => onGripKey(e, idx, ex.name)}><Icon name="grip" size={20} /></button>
              </div>
              {open && <>
              <div className="item-controls">
                <div>
                  <span className="meta">{ex.mode === 'time' ? t('editor.seconds') : t('editor.reps')}</span>
                  <Stepper label={`${ex.name} ${ex.mode === 'time' ? t('editor.secondsAria') : t('editor.repsAria')}`} value={item.value} min={LIMITS[ex.mode].min} max={LIMITS[ex.mode].max}
                    step={ex.mode === 'time' ? 5 : 1} onChange={(v) => setItem(idx, { value: v })} />
                </div>
                <div>
                  <span className="meta">{t('editor.sets')}</span>
                  <Stepper label={`${ex.name} ${t('editor.setsAria')}`} value={item.sets} min={LIMITS.sets.min} max={LIMITS.sets.max} step={1} onChange={(v) => setItem(idx, { sets: v })} />
                </div>
                {idx < session.items.length - 1 && <div>
                  <span className="meta">{t('editor.restAfter')}</span>
                  <Stepper label={`${ex.name} ${t('editor.restAfterAria')}`} value={item.restAfterSec ?? session.defaultTransitionSec} min={LIMITS.rest.min} max={LIMITS.rest.max} step={5} format={inSeconds}
                    onChange={(v) => setItem(idx, { restAfterSec: v })} />
                  {item.restAfterSec !== undefined && (
                    <button className="link tiny" onClick={(e) => {
                      setItem(idx, { restAfterSec: undefined })
                      focusNth(e.currentTarget.parentElement, 'button:not(:disabled)', 0) // this link disappears: on to the stepper
                    }}>{t('common.reset')}</button>
                  )}
                </div>}
              </div>
              {options.length > 0 && (
                <div className="chips gear-pick" role="group" aria-label={`${ex.name} ${t('gear.label')}`}>
                  {[undefined, ...options].map((q) => (
                    <button key={q ?? 'none'} className={`chip${item.gear === q ? ' on' : ''}`} aria-pressed={item.gear === q}
                      onClick={() => setItem(idx, { gear: q })}>{q ? t(`equipment.${q}`) : t('gear.none')}</button>
                  ))}
                </div>
              )}
              <input className="item-note" value={item.note ?? ''} maxLength={MAX_NOTE_LENGTH} placeholder={t('editor.notePlaceholder')} aria-label={`${ex.name} ${t('editor.note')}`}
                onChange={(e) => setItem(idx, { note: e.target.value || undefined })} />
              <Tips exercise={ex} />
              <div className="item-actions">
                <button className="link tiny" aria-label={t('editor.duplicateAria', { name: ex.name })} onClick={() => duplicateItem(idx)}>{t('common.duplicate')}</button>
                <button className="link danger tiny" aria-label={t('editor.removeAria', { name: ex.name })} onClick={() => remove(idx, ex.name)}>{t('common.remove')}</button>
              </div>
              </>}
            </li>
          )
        })}
      </ol>

      <button className="btn wide" ref={addButton} onClick={() => setPicking(true)}>{t('editor.addButton')}</button>

      <div className="bar" ref={barRef}>
        <span className="meta">{t('dur.approx', { duration: formatDuration(estimateSeconds(steps)) })}</span>
        <button className="btn primary" disabled={steps.length === 0} onClick={() => startSession(id)}><Icon name="play" size={16} />{t('editor.start')}</button>
      </div>
    </div>
  )
}
