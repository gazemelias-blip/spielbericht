/**
 * Testspiele: handgeschriebene Fälle + zufällig erzeugte Spiele (fester Seed).
 * Bewusst auch mit kaputten/ungewöhnlichen Daten, damit norm() und der PDF-Generator
 * in allen Randfällen gegen den Prototyp verglichen werden.
 */
import type { Match } from '../../src/domain/types'

type AnyMatch = Record<string, unknown>

const KADER = ['Ben', 'Elias', 'Finn', 'Jonas', 'Leon', 'Luca', 'Max E.', 'Mats', 'Noah', 'Paul', 'Theo', 'Tim K.', 'Ömer', 'Jürgen']

function period(f: string, lu: string[], extra: Partial<AnyMatch> = {}): AnyMatch {
  return { f, lu, gf: '', subs: [], goals: [], note: '', clk: { run: false, t0: 0, acc: 0 }, ...extra }
}

/** Typisches U13-Spiel: 7 gegen 7, Team A + B, 6 × 10 Minuten. */
export function richMatch(): Match {
  return {
    id: 'm-rich',
    created: 1757000000000,
    gegner: 'FC Bayern München',
    datum: '2026-09-14',
    ort: 'Heim, Platz 3',
    wettbewerb: 'NLZ-Liga',
    mannschaft: 'U13',
    format: 7,
    abschnitte: 6,
    dauer: 10,
    felder: ['A', 'B'],
    notiz:
      'Vorgabe: hoch anlaufen, nach Ballgewinn schnell in die Tiefe.\nHalbzeit: Abstände zwischen den Ketten zu groß.\n\nFazit: starke Reaktion nach dem 0:2, Umschalten nach Ballverlust weiter üben. Ein sehr langer Satz, der garantiert über mehrere Zeilen umbrechen muss, damit der Zeilenumbruch im PDF ebenfalls geprüft wird – mit Umlauten äöü und ß.',
    squads: {
      A: ['Ben', 'Elias', 'Finn', 'Jonas', 'Leon', 'Luca', 'Max E.', 'Mats', 'Noah'],
      B: ['Paul', 'Theo', 'Tim K.', 'Ömer', 'Jürgen', 'g:Gast Tom', 'Ben'],
    },
    p: {
      A1: period('2-3-1', ['Ben', 'Elias', 'Finn', 'Jonas', 'Leon', 'Luca', 'Max E.'], {
        gf: '3-2-1',
        goals: [
          { id: 'g1', min: 3, us: true, sc: 'Luca', as: 'Leon', art: 'Konter', opp: '' },
          { id: 'g2', min: 7, us: false, sc: '', as: '', art: 'Ecke', opp: 'Nr. 9' },
          { id: 'g3', min: '', us: true, sc: 'Max E.', as: '', art: '', opp: '' },
        ],
        subs: [
          { id: 's1', min: 5, out: 'Finn', in: 'Mats' },
          { id: 's2', min: '', out: 'Jonas', in: 'Noah' },
        ],
        note: 'Torwart gut im Spielaufbau. Linke Seite offen.',
      }),
      A2: period('3-2-1', ['Ben', 'Elias', 'Mats', 'Noah', 'Leon', 'Luca', 'Max E.'], {
        goals: [{ id: 'g4', min: 9, us: false, sc: '', as: '', art: 'Elfmeter', opp: '' }],
      }),
      A3: period('2-1-2-1', ['Elias', 'Ben', 'Finn', 'Jonas', 'Leon', 'Luca', 'Max E.'], {
        subs: [{ id: 's3', min: 4, out: 'Luca', in: '' }],
        gf: '2-2-2',
      }),
      B1: period('2-3-1', ['Paul', 'Theo', 'Tim K.', 'Ömer', 'Jürgen', 'g:Gast Tom', 'Ben'], {
        goals: [{ id: 'g5', min: 2, us: true, sc: 'Ömer', as: 'Jürgen', art: 'Standard', opp: '' }],
        clk: { run: false, t0: 0, acc: 312000 },
      }),
      B4: period('3-3', ['Paul', 'Theo', '', 'Ömer', 'Jürgen', '', 'Ben'], { note: 'Nur 5 Spieler da.' }),
    },
  } as unknown as Match
}

export function emptyMatch(): Match {
  return {
    id: 'm-empty',
    created: 1,
    gegner: '',
    datum: '',
    ort: '',
    wettbewerb: '',
    mannschaft: '',
    format: 7,
    abschnitte: 6,
    dauer: 10,
    felder: ['A'],
    notiz: '',
    squads: { A: [] },
    p: {},
  } as unknown as Match
}

/** Kaputte Daten, wie sie aus altem localStorage oder Fremdgeräten kommen könnten. */
export function brokenMatch(): Match {
  return {
    id: 'm-broken',
    created: 2,
    gegner: 'SV (Test) \\ Back',
    datum: '2026-13-45',
    format: '8',
    abschnitte: '99',
    dauer: 0,
    felder: [],
    squads: null,
    mannschaft: null,
    p: {
      A1: { f: '9-9', lu: ['X', 5, null, 'Y'], subs: [null, { id: 'x', min: 'abc', out: 'X', in: 'Z' }], goals: 'nope', clk: { run: 1, t0: '5', acc: -3 } },
      A2: null,
      A3: 'kaputt',
    },
  } as unknown as Match
}

/* ---------- Zufallsspiele ---------- */

function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const NAMES = [
  ...KADER,
  'Zoë',
  'Łukasz',
  "O'Neil",
  'Émile-François Lefèvre-Dubois',
  'A\\B (Gast)',
  'Nr. 7',
  '李',
  'Kevin ⚽',
  'Tab\tName',
  '€uro',
  'g:Gast Tom',
  'g:Gästin',
  'Sehr langer Vorname Nachname',
  '12',
  '7',
]
const FORMS: Record<number, string[]> = {
  5: ['2-2', '1-2-1', '2-1-1', '1-1-2', '3-1', '4'],
  7: ['2-3-1', '3-2-1', '2-1-2-1', '3-1-2', '2-2-2', '3-3', '1-3-2', '6', '1-1-1-1-1-1'],
  9: ['3-2-3', '3-3-2', '2-3-2-1', '3-1-3-1', '4-3-1', '3-4-1', '4-2-2'],
  11: ['4-3-3', '4-2-3-1', '4-4-2', '3-5-2', '4-1-4-1', '3-4-3', '5-3-2', '4-4-1-1'],
}
const ARTS = ['', 'Spielzug', 'Konter', 'Standard', 'Elfmeter', 'Distanz', 'Eigentor Gegner', 'Ecke', 'Freistoß', 'Eigentor']
const NOTES = [
  '',
  '',
  'Gutes Pressing.',
  'Linke Seite (offen) – Abstände \\ zu groß.\nZweite Zeile.',
  'Sehr lange Notiz '.repeat(30),
  'Absatz 1\n\n\nAbsatz 2   mit   Leerzeichen\n\n',
]

export function randomMatch(seed: number): Match {
  const r = mulberry32(seed)
  const pick = <T>(a: T[]): T => a[Math.floor(r() * a.length)]
  const int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1))
  const format = pick([5, 7, 7, 9, 11])
  const abschnitte = pick([1, 2, 3, 4, 6, 6, 8, 10])
  const dauer = pick([5, 10, 10, 12, 15, 20, 25, 30, 45])
  const felder = r() < 0.5 ? ['A', 'B'] : ['A']
  const minute = (): unknown => {
    const x = r()
    if (x < 0.15) return ''
    if (x < 0.18) return null
    if (x < 0.2) return String(int(0, dauer))
    if (x < 0.22) return dauer + int(1, 20)
    return int(0, dauer)
  }
  const squads: Record<string, string[]> = {}
  const p: Record<string, unknown> = {}
  for (const f of felder) {
    const pool = [...NAMES].sort(() => r() - 0.5).slice(0, int(format, Math.min(NAMES.length, format + 8)))
    squads[f] = pool
    for (let i = 1; i <= abschnitte; i++) {
      if (r() < 0.12) continue
      const lu = pool.slice(0, format).map((x) => (r() < 0.08 ? '' : x))
      const bench = pool.slice(format)
      const subs = []
      for (let k = 0, n = int(0, 4); k < n; k++) {
        const out = r() < 0.9 ? pick(lu.filter(Boolean).length ? lu.filter(Boolean) : ['X']) : 'Nicht da'
        subs.push({ id: `s${seed}-${f}${i}-${k}`, min: minute(), out, in: r() < 0.15 ? '' : pick(bench.length ? bench : pool) })
      }
      const goals = []
      for (let k = 0, n = int(0, 4); k < n; k++) {
        const us = r() < 0.55
        goals.push({
          id: `g${seed}-${f}${i}-${k}`,
          min: minute(),
          us,
          sc: us && r() < 0.85 ? pick(pool) : '',
          as: us && r() < 0.5 ? pick(pool) : '',
          art: pick(ARTS),
          opp: !us && r() < 0.4 ? pick(['Nr. 9', '10', 'Kapitän (groß)', '']) : '',
        })
      }
      p[f + i] = {
        f: r() < 0.9 ? pick(FORMS[format]) : 'quatsch',
        lu,
        gf: r() < 0.5 ? pick(FORMS[format]) : r() < 0.2 ? '1-1' : '',
        subs,
        goals,
        note: pick(NOTES),
        clk: { run: false, t0: 0, acc: r() < 0.3 ? int(0, dauer * 60000) : 0 },
      }
    }
  }
  return {
    id: `m-${seed}`,
    created: 1757000000000 + seed,
    gegner: pick(['FC Augsburg', 'SC Freiburg', '', 'TSG (1899) Hoffenheim', 'VfB Stuttgart \\ II', 'Sehr langer Vereinsname '.repeat(5)]),
    datum: pick(['2026-09-14', '2027-03-02', '', '2026-07-01']),
    ort: pick(['Heim', 'Auswärts', '', 'Donaustadion']),
    wettbewerb: pick(['NLZ-Liga', 'Testspiel', 'Turnier', '']),
    mannschaft: pick(['U13', 'U13', 'U12', '']),
    format,
    abschnitte,
    dauer,
    felder,
    notiz: pick(NOTES),
    squads,
    p,
  } as unknown as Match
}

export const fixedFixtures = (): Match[] => [richMatch(), emptyMatch(), brokenMatch()]
