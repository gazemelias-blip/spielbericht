/** Saisonstatistik – 1:1 aus dem Prototyp (seasonData). */
import { isEmpty, perOf, playTime, scorers, total } from './match'
import { identity } from './types'
import type { Label, Match, PlayerRef } from './types'

export interface SeasonPlayer {
  n: PlayerRef
  /** Spiele im Kader */
  sp: number
  /** Einsätze (Minuten > 0) */
  ein: number
  min: number
  /** mögliche Minuten in diesen Spielen */
  poss: number
  g: number
  a: number
}

export interface SeasonRecord {
  n: number
  w: number
  d: number
  l: number
  gf: number
  ga: number
}

export interface SeasonData {
  ms: Match[]
  rec: SeasonRecord
  P: SeasonPlayer[]
  /** eigene Tore nach Entstehung */
  aU: [string, number][]
  /** Gegentore nach Entstehung */
  aT: [string, number][]
}

/**
 * @param matches bereits normalisierte Spiele (siehe `norm`)
 * @param team    optional: nur Spiele mit diesem Mannschafts-Feld
 * @param label   Anzeigename für die Sortierung
 */
export function seasonData(matches: Match[], team = '', label: Label = identity): SeasonData {
  const ms = matches.filter((m) => !team || m.mannschaft === team)
  const P: Record<string, SeasonPlayer> = {}
  const rec: SeasonRecord = { n: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 }
  const aU: Record<string, number> = {}
  const aT: Record<string, number> = {}
  const get = (n: string) => P[n] || (P[n] = { n, sp: 0, ein: 0, min: 0, poss: 0, g: 0, a: 0 })
  for (const m of ms) {
    for (const f of m.felder) {
      let used = false
      for (let i = 1; i <= m.abschnitte; i++) if (!isEmpty(perOf(m, f, i))) used = true
      if (!used) continue
      const [a, b] = total(m, f)
      rec.n++
      rec.gf += a
      rec.ga += b
      if (a > b) rec.w++
      else if (a < b) rec.l++
      else rec.d++
    }
    const poss = m.abschnitte * m.dauer
    for (const r of playTime(m, label)) {
      const x = get(r.n)
      x.sp++
      if (r.min > 0) x.ein++
      x.min += r.min
      x.poss += poss
    }
    for (const r of scorers(m)) {
      const x = get(r.n)
      x.g += r.g
      x.a += r.a
    }
    for (const f of m.felder)
      for (let i = 1; i <= m.abschnitte; i++) {
        const p = perOf(m, f, i)
        if (p)
          for (const g of p.goals) {
            const k = g.art || 'ohne Angabe'
            const o = g.us ? aU : aT
            o[k] = (o[k] || 0) + 1
          }
      }
  }
  const srt = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1])
  return {
    ms,
    rec,
    P: Object.values(P).sort((a, b) => b.min - a.min || b.g - a.g || label(a.n).localeCompare(label(b.n), 'de')),
    aU: srt(aU),
    aT: srt(aT),
  }
}

/** Saison (1.7.–30.6.) aus einem Datum "JJJJ-MM-TT", z. B. "2026/27". Leer bei ungültigem Datum. */
export function seasonOf(datum: string): string {
  const m = /^(\d{4})-(\d{2})-\d{2}$/.exec(datum || '')
  if (!m) return ''
  const y = +m[1]
  const start = +m[2] >= 7 ? y : y - 1
  return `${start}/${String((start + 1) % 100).padStart(2, '0')}`
}
