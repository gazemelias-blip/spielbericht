/**
 * Eingabefelder, die beim Tippen sofort lokal reagieren und erst nach kurzer Pause
 * (oder beim Verlassen) speichern. So entsteht nicht bei jedem Buchstaben eine Änderung.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { InputHTMLAttributes, Ref, TextareaHTMLAttributes } from 'react'

const DELAY = 500

function useCommitted(value: string, onCommit: (v: string) => void) {
  const [local, setLocal] = useState(value)
  const dirty = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const commitRef = useRef(onCommit)
  const localRef = useRef(local)
  useLayoutEffect(() => {
    commitRef.current = onCommit
    localRef.current = local
  })

  // Wert von außen übernehmen (z. B. Änderung vom Co-Trainer), solange hier nicht getippt wird
  useEffect(() => {
    if (!dirty.current) setLocal(value)
  }, [value])

  const flush = () => {
    clearTimeout(timer.current)
    if (dirty.current) {
      dirty.current = false
      commitRef.current(localRef.current)
    }
  }
  useEffect(() => () => flush(), []) // beim Verlassen der Seite speichern

  const change = (v: string) => {
    setLocal(v)
    dirty.current = true
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, DELAY)
  }
  return { local, change, flush }
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: string
  onCommit: (v: string) => void
  ref?: Ref<HTMLInputElement>
}

export function TextField({ value, onCommit, onBlur, ...rest }: InputProps) {
  const { local, change, flush } = useCommitted(value, onCommit)
  return (
    <input
      {...rest}
      value={local}
      onChange={(e) => change(e.target.value)}
      onBlur={(e) => {
        flush()
        onBlur?.(e)
      }}
    />
  )
}

type AreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> & {
  value: string
  onCommit: (v: string) => void
}

export function TextArea({ value, onCommit, onBlur, ...rest }: AreaProps) {
  const { local, change, flush } = useCommitted(value, onCommit)
  return (
    <textarea
      {...rest}
      value={local}
      onChange={(e) => change(e.target.value)}
      onBlur={(e) => {
        flush()
        onBlur?.(e)
      }}
    />
  )
}

/**
 * Feld, das erst bei "change" (Enter oder Verlassen) übernimmt – wie die Formations- und
 * Minutenfelder im Prototyp. Zeigt nach außen geänderte Werte an.
 */
export function ChangeField({
  value,
  onCommit,
  ...rest
}: Omit<InputProps, 'onCommit'> & { onCommit: (v: string) => unknown }) {
  const [local, setLocal] = useState(value)
  const [prev, setPrev] = useState(value)
  if (value !== prev) {
    // Wert wurde von außen geändert
    setPrev(value)
    setLocal(value)
  }
  return (
    <input
      {...rest}
      value={local}
      onChange={(e) => setLocal(e.target.value)}
      onBlur={() => {
        // onCommit kann false zurückgeben, um die Eingabe abzulehnen (dann alter Wert)
        if (local !== value && onCommit(local) === false) setLocal(value)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
      }}
    />
  )
}
