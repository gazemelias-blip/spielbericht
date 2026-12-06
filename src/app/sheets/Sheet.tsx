import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** Bottom Sheet wie im Prototyp (#sheet .panel). */
export function SheetHost({ children, onClose }: { children: ReactNode | null; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null)
  const open = children != null
  useEffect(() => {
    if (!open) return
    const prevFocus = document.activeElement as HTMLElement | null
    document.body.style.overflow = 'hidden'
    panel.current?.focus()
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', key)
    return () => {
      document.body.style.overflow = ''
      removeEventListener('keydown', key)
      prevFocus?.focus?.()
    }
  }, [open, onClose])
  return createPortal(
    <div className="sheet" hidden={!open}>
      <div className="scrim" onClick={onClose} />
      <div className="panel" role="dialog" aria-modal="true" tabIndex={-1} ref={panel}>
        {children}
      </div>
    </div>,
    document.body,
  )
}

export function Chip({
  on,
  alt,
  children,
  onClick,
  disabled,
  title,
}: {
  on?: boolean
  alt?: boolean
  children: ReactNode
  onClick: () => void
  disabled?: boolean
  title?: string
}) {
  return (
    <button type="button" className={'chip' + (on ? ' on' : '') + (alt ? ' alt' : '')} aria-pressed={on} onClick={onClick} disabled={disabled} title={title}>
      {children}
    </button>
  )
}

export function MinuteRow({ value, onChange, max }: { value: string; onChange: (v: string) => void; max: number }) {
  const step = (d: number) => {
    const v = value === '' || isNaN(+value) ? null : +value
    onChange(String(Math.min(max, Math.max(0, (v ?? (d > 0 ? 0 : 1)) + d))))
  }
  return (
    <>
      <div className="lbl">Minute im Abschnitt</div>
      <div className="minrow">
        <button type="button" onClick={() => step(-1)} aria-label="weniger">
          −
        </button>
        <input
          inputMode="numeric"
          value={value}
          placeholder="–"
          aria-label="Minute"
          onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, ''))}
        />
        <button type="button" onClick={() => step(1)} aria-label="mehr">
          +
        </button>
      </div>
    </>
  )
}

export function SheetButtons({ onDelete, onClose, onSave }: { onDelete?: () => void; onClose: () => void; onSave: () => void }) {
  return (
    <div className="sbtn">
      {onDelete && (
        <button type="button" className="btn danger" onClick={onDelete}>
          Löschen
        </button>
      )}
      <button type="button" className="btn" onClick={onClose}>
        Abbrechen
      </button>
      <button type="button" className="btn pri" onClick={onSave}>
        Speichern
      </button>
    </div>
  )
}

export function ConfirmSheet({ title, text, yes, onYes, close }: { title: string; text: string; yes?: string; onYes: () => void; close: () => void }) {
  return (
    <>
      <h2>{title}</h2>
      <p style={{ margin: 0 }}>{text}</p>
      <div className="sbtn">
        <button type="button" className="btn" onClick={close}>
          Abbrechen
        </button>
        <button
          type="button"
          className="btn pri"
          style={{ background: 'var(--red)', borderColor: 'var(--red)', color: '#fff' }}
          onClick={() => {
            close()
            onYes()
          }}
        >
          {yes || 'Löschen'}
        </button>
      </div>
    </>
  )
}

export function InfoSheet({ title, text, close }: { title: string; text: string; close: () => void }) {
  return (
    <>
      <h2>{title}</h2>
      <p style={{ margin: 0 }}>{text}</p>
      <div className="sbtn">
        <button type="button" className="btn pri" onClick={close}>
          OK
        </button>
      </div>
    </>
  )
}
