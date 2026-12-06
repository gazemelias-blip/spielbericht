import { useCallback, useEffect, useRef, useState } from 'react'

/** Kurze Rückmeldung unten am Bildschirm (wie toast() im Prototyp). */
export function useToast() {
  const [text, setText] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const show = useCallback((t: string) => {
    setText(t)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setText(null), 2600)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  const node = (
    <div className="toast" role="status" aria-live="polite" hidden={!text}>
      {text}
    </div>
  )
  return { show, node }
}
