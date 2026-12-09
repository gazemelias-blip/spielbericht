/**
 * Alle Änderungen, die die Oberfläche auslösen kann – entsprechen act()/sheetAct() im Prototyp.
 * Sie schreiben nur die tatsächlich geänderten Angaben (feldgenau), nie das ganze Spiel.
 */
import { PRE } from '../domain/constants'
import { perOf, sim } from '../domain/match'
import type { Kriterium, Scout } from '../domain/scout'
import type { FeldId, Match, Period, PlayerRef } from '../domain/types'
import { clamp, mn, today, uid } from '../domain/util'
import type { Player } from './assemble'
import { db, isDeleted } from './db'
import type { Data, SyncRow } from './db'
import { nextVersion } from './hlc'
import { patch, tombstone, write } from './write'
import type { Patch, RowKey } from './write'

/* ---------- Schlüssel ---------- */

const matchKey = (teamId: string, id: string): RowKey => ({ id, team_id: teamId })
export const periodId = (matchId: string, feld: FeldId, nr: number) => `${matchId}:${feld}${nr}`
const periodKey = (teamId: string, matchId: string, feld: FeldId, nr: number): RowKey => ({
  id: periodId(matchId, feld, nr),
  team_id: teamId,
  match_id: matchId,
  feld,
  nr,
})
const sqKey = (feld: FeldId, ref: PlayerRef) => `sq.${feld}.${ref}`

export interface Ctx {
  teamId: string
  teamName: string
}

export interface At {
  feld: FeldId
  per: number
}

const perPatch = (ctx: Ctx, m: Match, at: At, fields: Data): Patch => ({
  table: 'periods',
  key: periodKey(ctx.teamId, m.id, at.feld, at.per),
  fields,
})
const matchPatch = (ctx: Ctx, m: Pick<Match, 'id'>, fields: Data): Patch => ({ table: 'matches', key: matchKey(ctx.teamId, m.id), fields })

/** Spieler in den Spielkader aufnehmen, falls noch nicht drin (addSquad). Wert = Reihenfolge. */
function squadAdd(m: Match, feld: FeldId, ref: PlayerRef, fields: Data, order = Date.now()): void {
  if (ref && !m.squads[feld]?.includes(ref) && !(sqKey(feld, ref) in fields)) fields[sqKey(feld, ref)] = order
}

/* ---------- Spiel ---------- */

export async function createMatch(ctx: Ctx, matches: Match[], kader: Player[]): Promise<string> {
  const last = [...matches].sort((x, y) => (y.created || 0) - (x.created || 0))[0]
  const id = uid()
  const now = Date.now()
  const fields: Data = {
    created: now,
    gegner: '',
    datum: today(),
    ort: '',
    wettbewerb: last ? last.wettbewerb || '' : '',
    mannschaft: last ? last.mannschaft || ctx.teamName : ctx.teamName,
    format: last ? last.format : 7,
    abschnitte: last ? last.abschnitte : 6,
    dauer: last ? last.dauer : 10,
    felder: last && Array.isArray(last.felder) ? last.felder.slice() : ['A', 'B'],
    notiz: '',
  }
  kader.forEach((p, i) => (fields[sqKey('A', p.id)] = now + i))
  await write([matchPatch(ctx, { id }, fields)])
  return id
}

export type MetaKey = 'gegner' | 'datum' | 'wettbewerb' | 'ort' | 'mannschaft' | 'notiz'

export const setMeta = (ctx: Ctx, m: Match, k: MetaKey, v: string) => write([matchPatch(ctx, m, { [k]: v })])

export function setStructure(ctx: Ctx, m: Match, k: 'format' | 'abschnitte' | 'dauer' | 'felder', v: string) {
  let val: unknown
  if (k === 'format') val = +v
  else if (k === 'abschnitte') val = clamp(+v || 6, 1, 10)
  else if (k === 'dauer') val = clamp(+v || 10, 1, 90)
  else val = v === '2' ? ['A', 'B'] : ['A']
  return write([matchPatch(ctx, m, { [k]: val })])
}

export async function deleteMatch(ctx: Ctx, m: Match): Promise<void> {
  const row = await db.matches.get(m.id)
  if (!row) return
  const periods = await db.periods.where('match_id').equals(m.id).toArray()
  const events = await db.events.where('match_id').equals(m.id).toArray()
  const ps: Patch[] = [tombstone('matches', row)]
  for (const p of periods) if (!isDeleted(p)) ps.push(tombstone('periods', p))
  for (const e of events) if (!isDeleted(e)) ps.push(tombstone('events', e))
  void ctx
  await write(ps)
}

/* ---------- Spielkader ---------- */

export function toggleSquad(ctx: Ctx, m: Match, feld: FeldId, ref: PlayerRef) {
  const on = m.squads[feld]?.includes(ref)
  return write([matchPatch(ctx, m, { [sqKey(feld, ref)]: on ? 0 : Date.now() })])
}

export function addToSquad(ctx: Ctx, m: Match, feld: FeldId, ref: PlayerRef) {
  const fields: Data = {}
  squadAdd(m, feld, ref, fields)
  return write(Object.keys(fields).length ? [matchPatch(ctx, m, fields)] : [])
}

/* ---------- Abschnitt ---------- */

export const setFormation = (ctx: Ctx, m: Match, at: At, f: string) => write([perPatch(ctx, m, at, { f })])

/** Gegner-Formation; erneutes Antippen derselben Formation entfernt sie (wie im Prototyp). */
export function setOppFormation(ctx: Ctx, m: Match, at: At, gf: string, toggle = true) {
  const cur = perOf(m, at.feld, at.per)?.gf ?? ''
  return write([perPatch(ctx, m, at, { gf: toggle && gf === cur ? '' : gf })])
}

export const setPeriodNote = (ctx: Ctx, m: Match, at: At, note: string) => write([perPatch(ctx, m, at, { note })])

const lineup = (m: Match, at: At): string[] => perOf(m, at.feld, at.per)?.lu.slice() ?? Array(m.format).fill('')

/** Position besetzen; steht der Spieler schon woanders, wird getauscht (assignSlot). */
export function assignSlot(ctx: Ctx, m: Match, at: At, i: number, ref: PlayerRef) {
  const lu = lineup(m, at)
  const pf: Data = {}
  const j = lu.indexOf(ref)
  if (j >= 0 && j !== i) pf['lu.' + j] = lu[i]
  pf['lu.' + i] = ref
  const mf: Data = {}
  squadAdd(m, at.feld, ref, mf)
  return write([perPatch(ctx, m, at, pf), ...(Object.keys(mf).length ? [matchPatch(ctx, m, mf)] : [])])
}

export const clearSlot = (ctx: Ctx, m: Match, at: At, i: number) => write([perPatch(ctx, m, at, { ['lu.' + i]: '' })])

/** Aufstellung vom Ende eines früheren Abschnitts übernehmen (inkl. Wechsel). */
export function copyFromPeriod(ctx: Ctx, m: Match, at: At, src: number) {
  const s = perOf(m, at.feld, src)
  if (!s) return Promise.resolve()
  const cur = perOf(m, at.feld, at.per)
  const fields: Data = { f: s.f }
  sim(m, s).cur.forEach((x, k) => (fields['lu.' + k] = x))
  if (!cur?.gf) fields.gf = s.gf
  return write([perPatch(ctx, m, at, fields)])
}

/** Startaufstellung (Abschnitt 1) eines anderen Spiels übernehmen. */
export function copyFromMatch(ctx: Ctx, m: Match, at: At, other: Match) {
  const s = perOf(other, at.feld, 1)
  if (!s) return Promise.resolve()
  const fields: Data = { f: s.f }
  s.lu.forEach((x, k) => (fields['lu.' + k] = x))
  const mf: Data = {}
  let order = Date.now()
  for (const x of s.lu) squadAdd(m, at.feld, x, mf, order++)
  return write([perPatch(ctx, m, at, fields), ...(Object.keys(mf).length ? [matchPatch(ctx, m, mf)] : [])])
}

/* ---------- Spieluhr ---------- */

export function toggleClock(ctx: Ctx, m: Match, at: At, now = Date.now()) {
  const p = perOf(m, at.feld, at.per)
  const c = p?.clk ?? { run: false, t0: 0, acc: 0 }
  const ps: Patch[] = []
  if (c.run) {
    ps.push(perPatch(ctx, m, at, { clk: { run: false, t0: c.t0, acc: c.acc + Math.max(0, now - c.t0) } }))
  } else {
    for (let k = 1; k <= m.abschnitte; k++) {
      const q = perOf(m, at.feld, k)
      if (k !== at.per && q?.clk.run)
        ps.push(perPatch(ctx, m, { feld: at.feld, per: k }, { clk: { run: false, t0: q.clk.t0, acc: q.clk.acc + Math.max(0, now - q.clk.t0) } }))
    }
    ps.push(perPatch(ctx, m, at, { clk: { run: true, t0: now, acc: c.acc } }))
  }
  return write(ps)
}

export const resetClock = (ctx: Ctx, m: Match, at: At) => write([perPatch(ctx, m, at, { clk: { run: false, t0: 0, acc: 0 } })])

/* ---------- Tore und Wechsel ---------- */

export interface GoalInput {
  id?: string
  min: string
  us: boolean
  sc: PlayerRef
  as: PlayerRef
  art: string
  opp: string
}

const eventKey = (ctx: Ctx, m: Match, at: At, id: string): RowKey => ({ id, team_id: ctx.teamId, match_id: m.id, feld: at.feld, nr: at.per })

async function eventCreated(id?: string): Promise<Data> {
  if (id && (await db.events.get(id))) return {}
  return { created: nextVersion() }
}

export async function saveGoal(ctx: Ctx, m: Match, at: At, g: GoalInput): Promise<string> {
  const id = g.id || uid()
  const min = mn(g.min)
  const fields: Data = {
    ...(await eventCreated(g.id)),
    kind: 'goal',
    min: min ?? '',
    us: !!g.us,
    sc: g.us ? g.sc || '' : '',
    as: g.us ? g.as || '' : '',
    art: g.art || '',
    opp: g.us ? '' : (g.opp || '').trim(),
  }
  await write([{ table: 'events', key: eventKey(ctx, m, at, id), fields }, perPatch(ctx, m, at, {})])
  return id
}

export interface SubInput {
  id?: string
  min: string
  out: PlayerRef
  in: PlayerRef
}

export async function saveSub(ctx: Ctx, m: Match, at: At, s: SubInput): Promise<string> {
  const id = s.id || uid()
  const min = mn(s.min)
  const fields: Data = { ...(await eventCreated(s.id)), kind: 'sub', min: min ?? '', out: s.out, in: s.in }
  const mf: Data = {}
  let order = Date.now()
  squadAdd(m, at.feld, s.in, mf, order++)
  squadAdd(m, at.feld, s.out, mf, order)
  await write([
    { table: 'events', key: eventKey(ctx, m, at, id), fields },
    perPatch(ctx, m, at, {}),
    ...(Object.keys(mf).length ? [matchPatch(ctx, m, mf)] : []),
  ])
  return id
}

export async function deleteEvent(ctx: Ctx, id: string): Promise<void> {
  const row = await db.events.get(id)
  if (!row || isDeleted(row)) return
  void ctx
  await write([tombstone('events', row)])
}

/* ---------- Kader ---------- */

const playerKey = (ctx: Ctx, id: string): RowKey => ({ id, team_id: ctx.teamId })

export async function addPlayer(ctx: Ctx, name: string, nr: string): Promise<string> {
  const id = uid()
  await patch('players', playerKey(ctx, id), { name: name.trim(), nr: nr.trim(), archived: false })
  return id
}

export function addPlayers(ctx: Ctx, names: string[]) {
  return write(names.map((name) => ({ table: 'players' as const, key: playerKey(ctx, uid()), fields: { name, nr: '', archived: false } })))
}

export const updatePlayer = (ctx: Ctx, id: string, fields: { name?: string; nr?: string; archived?: boolean }) =>
  patch('players', playerKey(ctx, id), fields)

/** Neuen Abschnitt-Datensatz anlegen, falls es ihn noch nicht gibt (ensurePer) – für Tests. */
export const ensurePeriod = (ctx: Ctx, m: Match, at: At) => write([perPatch(ctx, m, at, {})])

export const defaultFormation = (m: Match) => PRE[m.format][0]

export type { Period, SyncRow }

/* ---------- Scouting ---------- */

const scoutKey = (ctx: Ctx, id: string): RowKey => ({ id, team_id: ctx.teamId })

/** Neuer Sichtungsbericht; Veranstaltung, Ort und Altersklasse vom letzten Bericht übernehmen. */
export async function createScout(ctx: Ctx, last?: Pick<Scout, 'event' | 'datum' | 'ort' | 'ak'>): Promise<string> {
  const id = uid()
  const sameDay = last && last.datum === today()
  await patch('scouts', scoutKey(ctx, id), {
    created: Date.now(),
    event: sameDay ? last.event : '',
    datum: today(),
    ort: sameDay ? last.ort : '',
    ak: last?.ak ?? '',
  })
  return id
}

export type ScoutField = 'event' | 'datum' | 'ort' | 'ak' | 'verein' | 'nr' | 'name' | 'gegner' | 'fuss' | 'empf' | 'staerken' | 'schwaechen' | 'notiz'

export const setScout = (ctx: Ctx, id: string, k: ScoutField, v: string) => patch('scouts', scoutKey(ctx, id), { [k]: v })

export const setScoutRating = (ctx: Ctx, id: string, k: Kriterium['k'], v: number) => patch('scouts', scoutKey(ctx, id), { ['r.' + k]: v })

export const setScoutPos = (ctx: Ctx, id: string, pos: string, on: boolean) => patch('scouts', scoutKey(ctx, id), { ['pos.' + pos]: on })

export async function deleteScout(ctx: Ctx, id: string): Promise<void> {
  const row = await db.scouts.get(id)
  if (!row || isDeleted(row)) return
  void ctx
  await write([tombstone('scouts', row)])
}
