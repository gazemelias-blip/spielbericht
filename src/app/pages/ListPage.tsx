/** Startseite: alle Spiele (listHTML im Prototyp). */
import { useNavigate } from 'react-router'
import { total, usedF } from '../../domain/match'
import type { FeldId, Match } from '../../domain/types'
import { fmtDate } from '../../domain/util'
import { PitchSvg } from '../../components/PitchSvg'
import { createMatch } from '../../db/actions'
import { useInstall } from '../../lib/install'
import { useApp } from '../context'

function ResChip({ m, f }: { m: Match; f: FeldId }) {
  const [a, b] = total(m, f)
  const c = a > b ? 'w' : a < b ? 'l' : ''
  return (
    <span className={'rs ' + c}>
      {usedF(m).length > 1 && <i>{f}</i>}
      {a}:{b}
    </span>
  )
}

export function ListPage() {
  const { ctx, data, team } = useApp()
  const nav = useNavigate()
  const ms = data.matches
  const n = data.roster.active.length

  async function neu() {
    const id = await createMatch(ctx, ms, data.roster.active)
    nav('/spiel/' + id, { state: { fresh: true } })
  }

  return (
    <>
      <div className="lhead">
        <div>
          <h1>Spielberichte</h1>
          <div className="mut">
            {ms.length ? ms.length + (ms.length === 1 ? ' Spiel' : ' Spiele') : 'Noch keine Spiele'} · {n} Spieler im Kader
          </div>
        </div>
        <div className="row">
          <button type="button" className="btn" onClick={() => nav('/kader')}>
            Kader
          </button>
          <button type="button" className="btn" onClick={() => nav('/statistik')}>
            Statistik
          </button>
          <button type="button" className="btn" onClick={() => nav('/scouting')}>
            Scouting
          </button>
          <button type="button" className="btn" onClick={() => nav('/team')}>
            Team
          </button>
          <button type="button" className="btn pri" onClick={neu}>
            + Neues Spiel
          </button>
        </div>
      </div>
      {team.role === 'leitung' && <div className="ro">Du hast hier nur Leserechte. Änderungen bleiben auf diesem Gerät.</div>}
      <InstallHint />
      {ms.length ? (
        <ul className="mlist">
          {ms.map((m) => (
            <li key={m.id}>
              <button type="button" className="mcard" onClick={() => nav('/spiel/' + m.id)}>
                <b>{m.gegner || 'Gegner fehlt'}</b>
                <span className="md">
                  {fmtDate(m.datum) || 'Datum fehlt'}
                  {m.wettbewerb ? ' · ' + m.wettbewerb : ''}
                  {m.mannschaft ? ' · ' + m.mannschaft : ''}
                </span>
                <span className="res">
                  {usedF(m).map((f) => (
                    <ResChip key={f} m={m} f={f} />
                  ))}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty">
          <PitchSvg />
          <h2>Noch kein Spiel eingetragen</h2>
          <p className="mut" style={{ margin: 0, maxWidth: '34ch' }}>
            Leg zuerst deinen Kader an, dann ein Spiel. Aufstellung, Tore und Wechsel trägst du per Antippen ein.
          </p>
          <button type="button" className="btn pri" onClick={neu}>
            + Neues Spiel
          </button>
        </div>
      )}
    </>
  )
}

function InstallHint() {
  const inst = useInstall()
  if (!inst.show) return null
  return (
    <div className="ro inst">
      <div>
        <b>Als App installieren</b>
        <span>
          {inst.canPrompt
            ? 'Mit einem Tipp auf den Home-Bildschirm – startet dann wie eine App und funktioniert auch ohne Netz.'
            : 'In Safari unten auf „Teilen“ tippen, dann „Zum Home-Bildschirm“. Danach startet der Spielbericht wie eine App, auch ohne Netz.'}
        </span>
      </div>
      <div className="row">
        {inst.canPrompt && (
          <button type="button" className="btn pri" onClick={() => inst.prompt()}>
            Installieren
          </button>
        )}
        <button type="button" className="btn" onClick={inst.hide}>
          Ausblenden
        </button>
      </div>
    </div>
  )
}
