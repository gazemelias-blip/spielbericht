import { useRef, useState } from 'react'
import { Header } from './components/Header'
import { PitchSvg } from './components/PitchSvg'
import { useToast } from './components/Toast'
import { sampleMatch } from './demo/sample'
import { statsCSV, statsFileName } from './domain/csv'
import { norm } from './domain/match'
import { buildPDF, fileName } from './domain/pdf/report'
import { seasonData } from './domain/season'
import { saveFile } from './lib/download'
import type { SaveResult } from './lib/download'

const feedback = (what: string, r: SaveResult) =>
  r === 'cancelled' ? 'Export abgebrochen' : r === 'shared' ? `${what} übergeben` : `${what} gespeichert`

/** Vorschau Phase 1: Rechenkern und PDF sind portiert, die Eingabe folgt in Phase 2. */
export default function App() {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const running = useRef(false)

  async function run(what: 'PDF' | 'CSV') {
    if (running.current) return
    running.current = true
    setBusy(true)
    try {
      const m = sampleMatch()
      const r =
        what === 'PDF'
          ? await saveFile(fileName(m), buildPDF(m), 'application/pdf')
          : await saveFile(statsFileName('U13'), statsCSV(seasonData([norm(m)], 'U13')), 'text/csv;charset=utf-8')
      toast.show(feedback(what, r))
    } catch {
      toast.show(`${what} konnte nicht erstellt werden`)
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  return (
    <>
      <Header status="Vorschau" />
      <main className="wrap">
        <div className="lhead">
          <div>
            <h1>Spielberichte</h1>
            <div className="mut">Vorschau – die Eingabe von Spielen folgt im nächsten Schritt.</div>
          </div>
        </div>
        <div className="empty">
          <PitchSvg />
          <h2>PDF-Bogen und Statistik sind fertig</h2>
          <p className="mut" style={{ margin: 0, maxWidth: '38ch' }}>
            Lade das Beispielspiel herunter und vergleiche es mit eurem Papierbogen. Erstellt wird alles direkt auf dem
            Gerät, auch ohne Netz.
          </p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <button className="btn pri" onClick={() => run('PDF')} disabled={busy}>
              Beispiel-PDF herunterladen
            </button>
            <button className="btn" onClick={() => run('CSV')} disabled={busy}>
              Beispiel-CSV herunterladen
            </button>
          </div>
        </div>
      </main>
      {toast.node}
    </>
  )
}
