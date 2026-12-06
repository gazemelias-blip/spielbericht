/**
 * Lädt den Original-Prototyp (reference/prototyp.html) in jsdom und gibt die Funktionen
 * zurück, die er unter window.SB bereitstellt. Damit vergleichen die Golden-Tests die
 * portierte Logik direkt mit dem Original.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { JSDOM, VirtualConsole } from 'jsdom'

export interface ProtoSB {
  buildPDF: (m: unknown) => Uint8Array
  norm: (m: unknown) => unknown
  seasonData: (team: string) => unknown
  S: { matches: Record<string, unknown>; kader: unknown[] }
}

export interface Prototype {
  SB: ProtoSB
  /** Objekt in den Realm des Prototyps kopieren */
  toRealm: <T>(o: T) => T
  close: () => void
}

export function loadPrototype(): Prototype {
  const html = readFileSync(fileURLToPath(new URL('../../reference/prototyp.html', import.meta.url)), 'utf8')
  const virtualConsole = new VirtualConsole()
  const dom = new JSDOM(html, {
    url: 'https://prototyp.test/',
    runScripts: 'dangerously',
    virtualConsole,
    beforeParse(window) {
      window.scrollTo = () => {}
    },
  })
  const w = dom.window as unknown as { SB: ProtoSB; JSON: JSON }
  if (!w.SB) throw new Error('Prototyp hat window.SB nicht bereitgestellt')
  return {
    SB: w.SB,
    toRealm: <T>(o: T) => w.JSON.parse(JSON.stringify(o)) as T,
    close: () => dom.window.close(),
  }
}
