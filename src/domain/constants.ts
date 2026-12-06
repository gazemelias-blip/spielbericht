import type { Format } from './types'

export const CLUB = 'SSV Ulm 1846'

/** Formations-Vorlagen je Spielform (Feldspieler ohne Torwart). */
export const PRE: Record<Format, string[]> = {
  5: ['2-2', '1-2-1', '2-1-1'],
  7: ['2-3-1', '3-2-1', '2-1-2-1', '3-1-2', '2-2-2', '3-3'],
  9: ['3-2-3', '3-3-2', '2-3-2-1', '3-1-3-1', '4-3-1', '3-4-1'],
  11: ['4-3-3', '4-2-3-1', '4-4-2', '3-5-2', '4-1-4-1', '3-4-3'],
}

/** Entstehung eigener Tore */
export const ART_US = ['Spielzug', 'Konter', 'Standard', 'Elfmeter', 'Distanz', 'Eigentor Gegner']

/** Entstehung von Gegentoren */
export const ART_TH = ['Spielzug', 'Konter', 'Standard', 'Ecke', 'Freistoß', 'Elfmeter', 'Eigentor']

export const FORMATS: Format[] = [5, 7, 9, 11]
