/** Rahmen der App: Team laden, Kopfzeile, Seiten, Bottom Sheet, Hinweise. */
import { Component, useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { BrowserRouter, Route, Routes, useLocation, useNavigate } from 'react-router'
import { Header } from '../components/Header'
import { useToast } from '../components/Toast'
import { ensureLocalTeam, requestPersistence, useCurrentTeam, useTeamData } from '../db/team'
import { useOnline } from '../lib/online'
import { syncStatus, useSync } from '../db/syncer'
import { AppContext } from './context'
import type { App, SheetRender } from './context'
import { KaderPage } from './pages/KaderPage'
import { ListPage } from './pages/ListPage'
import { MatchPage } from './pages/MatchPage'
import { JoinPage } from './pages/JoinPage'
import { StatsPage } from './pages/StatsPage'
import { ScoutListPage, ScoutPage } from './pages/ScoutPages'
import { TeamPage } from './pages/TeamPage'
import { ConfirmSheet, InfoSheet, SheetHost } from './sheets/Sheet'
import { UpdateBar } from './UpdateBar'

export default function AppRoot() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Shell />
      </BrowserRouter>
    </ErrorBoundary>
  )
}

function Shell() {
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    ensureLocalTeam().then(
      () => setReady(true),
      () => setFailed(true),
    )
    void requestPersistence()
  }, [])
  const current = useCurrentTeam()
  const team = ready ? current : null
  const data = useTeamData(team?.id)
  const toast = useToast()
  const [sheet, setSheet] = useState<SheetRender | null>(null)
  const closeSheet = useCallback(() => setSheet(null), [])
  const loc = useLocation()
  const nav = useNavigate()
  const online = useOnline()

  // wie route() im Prototyp: beim Seitenwechsel Sheet schließen und nach oben scrollen
  const [path, setPath] = useState(loc.pathname)
  if (path !== loc.pathname) {
    setPath(loc.pathname)
    setSheet(null)
  }
  useEffect(() => {
    scrollTo(0, 0)
  }, [loc.pathname])

  const app = useMemo<App | null>(() => {
    if (!team || !data) return null
    return {
      ctx: { teamId: team.id, teamName: team.name },
      team,
      data,
      toast: toast.show,
      openSheet: (r) => setSheet(() => r),
      closeSheet,
      confirm: (o) => setSheet(() => (close: () => void) => <ConfirmSheet {...o} onYes={() => void o.onYes()} close={close} />),
      info: (o) => setSheet(() => (close: () => void) => <InfoSheet {...o} close={close} />),
    }
  }, [team, data, toast.show, closeSheet])

  const sync = useSync(team, online)
  const status = failed ? 'Speicher fehlt' : !app ? 'Lädt …' : syncStatus(app.team, online, sync.phase, sync.pending)

  return (
    <>
      <Header status={status} onBack={loc.pathname === '/' ? undefined : () => nav(loc.pathname.startsWith('/scouting/') ? '/scouting' : '/')} />
      <main className="wrap">
        {failed ? (
          <div className="empty">
            <h2>Speicher nicht verfügbar</h2>
            <p className="mut" style={{ margin: 0, maxWidth: '38ch' }}>
              Dieser Browser erlaubt keine Daten auf dem Gerät (z. B. im privaten Modus). Öffne die App in einem normalen Fenster.
            </p>
          </div>
        ) : app ? (
          <AppContext.Provider value={app}>
            <Routes>
              <Route path="/" element={<ListPage />} />
              <Route path="/kader" element={<KaderPage />} />
              <Route path="/statistik" element={<StatsPage />} />
              <Route path="/spiel/:id" element={<MatchPage />} />
              <Route path="/scouting" element={<ScoutListPage />} />
              <Route path="/scouting/:id" element={<ScoutPage />} />
              <Route path="/team" element={<TeamPage />} />
              <Route path="/beitreten" element={<JoinPage />} />
              <Route path="*" element={<ListPage />} />
            </Routes>
            <SheetHost onClose={closeSheet}>{sheet ? sheet(closeSheet) : null}</SheetHost>
          </AppContext.Provider>
        ) : null}
      </main>
      <UpdateBar />
      {toast.node}
    </>
  )
}

/** Fängt unerwartete Fehler ab, damit nie eine leere Seite bleibt. */
class ErrorBoundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false }
  static getDerivedStateFromError() {
    return { error: true }
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <main className="wrap">
        <div className="empty">
          <h2>Da ist etwas schiefgelaufen</h2>
          <p className="mut" style={{ margin: 0, maxWidth: '38ch' }}>
            Deine Eingaben sind auf dem Gerät gespeichert. Lade die Seite neu, um weiterzumachen.
          </p>
          <button type="button" className="btn pri" onClick={() => location.reload()}>
            Neu laden
          </button>
        </div>
      </main>
    )
  }
}
