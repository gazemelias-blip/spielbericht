/**
 * Fachlogik eines Spiels – 1:1 aus dem Prototyp portiert.
 * Jede Funktion entspricht der gleichnamigen Funktion in reference/prototyp.html.
 * Abweichungen sind nur Typisierung und der optionale Label-Resolver.
 */
import { CLUB, FORMATS, PRE } from './constants'
import { identity } from './types'
import type {
  FeldId,
  Format,
  Label,
  Match,
  MatchEvent,
  Period,
  PlayTimeRow,
  ScorerRow,
  SimResult,
} from './types'
import { clamp, mn, validF } from './util'

type Loose = Record<string, unknown>

export function newPer(m: Match): Period {
  return {
    f: PRE[m.format][0],
    lu: Array(m.format).fill(''),
    gf: '',
    subs: [],
    goals: [],
    note: '',
    clk: { run: false, t0: 0, acc: 0 },
  }
}

/** Abschnitt reparieren/vervollständigen (mutiert). */
export function normPer(m: Match, per: Period): void {
  const p = per as unknown as Loose
  p.lu = Array.isArray(p.lu) ? p.lu.map((x: unknown) => (typeof x === 'string' ? x : '')) : []
  const lu = p.lu as string[]
  while (lu.length < m.format) lu.push('')
  lu.length = m.format
  if (!validF(p.f, m.format)) p.f = PRE[m.format][0]
  p.subs = Array.isArray(p.subs) ? p.subs.filter((o: unknown) => o && typeof o === 'object') : []
  p.goals = Array.isArray(p.goals) ? p.goals.filter((o: unknown) => o && typeof o === 'object') : []
  p.gf = String(p.gf || '')
  p.note = String(p.note || '')
  const c = p.clk as Loose | null | undefined
  p.clk =
    c && typeof c === 'object'
      ? { run: !!c.run, t0: +(c.t0 as number) || 0, acc: Math.max(0, +(c.acc as number) || 0) }
      : { run: false, t0: 0, acc: 0 }
}

/** Spiel reparieren/vervollständigen (mutiert und gibt es zurück). */
export function norm(match: Match): Match {
  const m = match as unknown as Loose
  m.format = (FORMATS as number[]).includes(+(m.format as number)) ? +(m.format as number) : 7
  m.abschnitte = clamp(parseInt(String(m.abschnitte)) || 6, 1, 10)
  m.dauer = clamp(+(m.dauer as number) || 10, 1, 90)
  if (!Array.isArray(m.felder) || !m.felder.length) m.felder = ['A']
  m.squads = m.squads && typeof m.squads === 'object' ? m.squads : {}
  const squads = m.squads as Record<string, unknown>
  for (const f of m.felder as string[]) if (!Array.isArray(squads[f])) squads[f] = []
  m.p = m.p && typeof m.p === 'object' ? m.p : {}
  const ps = m.p as Record<string, unknown>
  for (const k in ps) {
    if (ps[k] && typeof ps[k] === 'object') normPer(match, ps[k] as Period)
    else delete ps[k]
  }
  for (const k of ['gegner', 'ort', 'wettbewerb', 'mannschaft', 'notiz', 'datum']) m[k] = String(m[k] ?? '')
  return match
}

export const perOf = (m: Match, f: FeldId, i: number): Period | null => m.p[f + i] || null

export const hasLU = (p: Period | null | undefined): boolean => !!p && p.lu.some(Boolean)

/* ---------- Spieluhr ---------- */

/** vergangene Zeit in ms */
export const el = (p: Period | null | undefined, now: number = Date.now()): number =>
  p && p.clk ? p.clk.acc + (p.clk.run ? Math.max(0, now - p.clk.t0) : 0) : 0

export const clkUsed = (p: Period | null | undefined): boolean => !!(p && p.clk && (p.clk.run || p.clk.acc > 0))

/** laufende Minute (1-basiert) */
export const liveMin = (p: Period | null | undefined, now: number = Date.now()): number =>
  Math.floor(el(p, now) / 60000) + 1

export const fmtClk = (ms: number): string => {
  const t = Math.floor(ms / 1000)
  return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0')
}

export const isEmpty = (p: Period | null | undefined): boolean =>
  !p || (!hasLU(p) && !p.goals.length && !p.subs.length && !p.note.trim() && !p.gf)

/**
 * Wechsel eines Abschnitts durchspielen.
 * cur = Aufstellung am Ende, occ = wer stand wann auf welcher Position, si = Wechsel je Position.
 * Wechsel ohne Minute zählen als Mitte des Abschnitts.
 */
export function sim(m: Match, p: Period): SimResult {
  const D = m.dauer
  const cur = p.lu.slice()
  const occ: SimResult['occ'] = p.lu.map((x) => (x ? [{ p: x, from: 0 }] : []))
  const si: SimResult['si'] = p.lu.map(() => [])
  const subs = p.subs
    .map((s, k) => ({ s, k }))
    .sort((a, b) => (mn(a.s.min) ?? D / 2) - (mn(b.s.min) ?? D / 2) || a.k - b.k)
    .map((o) => o.s)
  for (const s of subs) {
    const i = cur.indexOf(s.out)
    if (i < 0 || !s.out) continue
    const t = clamp(mn(s.min) ?? D / 2, 0, D)
    const o = occ[i]
    if (o.length) o[o.length - 1].to = t
    if (s.in) o.push({ p: s.in, from: t })
    cur[i] = s.in || ''
    si[i].push(s)
  }
  return { cur, occ, si }
}

export const score = (p: Period | null | undefined): [number, number] => {
  let a = 0
  let b = 0
  if (p)
    for (const g of p.goals) {
      if (g.us) a++
      else b++
    }
  return [a, b]
}

export function total(m: Match, f: FeldId): [number, number] {
  let a = 0
  let b = 0
  for (let i = 1; i <= m.abschnitte; i++) {
    const s = score(perOf(m, f, i))
    a += s[0]
    b += s[1]
  }
  return [a, b]
}

/** Tore und Wechsel eines Abschnitts in zeitlicher Reihenfolge, Tore mit laufendem Spielstand. */
export function events(p: Period): MatchEvent[] {
  const e: MatchEvent[] = [
    ...p.goals.map((o) => ({ t: 'goal' as const, o, k: 0 })),
    ...p.subs.map((o) => ({ t: 'sub' as const, o, k: 0 })),
  ]
  e.forEach((x, i) => (x.k = i))
  e.sort((a, b) => (mn(a.o.min) ?? 999) - (mn(b.o.min) ?? 999) || a.k - b.k)
  let a = 0
  let b = 0
  for (const x of e)
    if (x.t === 'goal') {
      if (x.o.us) a++
      else b++
      x.sc = a + ':' + b
    }
  return e
}

/** Einsatzzeiten pro Spieler (über alle Teams/Felder). */
export function playTime(m: Match, label: Label = identity): PlayTimeRow[] {
  const R: Record<string, Omit<PlayTimeRow, 'n'>> = {}
  const D = m.dauer
  const add = (n: string) => R[n] || (R[n] = { min: 0, per: new Set(), felder: new Set(), ap: false })
  for (const f of m.felder) {
    for (const n of m.squads[f]) add(n)
    for (let i = 1; i <= m.abschnitte; i++) {
      const p = perOf(m, f, i)
      if (!p || !hasLU(p)) continue
      const ap = p.subs.some((s) => mn(s.min) == null)
      sim(m, p).occ.forEach((l) =>
        l.forEach((o) => {
          if (!o.p) return
          const r = add(o.p)
          r.min += Math.max(0, (o.to ?? D) - o.from)
          r.per.add(i)
          r.felder.add(f)
          if (ap) r.ap = true
        }),
      )
    }
  }
  return Object.entries(R)
    .map(([n, r]) => ({ n, ...r }))
    .sort((a, b) => b.min - a.min || label(a.n).localeCompare(label(b.n), 'de'))
}

/** Torschützen und Vorlagengeber. */
export function scorers(m: Match): ScorerRow[] {
  const R: Record<string, { g: number; a: number }> = {}
  const add = (n: string) => R[n] || (R[n] = { g: 0, a: 0 })
  for (const f of m.felder)
    for (let i = 1; i <= m.abschnitte; i++) {
      const p = perOf(m, f, i)
      if (p)
        for (const g of p.goals)
          if (g.us) {
            if (g.sc) add(g.sc).g++
            if (g.as) add(g.as).a++
          }
    }
  return Object.entries(R)
    .map(([n, r]) => ({ n, ...r }))
    .sort((a, b) => b.g - a.g || b.a - a.a)
}

/** Gegentore nach Entstehung. */
export function againstArt(m: Match): [string, number][] {
  const R: Record<string, number> = {}
  for (const f of m.felder)
    for (let i = 1; i <= m.abschnitte; i++) {
      const p = perOf(m, f, i)
      if (p)
        for (const g of p.goals)
          if (!g.us) {
            const k = g.art || 'ohne Angabe'
            R[k] = (R[k] || 0) + 1
          }
    }
  return Object.entries(R).sort((a, b) => b[1] - a[1])
}

/** Teams/Felder, in denen etwas eingetragen ist (mindestens das erste). */
export const usedF = (m: Match): FeldId[] => {
  const u = m.felder.filter((f) => {
    for (let i = 1; i <= m.abschnitte; i++) if (!isEmpty(perOf(m, f, i))) return true
    return false
  })
  return u.length ? u : [m.felder[0]]
}

export const teamName = (m: Pick<Match, 'mannschaft'>): string => CLUB + (m.mannschaft ? ' ' + m.mannschaft : '')

export const formatOf = (n: unknown): Format => ((FORMATS as number[]).includes(+(n as number)) ? (+(n as number) as Format) : 7)
