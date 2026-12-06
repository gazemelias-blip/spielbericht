/**
 * Service Worker: macht die App offline nutzbar. Gibt es eine neue Version, fragen wir,
 * statt mitten im Spiel neu zu laden.
 */
import { useRegisterSW } from 'virtual:pwa-register/react'

const HOUR = 60 * 60 * 1000

export function UpdateBar() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (reg) setInterval(() => void reg.update().catch(() => {}), HOUR)
    },
  })
  if (!needRefresh) return null
  return (
    <div className="upd" role="status">
      <span>Neue Version verfügbar</span>
      <button type="button" className="btn" onClick={() => setNeedRefresh(false)}>
        Später
      </button>
      <button type="button" className="btn pri" onClick={() => void updateServiceWorker(true)}>
        Neu laden
      </button>
    </div>
  )
}
