/**
 * "Zum Home-Bildschirm hinzufügen": Android/Chrome liefern ein Ereignis, mit dem wir den
 * Installieren-Dialog selbst öffnen können. iPhone/iPad (Safari) können das nicht – dort
 * zeigen wir eine kurze Anleitung.
 */
import { useEffect, useState } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

if (typeof window !== 'undefined') {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as BeforeInstallPromptEvent
    notify()
  })
  addEventListener('appinstalled', () => {
    deferred = null
    notify()
  })
}

export const isStandalone = (): boolean =>
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

const isIOS = (): boolean =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

const HIDE = 'sb-install-hidden'

export function useInstall() {
  const [, rerender] = useState(0)
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(HIDE) === '1'
    } catch {
      return false
    }
  })
  useEffect(() => {
    const l = () => rerender((x) => x + 1)
    listeners.add(l)
    return () => void listeners.delete(l)
  }, [])
  const standalone = isStandalone()
  return {
    /** Hinweis anzeigen? */
    show: !hidden && !standalone && (!!deferred || isIOS()),
    canPrompt: !!deferred,
    ios: isIOS(),
    async prompt() {
      const d = deferred
      if (!d) return
      deferred = null
      await d.prompt()
      notify()
    },
    hide() {
      setHidden(true)
      try {
        localStorage.setItem(HIDE, '1')
      } catch {
        // egal
      }
    },
  }
}
