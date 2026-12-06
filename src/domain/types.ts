/**
 * Datenmodell eines Spiels – gleiche Form wie im Prototyp (reference/prototyp.html).
 *
 * Spieler werden über eine Referenz (`PlayerRef`) angesprochen. Im Prototyp war das der
 * Name, in der App ist es die Spieler-ID bzw. `g:<Name>` für Gastspieler. Die Fachlogik
 * vergleicht Referenzen nur auf Gleichheit; für Anzeige und Sortierung wird ein
 * `Label`-Resolver übergeben (Standard: Identität = Verhalten des Prototyps).
 */

export type PlayerRef = string
export type Label = (ref: PlayerRef) => string

export const identity: Label = (r) => r

export type Format = 5 | 7 | 9 | 11
export type FeldId = string

/** Minute: Zahl, leer ('') oder irgendetwas Unbrauchbares (wird von `mn` zu null). */
export type MinVal = number | string | null | undefined

export interface Clock {
  run: boolean
  t0: number
  acc: number
}

export interface Goal {
  id: string
  min: MinVal
  us: boolean
  /** Torschütze (nur eigene Tore) */
  sc: PlayerRef
  /** Vorlage (nur eigene Tore) */
  as: PlayerRef
  /** Entstehung */
  art: string
  /** Torschütze Gegner (Freitext, nur Gegentore) */
  opp: string
}

export interface Sub {
  id: string
  min: MinVal
  out: PlayerRef
  in: PlayerRef
}

export interface Period {
  /** eigene Formation, z. B. "2-3-1" */
  f: string
  /** Aufstellung: Index 0 = Torwart, danach Positionen gemäß Formation */
  lu: PlayerRef[]
  /** Formation Gegner */
  gf: string
  subs: Sub[]
  goals: Goal[]
  note: string
  clk: Clock
}

export interface Match {
  id: string
  created: number
  gegner: string
  datum: string
  ort: string
  wettbewerb: string
  mannschaft: string
  format: Format
  abschnitte: number
  dauer: number
  felder: FeldId[]
  notiz: string
  /** Spielkader je Team/Feld */
  squads: Record<FeldId, PlayerRef[]>
  /** Abschnitte, Schlüssel = Feld + Nummer, z. B. "A1" */
  p: Record<string, Period>
}

export interface Spot {
  x: number
  y: number
  c: number
}

export interface Occupation {
  p: PlayerRef
  from: number
  to?: number
}

export interface SimResult {
  cur: PlayerRef[]
  occ: Occupation[][]
  si: Sub[][]
}

export type MatchEvent =
  | { t: 'goal'; o: Goal; k: number; sc?: string }
  | { t: 'sub'; o: Sub; k: number; sc?: string }

export interface PlayTimeRow {
  n: PlayerRef
  min: number
  per: Set<number>
  felder: Set<FeldId>
  ap: boolean
}

export interface ScorerRow {
  n: PlayerRef
  g: number
  a: number
}
