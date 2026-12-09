/** Scouting: Spieler auf Turnieren/Leistungsvergleichen schnell erfassen und als Kurzbericht exportieren. */
import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { TextArea, TextField } from '../../components/Fields'
import { createScout, deleteScout, setScout, setScoutPos, setScoutRating } from '../../db/actions'
import type { ScoutField } from '../../db/actions'
import { db, isDeleted } from '../../db/db'
import { buildScoutPDF } from '../../domain/pdf/scout'
import { avg, empfText, EMPFEHLUNGEN, fmtAvg, FUESSE, KRITERIEN, posText, POSITIONEN, scoutFileName, scoutsCSV, scoutsFileName, scoutTitle, STUFEN } from '../../domain/scout'
import type { Scout } from '../../domain/scout'
import { fmtDate } from '../../domain/util'
import { saveFile } from '../../lib/download'
import { useApp } from '../context'

const HINWEIS = 'Bitte nur Vorname oder Kürzel, Verein und Rückennummer notieren – keine Fotos, Geburtsdaten oder Kontaktdaten.'

type Filter = '' | 'A' | 'B' | 'C' | 'offen'
const memo: { filter: Filter } = { filter: '' }

export function ScoutListPage() {
  const { ctx, data, toast } = useApp()
  const nav = useNavigate()
  const [filter, setFilterState] = useState<Filter>(memo.filter)
  const [q, setQ] = useState('')
  const setFilter = (f: Filter) => {
    memo.filter = f
    setFilterState(f)
  }
  const all = data.scouts
  const needle = q.trim().toLowerCase()
  const list = all.filter(
    (s) =>
      (!filter || (filter === 'offen' ? !s.empf : s.empf === filter)) &&
      (!needle || [s.name, s.nr, s.verein, s.event, s.ort].join(' ').toLowerCase().includes(needle)),
  )

  // nach Veranstaltung + Datum gruppieren (Liste ist schon nach Datum sortiert)
  const groups: { key: string; title: string; items: Scout[] }[] = []
  for (const s of list) {
    const key = s.datum + '|' + s.event
    const g = groups.at(-1)
    if (g && g.key === key) g.items.push(s)
    else groups.push({ key, title: [s.event || 'Ohne Veranstaltung', fmtDate(s.datum)].filter(Boolean).join(' · '), items: [s] })
  }

  async function neu() {
    const id = await createScout(ctx, all[0])
    nav('/scouting/' + id, { state: { fresh: true } })
  }

  async function csv() {
    try {
      const r = await saveFile(scoutsFileName(), scoutsCSV(list), 'text/csv;charset=utf-8')
      toast(r === 'cancelled' ? 'Export abgebrochen' : r === 'shared' ? 'CSV übergeben' : 'CSV gespeichert')
    } catch {
      toast('CSV konnte nicht gespeichert werden')
    }
  }

  const chips: [Filter, string][] = [['', 'Alle'], ...EMPFEHLUNGEN.map((e): [Filter, string] => [e.k, e.t]), ['offen', 'Offen']]

  return (
    <>
      <div className="lhead">
        <div>
          <h1>Scouting</h1>
          <div className="mut">{all.length ? all.length + (all.length === 1 ? ' Bericht' : ' Berichte') : 'Noch keine Berichte'}</div>
        </div>
        <div className="row">
          {list.length > 0 && (
            <button type="button" className="btn" onClick={csv}>
              Als CSV exportieren
            </button>
          )}
          <button type="button" className="btn pri" onClick={neu}>
            + Spieler sichten
          </button>
        </div>
      </div>
      {all.length > 0 ? (
        <>
          <div className="fchips" role="group" aria-label="Empfehlung">
            {chips.map(([k, t]) => (
              <button key={k || 'alle'} type="button" className={filter === k ? 'on' : ''} aria-pressed={filter === k} onClick={() => setFilter(k)}>
                {t}
              </button>
            ))}
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Suchen" aria-label="Berichte durchsuchen" />
          </div>
          {groups.length ? (
            groups.map((g) => (
              <section key={g.key} className="sgroup">
                <h2>{g.title}</h2>
                <ul className="mlist">
                  {g.items.map((s) => (
                    <li key={s.id}>
                      <button type="button" className="mcard" onClick={() => nav('/scouting/' + s.id)}>
                        <b>{scoutTitle(s)}</b>
                        <span className="md">{[s.verein || 'Verein fehlt', posText(s), s.ak].filter(Boolean).join(' · ')}</span>
                        <span className="res">
                          <span className="rs">Ø {fmtAvg(avg(s))}</span>
                          <span className={'emp emp' + (s.empf || '0')}>{empfText(s.empf) || 'offen'}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          ) : (
            <div className="none">Keine Berichte für diesen Filter.</div>
          )}
        </>
      ) : (
        <div className="none">
          Auf Turnieren oder Leistungsvergleichen: Tippe auf „+ Spieler sichten“, notiere Rückennummer und Verein und bewerte kurz Technik, Spielintelligenz,
          Persönlichkeit und Schnelligkeit. Daraus entsteht ein kleiner Bericht als PDF.
        </div>
      )}
      <p className="mut small">{HINWEIS}</p>
    </>
  )
}

export function ScoutPage() {
  const { id = '' } = useParams()
  const { data } = useApp()
  const s = data.scouts.find((x) => x.id === id)
  const exists = useLiveQuery(async () => {
    const r = await db.scouts.get(id)
    return !!r && !isDeleted(r)
  }, [id])
  if (s) return <ScoutEditor key={s.id} s={s} />
  return exists === false ? <Navigate to="/scouting" replace /> : null
}

function ScoutEditor({ s }: { s: Scout }) {
  const { ctx, team, toast, confirm } = useApp()
  const nav = useNavigate()
  const fresh = !!(useLocation().state as { fresh?: boolean } | null)?.fresh
  // erster Spieler des Tages: Veranstaltung ausfüllen; danach direkt mit der Rückennummer weiter
  const [askEvent] = useState(fresh && !s.event)
  const [metaOpen, setMetaOpen] = useState(askEvent)
  const eventRef = useRef<HTMLInputElement>(null)
  const nrRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (fresh) (askEvent ? eventRef : nrRef).current?.focus()
  }, [fresh, askEvent])

  const set = (k: ScoutField) => (v: string) => setScout(ctx, s.id, k, v)
  const a = avg(s)

  async function pdf() {
    try {
      const r = await saveFile(scoutFileName(s), buildScoutPDF(s, team.name), 'application/pdf')
      toast(r === 'cancelled' ? 'Export abgebrochen' : r === 'shared' ? 'PDF übergeben' : 'PDF gespeichert')
    } catch {
      toast('PDF konnte nicht gespeichert werden')
    }
  }

  async function next() {
    const id = await createScout(ctx, s)
    nav('/scouting/' + id, { state: { fresh: true }, replace: true })
  }

  return (
    <>
      <details className="meta" open={metaOpen} onToggle={(e) => setMetaOpen(e.currentTarget.open)}>
        <summary>
          <div>
            <b>{s.event || 'Veranstaltung'}</b>
            <span className="s">{[fmtDate(s.datum) || 'Datum fehlt', s.ort, s.ak].filter(Boolean).join(' · ')}</span>
          </div>
          <span className="ed">Veranstaltung</span>
        </summary>
        <div className="grid">
          <label className="f wide">
            Veranstaltung
            <TextField ref={eventRef} value={s.event} onCommit={set('event')} placeholder="z. B. Hallenturnier, Leistungsvergleich" autoComplete="off" />
          </label>
          <label className="f">
            Datum
            <TextField type="date" value={s.datum} onCommit={set('datum')} />
          </label>
          <label className="f">
            Ort
            <TextField value={s.ort} onCommit={set('ort')} autoComplete="off" />
          </label>
          <label className="f">
            Altersklasse
            <TextField value={s.ak} onCommit={set('ak')} placeholder="z. B. U13" autoComplete="off" />
          </label>
        </div>
      </details>

      <section className="scard">
        <h2>Spieler</h2>
        <div className="sgrid">
          <label className="f">
            Rückennummer
            <TextField ref={nrRef} value={s.nr} onCommit={set('nr')} inputMode="numeric" maxLength={3} autoComplete="off" />
          </label>
          <label className="f">
            Vorname / Kürzel
            <TextField value={s.name} onCommit={set('name')} maxLength={30} autoComplete="off" />
          </label>
          <label className="f">
            Verein
            <TextField value={s.verein} onCommit={set('verein')} maxLength={60} autoComplete="off" />
          </label>
          <label className="f">
            Gesehen gegen
            <TextField value={s.gegner} onCommit={set('gegner')} maxLength={60} autoComplete="off" />
          </label>
        </div>
        <div className="lbl">Position</div>
        <div className="chips" role="group" aria-label="Position">
          {POSITIONEN.map((p) => {
            const on = s.pos.includes(p)
            return (
              <button key={p} type="button" className={'chip' + (on ? ' on' : '')} aria-pressed={on} onClick={() => setScoutPos(ctx, s.id, p, !on)}>
                {p}
              </button>
            )
          })}
        </div>
        <div className="lbl">Starker Fuß</div>
        <div className="chips" role="group" aria-label="Starker Fuß">
          {FUESSE.map((f) => (
            <button key={f} type="button" className={'chip' + (s.fuss === f ? ' on' : '')} aria-pressed={s.fuss === f} onClick={() => setScout(ctx, s.id, 'fuss', s.fuss === f ? '' : f)}>
              {f}
            </button>
          ))}
        </div>
      </section>

      <section className="scard">
        <h2>
          Bewertung <span className="mut">Ø {fmtAvg(a)}</span>
        </h2>
        {KRITERIEN.map((c) => {
          const v = s.r[c.k]
          return (
            <div key={c.k} className="crit">
              <div>
                <b>{c.t}</b>
                <span className="mut">{c.h}</span>
              </div>
              <div className="rate" role="group" aria-label={c.t}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={n <= v ? 'on' : ''}
                    aria-pressed={n === v}
                    aria-label={`${c.t}: ${n} – ${STUFEN[n - 1]}`}
                    onClick={() => setScoutRating(ctx, s.id, c.k, n === v ? 0 : n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <span className="stufe">{v ? STUFEN[v - 1] : '–'}</span>
            </div>
          )
        })}
      </section>

      <section className="scard">
        <h2>Empfehlung</h2>
        <div className="emps" role="group" aria-label="Empfehlung">
          {EMPFEHLUNGEN.map((e) => (
            <button key={e.k} type="button" className={'emp emp' + e.k + (s.empf === e.k ? ' on' : '')} aria-pressed={s.empf === e.k} onClick={() => setScout(ctx, s.id, 'empf', s.empf === e.k ? '' : e.k)}>
              <b>{e.t}</b>
              <small>{e.h}</small>
            </button>
          ))}
        </div>
      </section>

      <section className="scard">
        <label className="f">
          Stärken
          <TextArea value={s.staerken} onCommit={set('staerken')} maxLength={2000} placeholder="z. B. schneller Antritt, sicher am Ball unter Druck" />
        </label>
        <label className="f">
          Entwicklungsfelder
          <TextArea value={s.schwaechen} onCommit={set('schwaechen')} maxLength={2000} placeholder="z. B. schwacher linker Fuß, Zweikampfverhalten" />
        </label>
        <label className="f">
          Notizen
          <TextArea value={s.notiz} onCommit={set('notiz')} maxLength={2000} placeholder="Weitere Beobachtungen" />
        </label>
        <p className="mut small">{HINWEIS}</p>
      </section>

      <div className="row sact">
        <button type="button" className="btn pri" onClick={next}>
          + Nächster Spieler
        </button>
        <button type="button" className="btn" onClick={pdf}>
          PDF-Bericht
        </button>
        <button
          type="button"
          className="btn danger"
          onClick={() =>
            confirm({
              title: 'Bericht löschen?',
              text: `Der Scouting-Bericht zu ${scoutTitle(s)} wird gelöscht. Das lässt sich nicht rückgängig machen.`,
              yes: 'Löschen',
              onYes: async () => {
                await deleteScout(ctx, s.id)
                nav('/scouting', { replace: true })
              },
            })
          }
        >
          Löschen
        </button>
      </div>
    </>
  )
}
