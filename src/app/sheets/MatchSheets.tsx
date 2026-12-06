/**
 * Sheets im Spiel: Tor, Wechsel, Position, Spielkader – 1:1 nach renderSheet()/sheetAct() im Prototyp.
 * Die Sheets lesen das Spiel immer frisch aus dem Kontext, damit Änderungen anderer sofort sichtbar sind.
 */
import { useState } from 'react'
import { ART_TH, ART_US } from '../../domain/constants'
import { newPer, perOf, playTime, sim } from '../../domain/match'
import type { Match, PlayerRef } from '../../domain/types'
import { addToSquad, assignSlot, clearSlot, deleteEvent, saveGoal, saveSub, toggleSquad } from '../../db/actions'
import type { At } from '../../db/actions'
import { useApp } from '../context'
import { Chip, MinuteRow, SheetButtons } from './Sheet'

function useMatch(id: string): Match | undefined {
  return useApp().data.matches.find((m) => m.id === id)
}

const uniq = <T,>(a: T[]) => [...new Set(a)]

/* ---------- Tor ---------- */

export interface GoalDraft {
  id?: string
  us: boolean
  min: string
  sc?: string
  as?: string
  art?: string
  opp?: string
}

export function GoalSheet({ matchId, at, init, close }: { matchId: string; at: At; init: GoalDraft; close: () => void }) {
  const { ctx, data, toast } = useApp()
  const m = useMatch(matchId)
  const [d, setD] = useState<GoalDraft>(init)
  if (!m) return null
  const L = data.roster.label
  const p = perOf(m, at.feld, at.per) || newPer(m)
  const on = uniq([...p.lu, ...p.subs.map((s) => s.in)].filter(Boolean))
  const pool = on.length ? on : m.squads[at.feld]
  const toggle = (k: 'sc' | 'as' | 'art', v: string) => setD({ ...d, [k]: d[k] === v ? '' : v })

  async function save() {
    const id = await saveGoal(ctx, m!, at, { id: d.id, min: d.min, us: d.us, sc: d.sc || '', as: d.as || '', art: d.art || '', opp: d.opp || '' })
    void id
    close()
    toast(d.us ? 'Tor eingetragen' : 'Gegentor eingetragen')
  }
  async function del() {
    if (d.id) await deleteEvent(ctx, d.id)
    close()
    toast('Gelöscht')
  }

  return (
    <>
      <h2>{d.id ? 'Tor bearbeiten' : 'Tor eintragen'}</h2>
      <div className="seg" style={{ alignSelf: 'start' }}>
        <button type="button" className={d.us ? 'on' : ''} onClick={() => setD({ ...d, us: true, art: '' })}>
          Tor für uns
        </button>
        <button type="button" className={d.us ? '' : 'on'} onClick={() => setD({ ...d, us: false, art: '' })}>
          Gegentor
        </button>
      </div>
      <MinuteRow value={d.min} max={m.dauer + 15} onChange={(min) => setD({ ...d, min })} />
      {d.us ? (
        <>
          <div className="lbl">Torschütze</div>
          <div className="chips" role="group" aria-label="Torschütze">
            {pool.map((x) => (
              <Chip key={x} on={d.sc === x} onClick={() => toggle('sc', x)}>
                {L(x)}
              </Chip>
            ))}
          </div>
          <div className="lbl">Vorlage</div>
          <div className="chips" role="group" aria-label="Vorlage">
            {pool
              .filter((x) => x !== d.sc)
              .map((x) => (
                <Chip key={x} on={d.as === x} onClick={() => toggle('as', x)}>
                  {L(x)}
                </Chip>
              ))}
          </div>
          <div className="lbl">Entstehung</div>
          <div className="chips" role="group" aria-label="Entstehung">
            {ART_US.map((x) => (
              <Chip key={x} on={d.art === x} onClick={() => toggle('art', x)}>
                {x}
              </Chip>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="lbl">Entstehung</div>
          <div className="chips" role="group" aria-label="Entstehung">
            {ART_TH.map((x) => (
              <Chip key={x} on={d.art === x} onClick={() => toggle('art', x)}>
                {x}
              </Chip>
            ))}
          </div>
          <div className="lbl">Torschütze Gegner (optional)</div>
          <input value={d.opp || ''} onChange={(e) => setD({ ...d, opp: e.target.value })} placeholder="z. B. Nr. 9" autoComplete="off" aria-label="Torschütze Gegner" />
        </>
      )}
      <SheetButtons onDelete={d.id ? del : undefined} onClose={close} onSave={save} />
    </>
  )
}

/* ---------- Wechsel ---------- */

export interface SubDraft {
  id?: string
  min: string
  out?: string
  in?: string
}

export function SubSheet({ matchId, at, init, close }: { matchId: string; at: At; init: SubDraft; close: () => void }) {
  const { ctx, data, toast } = useApp()
  const m = useMatch(matchId)
  const [d, setD] = useState<SubDraft>(init)
  const [guest, setGuest] = useState('')
  if (!m) return null
  const { label: L, refFor, active } = data.roster
  const p = perOf(m, at.feld, at.per) || newPer(m)
  const { cur } = sim(m, { ...p, subs: p.subs.filter((s) => s.id !== d.id) })
  const pm = Object.fromEntries(playTime(m, L).map((r) => [r.n, r.min]))
  const lbm = (x: string) => `${L(x)} · ${Math.round(pm[x] || 0)}'`
  const onf = cur.filter(Boolean)
  const bench = m.squads[at.feld].filter((x) => !cur.includes(x))
  const rest = active.map((x) => x.id).filter((x) => !cur.includes(x) && !bench.includes(x))
  if (d.out && !onf.includes(d.out)) onf.push(d.out)

  async function save() {
    const inn: PlayerRef = guest.trim() ? refFor(guest) : d.in || ''
    if (!d.out) {
      toast('Bitte wählen, wer rausgeht')
      return
    }
    await saveSub(ctx, m!, at, { id: d.id, min: d.min, out: d.out, in: inn })
    close()
    toast('Wechsel eingetragen')
  }
  async function del() {
    if (d.id) await deleteEvent(ctx, d.id)
    close()
    toast('Gelöscht')
  }

  return (
    <>
      <h2>{d.id ? 'Wechsel bearbeiten' : 'Wechsel'}</h2>
      <div className="lbl">Raus</div>
      <div className="chips" role="group" aria-label="Raus">
        {onf.length ? (
          onf.map((x) => (
            <Chip key={x} on={d.out === x} onClick={() => setD({ ...d, out: d.out === x ? '' : x })}>
              {lbm(x)}
            </Chip>
          ))
        ) : (
          <span className="mut">Erst eine Aufstellung eintragen.</span>
        )}
      </div>
      <MinuteRow value={d.min} max={m.dauer + 15} onChange={(min) => setD({ ...d, min })} />
      <div className="lbl">Rein</div>
      <div className="chips" role="group" aria-label="Rein">
        {bench.map((x) => (
          <Chip key={x} on={d.in === x && !guest} onClick={() => (setD({ ...d, in: x }), setGuest(''))}>
            {lbm(x)}
          </Chip>
        ))}
        {rest.map((x) => (
          <Chip key={x} alt on={d.in === x && !guest} onClick={() => (setD({ ...d, in: x }), setGuest(''))}>
            {L(x)}
          </Chip>
        ))}
        <Chip alt on={d.in === '' && !guest} onClick={() => (setD({ ...d, in: '' }), setGuest(''))}>
          niemand
        </Chip>
      </div>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <input placeholder="Gastspieler eintippen" autoComplete="off" aria-label="Gastspieler" value={guest} onChange={(e) => setGuest(e.target.value)} />
      </div>
      <SheetButtons onDelete={d.id ? del : undefined} onClose={close} onSave={save} />
    </>
  )
}

/* ---------- Position ---------- */

export function SlotSheet({ matchId, at, i, close }: { matchId: string; at: At; i: number; close: () => void }) {
  const { ctx, data } = useApp()
  const m = useMatch(matchId)
  const [guest, setGuest] = useState('')
  if (!m) return null
  const { label: L, refFor, active } = data.roster
  const p = perOf(m, at.feld, at.per) || newPer(m)
  const cur = p.lu[i]
  const bench = m.squads[at.feld].filter((x) => !p.lu.includes(x))
  const onf = p.lu.filter((x, j) => x && j !== i)
  const rest = active.map((x) => x.id).filter((x) => !p.lu.includes(x) && !bench.includes(x))
  const pick = async (ref: PlayerRef) => {
    await assignSlot(ctx, m, at, i, ref)
    close()
  }
  return (
    <>
      <h2>
        {i === 0 ? 'Torwart' : 'Position'}
        {cur ? ': ' + L(cur) : ''}
      </h2>
      {bench.length > 0 && (
        <>
          <div className="lbl">Bank</div>
          <div className="chips">
            {bench.map((x) => (
              <Chip key={x} onClick={() => pick(x)}>
                {L(x)}
              </Chip>
            ))}
          </div>
        </>
      )}
      {onf.length > 0 && (
        <>
          <div className="lbl">Auf dem Platz – tauschen</div>
          <div className="chips">
            {onf.map((x) => (
              <Chip key={x} alt onClick={() => pick(x)}>
                {L(x)}
              </Chip>
            ))}
          </div>
        </>
      )}
      {rest.length > 0 && (
        <>
          <div className="lbl">Weitere aus dem Kader</div>
          <div className="chips">
            {rest.map((x) => (
              <Chip key={x} alt onClick={() => pick(x)}>
                {L(x)}
              </Chip>
            ))}
          </div>
        </>
      )}
      {!bench.length && !rest.length && !onf.length && (
        <p className="mut" style={{ margin: 0 }}>
          Dein Kader ist noch leer. Tipp einen Namen ein oder lege den Kader an.
        </p>
      )}
      <div className="lbl">Gastspieler / neuer Name</div>
      <form
        className="row"
        style={{ flexWrap: 'nowrap' }}
        onSubmit={(e) => {
          e.preventDefault()
          if (guest.trim()) pick(refFor(guest))
        }}
      >
        <input placeholder="Name eintippen" autoComplete="off" aria-label="Name eintippen" value={guest} onChange={(e) => setGuest(e.target.value)} />
        <button className="btn pri">OK</button>
      </form>
      <div className="sbtn">
        {cur && (
          <button
            type="button"
            className="btn danger"
            onClick={async () => {
              await clearSlot(ctx, m, at, i)
              close()
            }}
          >
            Position leeren
          </button>
        )}
        <button type="button" className="btn" onClick={close}>
          Schließen
        </button>
      </div>
    </>
  )
}

/* ---------- Spielkader ---------- */

export function SquadSheet({ matchId, at, close }: { matchId: string; at: At; close: () => void }) {
  const { ctx, data } = useApp()
  const m = useMatch(matchId)
  const [guest, setGuest] = useState('')
  if (!m) return null
  const { label: L, refFor, active } = data.roster
  const p = perOf(m, at.feld, at.per)
  const locked = p ? p.lu.filter(Boolean) : []
  const squad = m.squads[at.feld]
  const all = uniq([...active.map((x) => x.id), ...squad])
  return (
    <>
      <h2>Kader {m.felder.length > 1 ? 'Team ' + at.feld : 'für dieses Spiel'}</h2>
      <p className="mut" style={{ margin: 0 }}>
        Antippen = dabei / nicht dabei. Wer dabei ist, steht auf der Bank zur Auswahl.
      </p>
      <div className="chips">
        {all.map((x) => (
          <Chip
            key={x}
            on={squad.includes(x)}
            disabled={locked.includes(x)}
            title={locked.includes(x) ? 'steht in der Aufstellung' : undefined}
            onClick={() => toggleSquad(ctx, m, at.feld, x)}
          >
            {L(x)}
          </Chip>
        ))}
      </div>
      <form
        className="row"
        style={{ flexWrap: 'nowrap' }}
        onSubmit={async (e) => {
          e.preventDefault()
          if (!guest.trim()) return
          await addToSquad(ctx, m, at.feld, refFor(guest))
          setGuest('')
        }}
      >
        <input placeholder="Gastspieler eintippen" autoComplete="off" aria-label="Gastspieler" value={guest} onChange={(e) => setGuest(e.target.value)} />
        <button className="btn">Dazu</button>
      </form>
      <div className="sbtn">
        <button type="button" className="btn pri" onClick={close}>
          Fertig
        </button>
      </div>
    </>
  )
}
