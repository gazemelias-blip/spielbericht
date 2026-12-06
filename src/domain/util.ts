import { PRE } from './constants'
import type { Format, MinVal, Spot } from './types'

export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))

/** Minute als Zahl oder null (leer / ungültig). */
export const mn = (v: MinVal): number | null =>
  v === '' || v == null || isNaN(+v) ? null : +v

/** Minute als Text mit Apostroph, z. B. "7'". */
export const mtxt = (v: MinVal): string => (mn(v) == null ? '' : mn(v) + "'")

export const today = (d: Date = new Date()): string =>
  d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')

/** "2026-09-14" → "14.09.2026" */
export const fmtDate = (s: string | null | undefined): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '')
  return m ? m[3] + '.' + m[2] + '.' + m[1] : ''
}

/** Formation in Reihen zerlegen: "2-3-1" → [2,3,1]; ungültig → null */
export const lines = (f: unknown): number[] | null => {
  const a = String(f || '')
    .trim()
    .split(/[-–\s.]+/)
    .map(Number)
  return a.length && a.every((x) => Number.isInteger(x) && x > 0 && x < 7) ? a : null
}

/** Ergibt die Formation genau n-1 Feldspieler? */
export const validF = (f: unknown, n: number): boolean => {
  const l = lines(f)
  return !!l && l.reduce((s, x) => s + x, 0) === n - 1
}

/** Positionen auf dem Feld (x 0–100, y 0–120; Torwart unten). */
export const spots = (f: unknown, n: Format): Spot[] => {
  const L = (validF(f, n) ? lines(f) : lines(PRE[n][0])) as number[]
  const p: Spot[] = [{ x: 50, y: 106, c: 1 }]
  L.forEach((c, li) => {
    const y = L.length === 1 ? 60 : 88 - (li * 62) / (L.length - 1)
    for (let j = 0; j < c; j++) p.push({ x: 12 + (76 * (j + 0.5)) / c, y, c })
  })
  return p
}

export const clone = <T>(o: T): T => JSON.parse(JSON.stringify(o)) as T

/** Neue ID (UUID v4). */
export const uid = (): string => crypto.randomUUID()
