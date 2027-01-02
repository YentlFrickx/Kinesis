import { useT } from '../i18n'
import { stepValue } from '../lib/stepper'
import { Icon } from './Icon'

/** A number with minus and plus buttons. `label` names the group and both buttons; `format` adds a unit to the value shown. */
export function Stepper({ label, value, min, max, step, format = String, onChange }: {
  label: string; value: number; min: number; max: number; step: number
  format?: (v: number) => string
  onChange: (v: number) => void
}) {
  const t = useT()
  const move = (direction: 1 | -1) => onChange(stepValue(value, direction, step, min, max))
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button className="btn small" onClick={() => move(-1)} disabled={value <= min} aria-label={t('editor.decrease', { label })}><Icon name="minus" size={16} /></button>
      {/* Live: the focus stays on the button, so without this a screen reader says nothing about the new value. */}
      <span className="stepper-val" aria-live="polite">{format(value)}</span>
      <button className="btn small" onClick={() => move(1)} disabled={value >= max} aria-label={t('editor.increase', { label })}><Icon name="plus" size={16} /></button>
    </div>
  )
}
