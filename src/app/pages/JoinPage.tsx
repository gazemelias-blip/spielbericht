/** Einstieg über einen Team-Link: /beitreten#<geheimer Teil>. */
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { joinTeam, remoteError } from '../../db/remote'
import { useApp } from '../context'

export function JoinPage() {
  const { toast } = useApp()
  const nav = useNavigate()
  // Geheimer Teil steht hinter "#": geht nie an einen Server und wird sofort aus der Adresse entfernt
  const [token] = useState(() => location.hash.slice(1))
  const [error, setError] = useState('')
  const started = useRef(false)

  async function run() {
    setError('')
    try {
      const t = await joinTeam(token)
      toast(t.role === 'leitung' ? `${t.name}: du kannst mitlesen` : `Willkommen im Team ${t.name}`)
      nav('/', { replace: true })
    } catch (e) {
      setError(remoteError(e))
    }
  }

  useEffect(() => {
    history.replaceState(history.state, '', location.pathname)
    if (started.current || !token) return
    started.current = true
    void run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!token) {
    return (
      <div className="empty">
        <h2>Link unvollständig</h2>
        <p className="mut" style={{ margin: 0, maxWidth: '36ch' }}>
          Öffne den Team-Link bitte genau so, wie du ihn bekommen hast.
        </p>
      </div>
    )
  }
  return (
    <div className="empty">
      <h2>{error ? 'Beitreten nicht möglich' : 'Team wird verbunden …'}</h2>
      {error && (
        <>
          <p className="mut" style={{ margin: 0, maxWidth: '36ch' }}>
            {error}
          </p>
          <button type="button" className="btn pri" onClick={() => void run()}>
            Nochmal versuchen
          </button>
        </>
      )}
    </div>
  )
}
