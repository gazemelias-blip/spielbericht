import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  addPlayers,
  assignSlot,
  createMatch,
  deleteMatch,
  saveGoal,
  saveSub,
  setMeta,
  updatePlayer,
} from '../../src/db/actions'
import type { Ctx } from '../../src/db/actions'
import { SpielberichtDB, _useDB, db } from '../../src/db/db'
import type { SyncRow } from '../../src/db/db'
import { _resetClock, nextVersion } from '../../src/db/hlc'
import { loadTeamData } from '../../src/db/team'
import { mergeInto, write } from '../../src/db/write'
import { playTime, score, total } from '../../src/domain/match'

const ctx: Ctx = { teamId: 't1', teamName: 'U13' }
let n = 0

beforeEach(() => {
  _useDB(new SpielberichtDB('test-' + ++n))
  _resetClock('dev1')
})

describe('feldgenaues Speichern', () => {
  it('schreibt nur geänderte Felder und sammelt sie in der Warteschlange', async () => {
    await write([{ table: 'matches', key: { id: 'm1', team_id: 't1' }, fields: { gegner: 'A', datum: '2026-09-14' } }])
    await write([{ table: 'matches', key: { id: 'm1', team_id: 't1' }, fields: { gegner: 'B' } }])
    const row = (await db.matches.get('m1'))!
    expect(row.data).toEqual({ gegner: 'B', datum: '2026-09-14' })
    expect(row.vers.gegner > row.vers.datum).toBe(true)
    const ob = (await db.outbox.toArray())[0]
    expect(ob).toMatchObject({ key: 'matches:m1', table: 'matches', cols: { team_id: 't1' }, data: { gegner: 'B', datum: '2026-09-14' } })
  })

  it('Zusammenführen: je Feld gewinnt die neuere Änderung, nichts geht verloren', () => {
    const v1 = nextVersion(1000)
    const v2 = nextVersion(2000)
    const row: SyncRow = { id: 'p', team_id: 't1', data: { 'lu.0': 'ben', 'lu.1': 'luca' }, vers: { 'lu.0': v1, 'lu.1': v2 } }
    // anderes Gerät: lu.0 neuer, lu.1 älter, lu.2 neu
    _resetClock('dev2')
    const w1 = nextVersion(1500)
    const w0 = nextVersion(3000)
    expect(mergeInto(row, { 'lu.0': 'max', 'lu.1': 'tim', 'lu.2': 'noah' }, { 'lu.0': w0, 'lu.1': w1, 'lu.2': w1 })).toBe(true)
    expect(row.data).toEqual({ 'lu.0': 'max', 'lu.1': 'luca', 'lu.2': 'noah' })
    // dieselben Angaben nochmal: keine Änderung
    expect(mergeInto(row, { 'lu.0': 'max' }, { 'lu.0': w0 })).toBe(false)
  })

  it('Versionsstempel steigen streng, auch bei gleicher Uhrzeit', () => {
    const a = nextVersion(5000)
    const b = nextVersion(5000)
    const c = nextVersion(4000) // Uhr springt zurück
    expect(a < b && b < c).toBe(true)
  })
})

describe('Spiel über die Aktionen erfassen', () => {
  async function setup() {
    await addPlayers(ctx, ['Ben', 'Luca', 'Max E.', 'Aaron', 'Leon', 'Tim', 'Noah', 'Elias'])
    let d = await loadTeamData('t1')
    const id = await createMatch(ctx, d.matches, d.roster.active)
    await setMeta(ctx, d.matches.find((m) => m.id === id) ?? ({ id } as never), 'gegner', 'FC Test')
    d = await loadTeamData('t1')
    return { id, d }
  }

  it('Kader, Aufstellung mit Tausch, Tor und Wechsel', async () => {
    const { id, d } = await setup()
    let m = d.matches[0]
    expect(m).toMatchObject({ id, gegner: 'FC Test', mannschaft: 'U13', format: 7, abschnitte: 6, dauer: 10, felder: ['A', 'B'] })
    expect(m.squads.A.map(d.roster.label)).toEqual(['Aaron', 'Ben', 'Elias', 'Leon', 'Luca', 'Max E.', 'Noah', 'Tim'])
    const ref = (name: string) => d.roster.active.find((p) => p.name === name)!.id
    const at = { feld: 'A' as const, per: 1 }
    const names = ['Ben', 'Luca', 'Max E.', 'Aaron', 'Leon', 'Tim', 'Noah']
    for (let i = 0; i < 7; i++) {
      await assignSlot(ctx, m, at, i, ref(names[i]))
      m = (await loadTeamData('t1')).matches[0]
    }
    // Tausch: Luca ins Tor, Ben rückt auf Lucas Position
    await assignSlot(ctx, m, at, 0, ref('Luca'))
    m = (await loadTeamData('t1')).matches[0]
    expect(m.p.A1.lu.slice(0, 2).map(d.roster.label)).toEqual(['Luca', 'Ben'])

    await saveGoal(ctx, m, at, { min: '4', us: true, sc: ref('Max E.'), as: ref('Ben'), art: 'Konter', opp: '' })
    await saveGoal(ctx, m, at, { min: '6', us: false, sc: '', as: '', art: 'Ecke', opp: 'Nr. 9' })
    await saveSub(ctx, m, at, { min: '5', out: ref('Leon'), in: ref('Elias') })
    m = (await loadTeamData('t1')).matches[0]
    expect(score(m.p.A1)).toEqual([1, 1])
    expect(total(m, 'A')).toEqual([1, 1])
    const pt = Object.fromEntries(playTime(m, d.roster.label).map((r) => [d.roster.label(r.n), r.min]))
    expect(pt.Ben).toBe(10)
    expect(pt.Leon + pt.Elias).toBe(10)
  })

  it('Gastspieler und umbenannte Spieler', async () => {
    const { d } = await setup()
    let m = d.matches[0]
    await assignSlot(ctx, m, { feld: 'A', per: 1 }, 0, 'g:Gast Paul')
    const ben = d.roster.active.find((p) => p.name === 'Ben')!.id
    await assignSlot(ctx, m, { feld: 'A', per: 1 }, 1, ben)
    await updatePlayer(ctx, ben, { name: 'Benedikt' })
    const d2 = await loadTeamData('t1')
    m = d2.matches[0]
    expect(m.p.A1.lu.slice(0, 2).map(d2.roster.label)).toEqual(['Gast Paul', 'Benedikt'])
    expect(m.squads.A.includes('g:Gast Paul')).toBe(true)
  })

  it('Löschen hinterlässt nur Grabsteine ohne Inhalt', async () => {
    const { d } = await setup()
    const m = d.matches[0]
    const ben = d.roster.active.find((p) => p.name === 'Ben')!.id
    await assignSlot(ctx, m, { feld: 'A', per: 1 }, 0, ben)
    await saveGoal(ctx, m, { feld: 'A', per: 1 }, { min: '1', us: true, sc: ben, as: '', art: '', opp: '' })
    await deleteMatch(ctx, (await loadTeamData('t1')).matches[0])
    expect((await loadTeamData('t1')).matches).toEqual([])
    for (const t of [db.matches, db.periods, db.events]) {
      for (const r of await t.toArray()) {
        expect(r.data._del).toBe(true)
        expect(Object.entries(r.data).filter(([k, v]) => k !== '_del' && v != null)).toEqual([])
      }
    }
  })
})
