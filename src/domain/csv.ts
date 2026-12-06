/** CSV-Export der Saisonstatistik – wie im Prototyp (Semikolon, CRLF, BOM für Excel). */
import type { SeasonData } from './season'
import { identity } from './types'
import type { Label } from './types'

/**
 * Feld für CSV aufbereiten.
 * Abweichung vom Prototyp (Sicherheit): Text, der mit = + - @ Tab oder CR beginnt, bekommt ein
 * vorangestelltes Apostroph, damit Excel ihn nicht als Formel ausführt (CSV-Injection).
 */
export function csvCell(v: unknown): string {
  let t = String(v)
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(t)) t = "'" + t
  return /[;"\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t
}

export function toCSV(rows: unknown[][]): string {
  return '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n')
}

export function statsCSV(d: SeasonData, label: Label = identity): string {
  const rows: unknown[][] = [
    ['Spieler', 'Spiele im Kader', 'Einsätze', 'Minuten', 'Anteil %', 'Tore', 'Vorlagen'],
    ...d.P.map((x) => [
      label(x.n),
      x.sp,
      x.ein,
      Math.round(x.min),
      x.poss ? Math.round((x.min / x.poss) * 100) : 0,
      x.g,
      x.a,
    ]),
  ]
  return toCSV(rows)
}

/** Dateiname ohne Sonderzeichen. */
export const safeFileName = (s: string): string => s.replace(/[^\p{L}\p{N} ._-]/gu, '')

/** Wie im Prototyp; neu: optional die Saison ("2026/27" → "2026-27"). */
export const statsFileName = (team: string, season = ''): string =>
  safeFileName(`Statistik ${team || 'alle Mannschaften'}${season ? ' ' + season.replace('/', '-') : ''}.csv`)
