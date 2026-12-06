/**
 * Hybride Uhr für Versionsstempel.
 *
 * Jede geänderte Angabe bekommt einen Stempel "ms.zähler.gerät". Die Stempel sind als Text
 * sortierbar: neuer = größer. Bei gleicher Millisekunde zählt der Zähler hoch, bei Gleichstand
 * entscheidet die Geräte-ID – so ist der Vergleich auf allen Geräten und auf dem Server gleich.
 * Stempel von anderen Geräten werden mit `observe` eingelesen, damit eine nachgehende Geräteuhr
 * neuere fremde Änderungen nicht überschreibt.
 */

const DEVICE_KEY = 'sb-device'
const LAST_KEY = 'sb-hlc'

const store: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null

let device: string | null = null
let last = Number(store?.getItem(LAST_KEY) || 0) || 0
let counter = 0

export function deviceId(): string {
  if (device) return device
  device = store?.getItem(DEVICE_KEY) || null
  if (!device) {
    device = crypto.randomUUID().replace(/-/g, '').slice(0, 12)
    store?.setItem(DEVICE_KEY, device)
  }
  return device
}

const fmt = (ms: number, c: number, dev: string) => `${String(ms).padStart(13, '0')}.${String(c).padStart(4, '0')}.${dev}`

/** Neuer, streng steigender Versionsstempel. */
export function nextVersion(now: number = Date.now()): string {
  if (now > last) {
    last = now
    counter = 0
  } else {
    counter++
  }
  store?.setItem(LAST_KEY, String(last))
  return fmt(last, counter, deviceId())
}

/** Fremden Stempel einlesen: die eigene Uhr springt mindestens auf dessen Zeit. */
export function observe(version: string): void {
  const ms = parseInt(version.slice(0, 13), 10)
  if (Number.isFinite(ms) && ms > last) {
    last = ms
    counter = parseInt(version.slice(14, 18), 10) || 0
    store?.setItem(LAST_KEY, String(last))
  }
}

/** Nur für Tests: Uhr zurücksetzen. */
export function _resetClock(dev = 'test'): void {
  device = dev
  last = 0
  counter = 0
}
