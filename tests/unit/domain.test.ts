import { describe, expect, it } from 'vitest'
import { csvCell, statsCSV, statsFileName } from '../../src/domain/csv'
import { againstArt, el, events, fmtClk, liveMin, norm, perOf, playTime, scorers, total, usedF } from '../../src/domain/match'
import { buildPDF, fileName } from '../../src/domain/pdf/report'
import { seasonData, seasonOf } from '../../src/domain/season'
import type { Match } from '../../src/domain/types'
import { clone, fmtDate, lines, mn, mtxt, spots, validF } from '../../src/domain/util'
import { richMatch } from '../fixtures/matches'

const rich = () => norm(richMatch())

describe('Hilfsfunktionen', () => {
  it('Minuten', () => {
    expect(mn('')).toBeNull()
    expect(mn(null)).toBeNull()
    expect(mn('abc')).toBeNull()
    expect(mn('7')).toBe(7)
    expect(mtxt(7)).toBe("7'")
    expect(mtxt('')).toBe('')
  })
  it('Datum', () => {
    expect(fmtDate('2026-09-14')).toBe('14.09.2026')
    expect(fmtDate('kaputt')).toBe('')
  })
  it('Formationen', () => {
    expect(lines('2–3 1')).toEqual([2, 3, 1])
    expect(validF('2-3-1', 7)).toBe(true)
    expect(validF('2-3-2', 7)).toBe(false)
    expect(validF('7', 8)).toBe(false)
    const s = spots('2-3-1', 7)
    expect(s).toHaveLength(7)
    expect(s[0]).toEqual({ x: 50, y: 106, c: 1 })
  })
  it('Saison aus Datum', () => {
    expect(seasonOf('2026-07-01')).toBe('2026/27')
    expect(seasonOf('2027-06-30')).toBe('2026/27')
    expect(seasonOf('2099-12-31')).toBe('2099/00')
    expect(seasonOf('')).toBe('')
  })
})

describe('Spieluhr', () => {
  it('rechnet laufende und pausierte Zeit', () => {
    const p = { clk: { run: true, t0: 1_000, acc: 60_000 } } as never
    expect(el(p, 31_000)).toBe(90_000)
    expect(liveMin(p, 31_000)).toBe(2)
    expect(fmtClk(65_000)).toBe('01:05')
  })
})

describe('Spielauswertung (Beispielspiel)', () => {
  it('Ereignisse in zeitlicher Reihenfolge mit laufendem Spielstand', () => {
    const ev = events(perOf(rich(), 'A', 1)!)
    expect(ev.map((e) => e.o.id)).toEqual(['g1', 's1', 'g2', 'g3', 's2'])
    expect(ev.filter((e) => e.t === 'goal').map((e) => e.sc)).toEqual(['1:0', '1:1', '2:1'])
  })

  it('Spielstände', () => {
    const m = rich()
    expect(total(m, 'A')).toEqual([2, 2])
    expect(total(m, 'B')).toEqual([1, 0])
    expect(usedF(m)).toEqual(['A', 'B'])
  })

  it('Einsatzzeiten inkl. Wechsel ohne Minute (= Abschnittsmitte)', () => {
    const pt = Object.fromEntries(playTime(rich()).map((r) => [r.n, r]))
    expect(pt['Ben'].min).toBe(50)
    expect([...pt['Ben'].per].sort()).toEqual([1, 2, 3, 4])
    expect([...pt['Ben'].felder].sort()).toEqual(['A', 'B'])
    expect(pt['Finn'].min).toBe(15)
    expect(pt['Jonas'].min).toBe(15)
    expect(pt['Luca'].min).toBe(24)
    expect(pt['Mats'].min).toBe(15)
    expect(pt['g:Gast Tom'].min).toBe(10)
    expect(pt['Jonas'].ap).toBe(true)
    expect(pt['Paul'].ap).toBe(false)
  })

  it('Torschützen und Gegentore', () => {
    const m = rich()
    expect(scorers(m).map((r) => [r.n, r.g, r.a])).toEqual([
      ['Luca', 1, 0],
      ['Max E.', 1, 0],
      ['Ömer', 1, 0],
      ['Leon', 0, 1],
      ['Jürgen', 0, 1],
    ])
    expect(againstArt(m)).toEqual([
      ['Ecke', 1],
      ['Elfmeter', 1],
    ])
  })
})

describe('Saisonstatistik', () => {
  it('Bilanz und Spieler', () => {
    const d = seasonData([rich()])
    expect(d.rec).toEqual({ n: 2, w: 1, d: 1, l: 0, gf: 3, ga: 2 })
    expect(d.P[0]).toMatchObject({ n: 'Ben', sp: 1, ein: 1, min: 50, poss: 60 })
  })
  it('sortiert gleiche Minuten nach Toren, dann nach Anzeigename', () => {
    const m = rich()
    const label = (r: string) => (r === 'Elias' ? 'Aaron' : r)
    const names = seasonData([m], '', label).P.filter((p) => p.min === 30).map((p) => label(p.n))
    // Sortierung: Minuten, dann Tore, dann Name
    expect(names).toEqual(['Max E.', 'Aaron', 'Leon'])
  })
})

describe('CSV', () => {
  it('Semikolon, Anführungszeichen, Schutz vor Formeln', () => {
    expect(csvCell('a;b')).toBe('"a;b"')
    expect(csvCell('Sag "Hallo"')).toBe('"Sag ""Hallo"""')
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`)
    expect(csvCell('+49')).toBe("'+49")
    expect(csvCell(-3)).toBe('-3')
  })
  it('Statistik-Export mit BOM und CRLF', () => {
    const csv = statsCSV(seasonData([rich()]))
    expect(csv.startsWith('﻿Spieler;Spiele im Kader;Einsätze;Minuten;Anteil %;Tore;Vorlagen\r\n')).toBe(true)
    expect(csv).toContain('\r\nBen;1;1;50;83;0;0')
    expect(statsFileName('U13')).toBe('Statistik U13.csv')
    expect(statsFileName('')).toBe('Statistik alle Mannschaften.csv')
    expect(statsFileName('U13', '2026/27')).toBe('Statistik U13 2026-27.csv')
  })
})

describe('PDF mit Spieler-IDs', () => {
  it('IDs + Namensauflösung ergibt dasselbe PDF wie Namen direkt', () => {
    const named = richMatch()
    const ids = new Map<string, string>()
    const idOf = (n: string) => {
      if (!n) return n
      if (!ids.has(n)) ids.set(n, `00000000-0000-4000-8000-${String(ids.size).padStart(12, '0')}`)
      return ids.get(n)!
    }
    const byId = clone(named) as Match
    for (const f of Object.keys(byId.squads)) byId.squads[f] = byId.squads[f].map(idOf)
    for (const p of Object.values(byId.p)) {
      p.lu = p.lu.map(idOf)
      p.subs.forEach((s) => ((s.out = idOf(s.out)), (s.in = idOf(s.in))))
      p.goals.forEach((g) => ((g.sc = idOf(g.sc)), (g.as = idOf(g.as))))
    }
    const nameOf = new Map([...ids].map(([n, id]) => [id, n]))
    const a = buildPDF(clone(named))
    const b = buildPDF(byId, (r) => nameOf.get(r) ?? r)
    expect(Buffer.from(b).equals(Buffer.from(a))).toBe(true)
  })

  it('Dateiname', () => {
    expect(fileName(richMatch())).toBe('Spielbericht U13 - FC Bayern München 2026-09-14.pdf')
  })
})
