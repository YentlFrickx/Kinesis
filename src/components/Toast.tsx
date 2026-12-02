import { useT } from '../i18n'
import { dismissToast, holdToast, releaseToast, useToast } from '../store/toast'

/** Transient message with an optional Undo action; mounted once in App. It stays while hovered or focused. */
export function Toast() {
  const t = useT()
  const toast = useToast()
  // The live region stays mounted: screen readers ignore regions that appear together with their content.
  return (
    <div aria-live="polite">
      {toast && (
        <div className="toast" key={toast.id} onPointerEnter={holdToast} onPointerLeave={releaseToast} onFocus={holdToast} onBlur={releaseToast}>
          <span>{toast.message}</span>
          {toast.undo && (
            <button className="link" onClick={() => { toast.undo?.(); dismissToast() }}>{t('common.undo')}</button>
          )}
        </div>
      )}
    </div>
  )
}
