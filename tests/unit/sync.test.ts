/**
 * Zwei Geräte bearbeiten dasselbe Spiel offline und synchronisieren über einen
 * nachgebauten Server (gleiche Zusammenführung wie supabase/migrations/*_sync.sql).
 */
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { assignSlot, createMatch, deleteMatch, saveGoal, setPeriodNote, addPlayers } from '../../src/db/actions'
import type { Ctx } from '../../src/db/actions'
import { SpielberichtDB, _useDB, db } from '../../src/db/db'
import type { SyncRow, TableName } from '../../src/db/db'
import { _resetClock } from '../../src/db/hlc'
import { pendingCount, pushOutbox, syncOnce } from '../../src/db/sync'
import type { PushRow, RemoteRow, Transport } from '../../src/db/sync'
import { loadTeamData } from '../../src/db/team'
import { mergeInto } from '../../src/db/write'
import { score } from '../../src/domain/match'

const TEAM = 'team-1'
const ctx: Ctx = { teamId: TEAM, teamName: 'U13' }

/** Server im Speicher: merge je Feld, seq/updated_at wie in Postgres. */
function fakeServer() {
  const tables = new Map<TableName, Map<string, RemoteRow>>()
  let seq = 0
  const transport: Transport = {
    async push(rows: PushRow[]) {
      for (const { t, ...r } of rows) {
        const tb = tables.get(t) ?? tables.set(t, new Map()).get(t)!
        const cur = tb.get(r.id) ?? ({ ...r, data: {}, vers: {}, seq: 0, updated_at: '' } as RemoteRow)
        const row = { ...cur, data: { ...cur.data }, vers: { ...cur.vers } }
        if (mergeInto(row as unknown as SyncRow, r.data, r.vers) || !cur.seq) {
          row.seq = ++seq
          row.updated_at = new Date(Date.now()).toISOString()
          tb.set(r.id, row)
        }
      }
    },
    async pull(table, teamId, since, after, limit) {
      return [...(tables.get(table)?.values() ?? [])]
        .filter((r) => r.team_id === teamId && r.seq > after && (!since || r.updated_at >= since))
        .sort((a, b) => a.seq - b.seq)
        .slice(0, limit)
        .map((r) => structuredClone(r))
    },
  }
  return { transport, tables }
}

// zwei Geräte = zwei lokale Datenbanken + eigene Uhr/Geräte-ID
const dbs: Record<string, SpielberichtDB> = {}
let n = 0
function geraet(device: 'A' | 'B') {
  _useDB(dbs[device])
  _resetClock(device)
}
const sync = (device: 'A' | 'B', server: ReturnType<typeof fakeServer>) => (geraet(device), syncOnce(server.transport, TEAM, true))
const matchOn = async (device: 'A' | 'B') => (geraet(device), (await loadTeamData(TEAM)).matches[0])

let t = Date.parse('2026-09-14T10:00:00Z')
const tick = (ms = 1000) => vi.setSystemTime((t += ms))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  tick()
  n++
  dbs.A = new SpielberichtDB(`A-${n}`)
  dbs.B = new SpielberichtDB(`B-${n}`)
})
afterEach(() => vi.useRealTimers())

describe('Synchronisierung zwischen zwei Geräten', () => {
  it('offline erfasstes Spiel erscheint nach dem Abgleich beim Co-Trainer', async () => {
    const server = fakeServer()
    geraet('A')
    await addPlayers(ctx, ['Ben', 'Luca', 'Max E.', 'Aaron', 'Leon', 'Tim', 'Noah'])
    let d = await loadTeamData(TEAM)
    await createMatch(ctx, d.matches, d.roster.active)
    d = await loadTeamData(TEAM)
    let m = d.matches[0]
    for (const [i, p] of d.roster.active.entries()) {
      await assignSlot(ctx, m, { feld: 'A', per: 1 }, i, p.id)
      m = (await loadTeamData(TEAM)).matches[0]
    }
    await saveGoal(ctx, m, { feld: 'A', per: 1 }, { min: '3', us: true, sc: d.roster.active[1].id, as: '', art: 'Konter', opp: '' })
    expect(await pendingCount(TEAM)).toBeGreaterThan(0)

    tick()
    await sync('A', server)
    expect(await pendingCount(TEAM)).toBe(0)
    await sync('B', server)

    const a = await matchOn('A')
    const b = await matchOn('B')
    expect(b).toEqual(a)
    expect(score(b.p.A1)).toEqual([1, 0])
    geraet('B')
    expect((await loadTeamData(TEAM)).roster.active.map((p) => p.name)).toContain('Max E.')
  })

  it('gleichzeitige Änderungen: beide Tore bleiben, je Feld gewinnt die neuere Angabe', async () => {
    const server = fakeServer()
    geraet('A')
    await addPlayers(ctx, ['Ben', 'Luca', 'Tim'])
    const d = await loadTeamData(TEAM)
    await createMatch(ctx, d.matches, d.roster.active)
    await sync('A', server)
    await sync('B', server)
    const [ben, luca, tim] = (await loadTeamData(TEAM)).roster.active

    // beide offline: A trägt ein Tor ein und setzt Position 3 = Ben
    tick()
    geraet('A')
    await saveGoal(ctx, await matchOn('A'), { feld: 'A', per: 1 }, { min: '2', us: true, sc: ben.id, as: '', art: '', opp: '' })
    await assignSlot(ctx, await matchOn('A'), { feld: 'A', per: 1 }, 3, ben.id)
    // B etwas später: anderes Tor, Position 3 = Tim, Notiz
    tick()
    geraet('B')
    await saveGoal(ctx, await matchOn('B'), { feld: 'A', per: 1 }, { min: '5', us: false, sc: '', as: '', art: 'Ecke', opp: '' })
    await assignSlot(ctx, await matchOn('B'), { feld: 'A', per: 1 }, 3, tim.id)
    await setPeriodNote(ctx, await matchOn('B'), { feld: 'A', per: 1 }, 'Pressing hoch')

    // B kommt zuerst online, dann A, dann nochmal B
    tick()
    await sync('B', server)
    await sync('A', server)
    await sync('B', server)

    for (const dev of ['A', 'B'] as const) {
      const p = (await matchOn(dev)).p.A1
      expect(score(p)).toEqual([1, 1])
      expect(p.lu[3]).toBe(tim.id)
      expect(p.note).toBe('Pressing hoch')
    }
    void luca
  })

  it('Löschen erreicht das andere Gerät', async () => {
    const server = fakeServer()
    geraet('A')
    await createMatch(ctx, [], [])
    await sync('A', server)
    await sync('B', server)
    expect(await matchOn('B')).toBeDefined()
    tick()
    geraet('A')
    await deleteMatch(ctx, await matchOn('A'))
    await sync('A', server)
    await sync('B', server)
    expect(await matchOn('B')).toBeUndefined()
  })

  it('während des Hochladens Getipptes bleibt in der Warteschlange', async () => {
    const server = fakeServer()
    geraet('A')
    await createMatch(ctx, [], [])
    const m = await matchOn('A')
    geraet('A')
    const slow: Transport = {
      ...server.transport,
      async push(rows) {
        await server.transport.push(rows)
        tick()
        await setPeriodNote(ctx, m, { feld: 'A', per: 1 }, 'neu getippt') // Änderung mitten im Hochladen
      },
    }
    await pushOutbox(slow, TEAM)
    expect(await pendingCount(TEAM)).toBe(1)
    const ob = await db.outbox.toArray()
    expect(ob[0]).toMatchObject({ table: 'periods', data: { note: 'neu getippt' } })
  })
})
