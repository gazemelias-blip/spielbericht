/**
 * Aus den Zeilen der Datenbank das Spiel in der Form des Prototyps zusammensetzen,
 * damit die Fachlogik (src/domain) unverändert darauf arbeiten kann.
 */
import { norm } from '../domain/match'
import type { Goal, Label, Match, Period, PlayerRef, Sub } from '../domain/types'
import { isDeleted } from './db'
import type { Data, EventRow, MatchRow, PeriodRow, PlayerRow, SyncRow } from './db'
import { POSITIONEN } from '../domain/scout'
import type { EmpfKey, Scout } from '../domain/scout'

/* ---------- Spieler ---------- */

export interface Player {
  id: string
  name: string
  nr: string
  archived: boolean
}

export interface Roster {
  players: Map<string, Player>
  /** aktive Spieler, nach Name sortiert (entspricht kname() im Prototyp) */
  active: Player[]
  label: Label
  /** Rückennummer oder Kürzel für den Punkt auf dem Feld */
  ini: (ref: PlayerRef) => string
  /** Referenz zu einem eingetippten Namen: aktiver Spieler gleichen Namens, sonst Gast */
  refFor: (name: string) => PlayerRef
}

export const GUEST = 'g:'
export const isGuest = (r: PlayerRef) => r.startsWith(GUEST)

export function buildRoster(rows: PlayerRow[]): Roster {
  const players = new Map<string, Player>()
  for (const r of rows) {
    if (isDeleted(r)) continue
    players.set(r.id, { id: r.id, name: String(r.data.name ?? ''), nr: String(r.data.nr ?? ''), archived: !!r.data.archived })
  }
  const active = [...players.values()].filter((p) => !p.archived && p.name).sort((a, b) => a.name.localeCompare(b.name, 'de'))
  const label: Label = (ref) => {
    if (!ref) return ''
    if (isGuest(ref)) return ref.slice(GUEST.length)
    return players.get(ref)?.name || 'Gelöschter Spieler'
  }
  const ini = (ref: PlayerRef) => {
    const p = players.get(ref)
    if (p?.nr) return p.nr
    return label(ref).replace(/[^\p{L}\p{N}]/gu, '').slice(0, 2)
  }
  const refFor = (name: string) => {
    const n = name.trim()
    const p = active.find((x) => x.name === n)
    return p ? p.id : GUEST + n
  }
  return { players, active, label, ini, refFor }
}

/* ---------- Spiel ---------- */

const str = (v: unknown) => (v == null ? '' : String(v))

function squadsOf(data: Data): Record<string, PlayerRef[]> {
  const tmp: Record<string, [PlayerRef, number][]> = {}
  for (const [k, v] of Object.entries(data)) {
    if (!k.startsWith('sq.') || !v) continue
    const rest = k.slice(3)
    const dot = rest.indexOf('.')
    if (dot < 1) continue
    const feld = rest.slice(0, dot)
    ;(tmp[feld] ||= []).push([rest.slice(dot + 1), Number(v)])
  }
  const out: Record<string, PlayerRef[]> = {}
  for (const [f, list] of Object.entries(tmp)) out[f] = list.sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).map((x) => x[0])
  return out
}

function periodOf(row: PeriodRow | undefined, format: number): Period {
  const d = row && !isDeleted(row) ? row.data : {}
  const lu: string[] = []
  for (let i = 0; i < format; i++) lu.push(str(d['lu.' + i]))
  return {
    f: str(d.f),
    lu,
    gf: str(d.gf),
    subs: [],
    goals: [],
    note: str(d.note),
    clk: (d.clk as Period['clk']) || { run: false, t0: 0, acc: 0 },
  }
}

export function assembleMatch(row: MatchRow, periods: PeriodRow[], events: EventRow[]): Match {
  const d = row.data
  const m = {
    id: row.id,
    created: Number(d.created) || 0,
    gegner: d.gegner,
    datum: d.datum,
    ort: d.ort,
    wettbewerb: d.wettbewerb,
    mannschaft: d.mannschaft,
    format: d.format,
    abschnitte: d.abschnitte,
    dauer: d.dauer,
    felder: Array.isArray(d.felder) ? d.felder.slice() : ['A'],
    notiz: d.notiz,
    squads: squadsOf(d),
    p: {} as Record<string, Period>,
  } as unknown as Match
  const format = [5, 7, 9, 11].includes(Number(d.format)) ? Number(d.format) : 7
  const byKey = new Map<string, PeriodRow>()
  for (const p of periods) if (!isDeleted(p)) byKey.set(p.feld + p.nr, p)
  for (const [k, p] of byKey) m.p[k] = periodOf(p, format)
  const evs = events.filter((e) => !isDeleted(e)).sort((a, b) => str(a.data.created).localeCompare(str(b.data.created)) || (a.id < b.id ? -1 : 1))
  for (const e of evs) {
    const k = e.feld + e.nr
    const p = (m.p[k] ||= periodOf(undefined, format))
    const x = e.data
    if (x.kind === 'goal') {
      const g: Goal = { id: e.id, min: x.min as Goal['min'], us: !!x.us, sc: str(x.sc), as: str(x.as), art: str(x.art), opp: str(x.opp) }
      p.goals.push(g)
    } else if (x.kind === 'sub') {
      const s: Sub = { id: e.id, min: x.min as Sub['min'], out: str(x.out), in: str(x.in) }
      p.subs.push(s)
    }
  }
  return norm(m)
}

/* ---------- Scouting ---------- */

export function assembleScout(row: SyncRow): Scout {
  const d = row.data
  const num = (v: unknown) => (Number(v) >= 1 && Number(v) <= 5 ? Math.round(Number(v)) : 0)
  return {
    id: row.id,
    created: Number(d.created) || 0,
    event: str(d.event),
    datum: str(d.datum),
    ort: str(d.ort),
    ak: str(d.ak),
    verein: str(d.verein),
    nr: str(d.nr),
    name: str(d.name),
    gegner: str(d.gegner),
    pos: POSITIONEN.filter((p) => d['pos.' + p]),
    fuss: str(d.fuss),
    r: { T: num(d['r.T']), I: num(d['r.I']), P: num(d['r.P']), S: num(d['r.S']) },
    empf: (['A', 'B', 'C'].includes(str(d.empf)) ? str(d.empf) : '') as EmpfKey,
    staerken: str(d.staerken),
    schwaechen: str(d.schwaechen),
    notiz: str(d.notiz),
  }
}

export interface TeamData {
  matches: Match[]
  roster: Roster
  scouts: Scout[]
}

export function assembleAll(
  matchRows: MatchRow[],
  periodRows: PeriodRow[],
  eventRows: EventRow[],
  playerRows: PlayerRow[],
  scoutRows: SyncRow[] = [],
): TeamData {
  const per = new Map<string, PeriodRow[]>()
  for (const p of periodRows) (per.get(p.match_id) ?? per.set(p.match_id, []).get(p.match_id)!).push(p)
  const ev = new Map<string, EventRow[]>()
  for (const e of eventRows) (ev.get(e.match_id) ?? ev.set(e.match_id, []).get(e.match_id)!).push(e)
  const matches = matchRows
    .filter((r) => !isDeleted(r))
    .map((r) => assembleMatch(r, per.get(r.id) ?? [], ev.get(r.id) ?? []))
    .sort((a, b) => (b.datum || '').localeCompare(a.datum || '') || (b.created || 0) - (a.created || 0))
  const scouts = scoutRows
    .filter((r) => !isDeleted(r))
    .map(assembleScout)
    .sort((a, b) => b.datum.localeCompare(a.datum) || b.created - a.created)
  return { matches, roster: buildRoster(playerRows), scouts }
}
