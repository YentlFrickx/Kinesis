import { useEffect, useRef } from 'react'
import { useT } from '../i18n'
import { dismissToast, holdToast, releaseToast, useToast } from '../store/toast'

/** Transient message with an optional Undo action; mounted in App, and on the player's finish screen (which has no app shell). */
export function Toast() {
  const t = useT()
  const toast = useToast()
  useEffect(() => releaseToast, []) // leaving for the player while on the toast: it would never expire
  // Where the focus was before it came to the toast, to go back to: Undo removes the button that was used.
  const from = useRef<HTMLElement | null>(null)
  // The live region stays mounted: screen readers ignore regions that appear together with their content.
  return (
    <div aria-live="polite">
      {toast && (
        <div className="toast" key={toast.id}
          onFocus={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) from.current = e.relatedTarget as HTMLElement | null; holdToast() }}
          onBlur={releaseToast}
          // Mouse only: a tap also "enters", but never leaves.
          onPointerEnter={(e) => { if (e.pointerType === 'mouse') holdToast() }}
          onPointerLeave={(e) => { if (!e.currentTarget.contains(document.activeElement)) releaseToast() }}>
          <span>{toast.message}</span>
          {toast.undo && (
            <button className="link" onClick={() => { toast.undo?.(); dismissToast(); from.current?.focus({ preventScroll: true }) }}>{t('common.undo')}</button>
          )}
        </div>
      )}
    </div>
  )
}
