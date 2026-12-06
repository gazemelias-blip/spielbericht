/**
 * Golden-Tests: Die TypeScript-Portierung muss exakt dasselbe liefern wie der Prototyp.
 * - PDF: Byte für Byte identisch (Layout exakt beibehalten)
 * - norm(): identische Reparatur kaputter Daten
 * - seasonData(): identische Saisonstatistik
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { norm } from '../../src/domain/match'
import { buildPDF } from '../../src/domain/pdf/report'
import { seasonData } from '../../src/domain/season'
import type { Match } from '../../src/domain/types'
import { clone } from '../../src/domain/util'
import { fixedFixtures, randomMatch } from '../fixtures/matches'
import { loadPrototype } from './prototype'
import type { Prototype } from './prototype'

const RANDOM_COUNT = 300

let proto: Prototype
beforeAll(() => {
  proto = loadPrototype()
})
afterAll(() => proto?.close())

const bytes = (u: Uint8Array) => Buffer.from(Array.from(u))

function firstDiff(a: Buffer, b: Buffer): string {
  const n = Math.min(a.length, b.length)
  let i = 0
  while (i < n && a[i] === b[i]) i++
  return `Länge ${a.length} vs ${b.length}, erste Abweichung bei Byte ${i}:\nPrototyp: ${a.subarray(Math.max(0, i - 80), i + 80).toString('latin1')}\nPortierung: ${b.subarray(Math.max(0, i - 80), i + 80).toString('latin1')}`
}

function expectSamePDF(m: Match) {
  const a = bytes(proto.SB.buildPDF(proto.toRealm(m)))
  const b = bytes(buildPDF(clone(m)))
  if (!a.equals(b)) expect.fail(`PDF unterscheidet sich für ${m.id}: ${firstDiff(a, b)}`)
  expect(b.subarray(0, 8).toString('latin1')).toBe('%PDF-1.4')
}

describe('PDF identisch zum Prototyp', () => {
  for (const m of fixedFixtures()) it(`Fixture ${m.id}`, () => expectSamePDF(m))

  it(`${RANDOM_COUNT} Zufallsspiele`, () => {
    for (let s = 1; s <= RANDOM_COUNT; s++) expectSamePDF(randomMatch(s))
  })
})

describe('norm() identisch zum Prototyp', () => {
  it('alle Fixtures und Zufallsspiele', () => {
    const all = [...fixedFixtures(), ...Array.from({ length: 50 }, (_, i) => randomMatch(1000 + i))]
    for (const m of all) {
      const a = JSON.stringify(proto.SB.norm(proto.toRealm(m)))
      const b = JSON.stringify(norm(clone(m)))
      expect(b, m.id).toBe(a)
    }
  })
})

describe('seasonData() identisch zum Prototyp', () => {
  const all = [...fixedFixtures(), ...Array.from({ length: 40 }, (_, i) => randomMatch(2000 + i))]

  for (const team of ['', 'U13', 'U12', 'gibt es nicht']) {
    it(`Filter "${team || 'alle'}"`, () => {
      const obj: Record<string, Match> = {}
      for (const m of all) obj[m.id] = clone(m)
      proto.SB.S.matches = proto.toRealm(obj)
      const a = JSON.stringify(proto.SB.seasonData(team))
      const b = JSON.stringify(seasonData(Object.values(clone(obj)).map(norm), team))
      expect(b).toBe(a)
    })
  }
})
