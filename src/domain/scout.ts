/**
 * Scouting: kurze Sichtungsberichte zu Spielern anderer Vereine (Turniere, Leistungsvergleiche).
 * Bewertung nach dem TIPS-Modell (Technik, Spielintelligenz, Persönlichkeit, Schnelligkeit),
 * je 1–5. Bewusst wenige Angaben: Kürzel, Verein, Rückennummer – keine Geburtsdaten o. Ä.
 */
import { safeFileName, toCSV } from './csv'
import { fmtDate, today } from './util'

export interface Kriterium {
  k: 'T' | 'I' | 'P' | 'S'
  t: string
  h: string
}

export const KRITERIEN: Kriterium[] = [
  { k: 'T', t: 'Technik', h: 'Ballkontrolle, Dribbling, Passen, Abschluss' },
  { k: 'I', t: 'Spielintelligenz', h: 'Übersicht, Entscheidungen, Positionsspiel' },
  { k: 'P', t: 'Persönlichkeit', h: 'Wille, Mentalität, Kommunikation' },
  { k: 'S', t: 'Schnelligkeit', h: 'Antritt, Sprint, Handlungsschnelligkeit' },
]

export const STUFEN = ['schwach', 'unterdurchschnittlich', 'gut', 'sehr gut', 'herausragend']

export const POSITIONEN = ['TW', 'IV', 'AV', 'DM', 'ZM', 'OM', 'Flügel', 'Sturm']
export const FUESSE = ['rechts', 'links', 'beidfüßig']

export const EMPFEHLUNGEN = [
  { k: 'A', t: 'Einladen', h: 'Sehr interessant – zum Probetraining einladen' },
  { k: 'B', t: 'Beobachten', h: 'Interessant – weiter beobachten' },
  { k: 'C', t: 'Kein Bedarf', h: 'Aktuell kein Bedarf' },
] as const

export type EmpfKey = (typeof EMPFEHLUNGEN)[number]['k'] | ''

export interface Scout {
  id: string
  created: number
  /** Veranstaltung, z. B. "Hallenturnier Neu-Ulm" */
  event: string
  datum: string
  ort: string
  /** Altersklasse, z. B. "U13" */
  ak: string
  verein: string
  nr: string
  /** Vorname oder Kürzel */
  name: string
  /** gesehen im Spiel gegen … */
  gegner: string
  pos: string[]
  fuss: string
  /** Bewertung je Kriterium 1–5, 0 = nicht bewertet */
  r: Record<Kriterium['k'], number>
  empf: EmpfKey
  staerken: string
  schwaechen: string
  notiz: string
}

/** Durchschnitt der vergebenen Bewertungen (ohne leere), sonst null. */
export function avg(s: Pick<Scout, 'r'>): number | null {
  const v = KRITERIEN.map((c) => s.r[c.k]).filter((x) => x >= 1 && x <= 5)
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
}

export const fmtAvg = (v: number | null): string => (v == null ? '–' : v.toFixed(1).replace('.', ','))

export const empfText = (k: string): string => EMPFEHLUNGEN.find((e) => e.k === k)?.t ?? ''

/** Kurzbezeichnung, z. B. "#10 Max K." */
export function scoutTitle(s: Pick<Scout, 'nr' | 'name'>): string {
  return [s.nr ? '#' + s.nr : '', s.name].filter(Boolean).join(' ') || 'Spieler ohne Namen'
}

/* ---------- Export ---------- */

/** Positionen in fester Reihenfolge, z. B. "ZM, OM". */
export const posText = (s: Pick<Scout, 'pos'>): string => POSITIONEN.filter((p) => s.pos.includes(p)).join(', ')

export function scoutFileName(s: Pick<Scout, 'nr' | 'name' | 'verein' | 'datum'>): string {
  const base = safeFileName(`Scouting ${scoutTitle(s)} ${s.verein} ${s.datum}`).replace(/\s+/g, ' ').trim()
  return base + '.pdf'
}

export const scoutsFileName = (): string => `Scouting ${today()}.csv`

/** CSV aller Berichte (Semikolon, für Excel), Bewertungen leer, wenn nicht vergeben. */
export function scoutsCSV(list: Scout[]): string {
  return toCSV([
    ['Datum', 'Veranstaltung', 'Ort', 'Altersklasse', 'Verein', 'Nr', 'Name', 'Gegen', 'Position', 'Fuß', ...KRITERIEN.map((c) => c.t), 'Schnitt', 'Empfehlung', 'Stärken', 'Entwicklungsfelder', 'Notiz'],
    ...list.map((s) => [
      fmtDate(s.datum),
      s.event,
      s.ort,
      s.ak,
      s.verein,
      s.nr,
      s.name,
      s.gegner,
      posText(s),
      s.fuss,
      ...KRITERIEN.map((c) => s.r[c.k] || ''),
      fmtAvg(avg(s)).replace('–', ''),
      empfText(s.empf),
      s.staerken,
      s.schwaechen,
      s.notiz,
    ]),
  ])
}
