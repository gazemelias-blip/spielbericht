/** Spiel bearbeiten: Spieldaten, Abschnitt-Leiste, Abschnitt oder Übersicht (edHTML im Prototyp). */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Navigate, useLocation, useParams } from 'react-router'
import { isEmpty, perOf, score, teamName } from '../../domain/match'
import type { Match } from '../../domain/types'
import { fmtDate } from '../../domain/util'
import { ChangeField, TextField } from '../../components/Fields'
import { setMeta, setStructure } from '../../db/actions'
import { db, isDeleted } from '../../db/db'
import type { MetaKey } from '../../db/actions'
import { useApp } from '../context'
import { PeriodView } from '../match/PeriodView'
import { SummaryView } from '../match/SummaryView'

export function MatchPage() {
  const { id = '' } = useParams()
  const { data } = useApp()
  const m = data.matches.find((x) => x.id === id)
  // Ein gerade angelegtes Spiel kann eine Abfrage später ankommen – erst bei der DB nachsehen
  const exists = useLiveQuery(async () => {
    const r = await db.matches.get(id)
    return !!r && !isDeleted(r)
  }, [id])
  if (m) return <Editor key={m.id} m={m} />
  return exists === false ? <Navigate to="/" replace /> : null
}

function Editor({ m }: { m: Match }) {
  const { ctx } = useApp()
  const fresh = !!(useLocation().state as { fresh?: boolean } | null)?.fresh
  const [metaOpen, setMetaOpen] = useState(fresh)
  const [perSel, setPer] = useState(1)
  const [feldSel, setFeld] = useState(m.felder[0])
  const [tab, setTab] = useState<'per' | 'sum'>('per')
  const per = Math.min(perSel, m.abschnitte)
  const f = m.felder.includes(feldSel) ? feldSel : m.felder[0]
  const A = m.abschnitte
  const n = m.format
  const nav = useRef<HTMLElement>(null)
  const gegner = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (fresh) gegner.current?.focus()
  }, [fresh])

  // aktiven Abschnitt in die Mitte der Leiste scrollen
  useLayoutEffect(() => {
    const el = nav.current
    const on = el?.querySelector<HTMLElement>('.on')
    if (el && on) el.scrollLeft = on.offsetLeft - el.offsetLeft - el.clientWidth / 2 + on.clientWidth / 2
  }, [per, tab, f])

  const sub = [fmtDate(m.datum) || 'Datum fehlt', m.wettbewerb, `${n} gegen ${n}`, `${A} × ${m.dauer} Min.`].filter(Boolean).join(' · ')
  const meta = (k: MetaKey) => (v: string) => setMeta(ctx, m, k, v)

  return (
    <>
      <details className="meta" open={metaOpen} onToggle={(e) => setMetaOpen(e.currentTarget.open)}>
        <summary>
          <div>
            <b>
              {teamName(m)} – {m.gegner || 'Gegner'}
            </b>
            <span className="s">{sub}</span>
          </div>
          <span className="ed">Spieldaten</span>
        </summary>
        <div className="grid">
          <label className="f wide">
            Gegner
            <TextField ref={gegner} value={m.gegner} onCommit={meta('gegner')} placeholder="z. B. FC Bayern München" autoComplete="off" />
          </label>
          <label className="f">
            Datum
            <input type="date" value={m.datum} onChange={(e) => setMeta(ctx, m, 'datum', e.target.value)} />
          </label>
          <label className="f">
            Wettbewerb
            <TextField value={m.wettbewerb} onCommit={meta('wettbewerb')} placeholder="NLZ-Liga, Testspiel, Turnier …" />
          </label>
          <label className="f">
            Ort
            <TextField value={m.ort} onCommit={meta('ort')} placeholder="Heim / Auswärts / Platz" />
          </label>
          <label className="f">
            Mannschaft
            <TextField value={m.mannschaft} onCommit={meta('mannschaft')} placeholder="U13" />
          </label>
          <label className="f">
            Spielform
            <select value={n} onChange={(e) => setStructure(ctx, m, 'format', e.target.value)}>
              {[5, 7, 9, 11].map((x) => (
                <option key={x} value={x}>
                  {x} gegen {x}
                </option>
              ))}
            </select>
          </label>
          <label className="f">
            Abschnitte
            <select value={A} onChange={(e) => setStructure(ctx, m, 'abschnitte', e.target.value)}>
              {Array.from({ length: 10 }, (_, k) => (
                <option key={k + 1} value={k + 1}>
                  {k + 1}
                </option>
              ))}
            </select>
          </label>
          <label className="f">
            Minuten je Abschnitt
            <ChangeField type="number" inputMode="numeric" min={1} max={90} value={String(m.dauer)} onCommit={(v) => setStructure(ctx, m, 'dauer', v)} />
          </label>
          <label className="f">
            Teams / Felder
            <select value={m.felder.length} onChange={(e) => setStructure(ctx, m, 'felder', e.target.value)}>
              <option value={1}>Ein Team</option>
              <option value={2}>Team A + B</option>
            </select>
          </label>
        </div>
      </details>
      <div className="navrow">
        {m.felder.length > 1 && (
          <div className="seg" role="group" aria-label="Team">
            {m.felder.map((x) => (
              <button type="button" key={x} className={x === f ? 'on' : ''} aria-pressed={x === f} onClick={() => setFeld(x)}>
                {x}
              </button>
            ))}
          </div>
        )}
        <nav className="pnav" aria-label="Abschnitte" ref={nav}>
          {Array.from({ length: A }, (_, k) => {
            const p = perOf(m, f, k + 1)
            const s = score(p)
            const on = tab === 'per' && per === k + 1
            return (
              <button
                type="button"
                key={k}
                className={(on ? 'on' : '') + (p?.clk.run ? ' live' : '')}
                aria-current={on ? 'true' : undefined}
                aria-label={`Abschnitt ${k + 1} von ${A}${isEmpty(p) ? '' : `, ${s[0]}:${s[1]}`}`}
                onClick={() => {
                  setPer(k + 1)
                  setTab('per')
                }}
              >
                <b>
                  {k + 1}/{A}
                </b>
                <span>{isEmpty(p) ? '–' : s[0] + ':' + s[1]}</span>
              </button>
            )
          })}
          <button type="button" className={'sumb' + (tab === 'sum' ? ' on' : '')} aria-current={tab === 'sum' ? 'true' : undefined} onClick={() => setTab('sum')}>
            Übersicht
          </button>
        </nav>
      </div>
      {tab === 'sum' ? <SummaryView m={m} /> : <PeriodView m={m} at={{ feld: f, per }} />}
    </>
  )
}
