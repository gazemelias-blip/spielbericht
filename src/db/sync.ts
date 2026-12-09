/**
 * Synchronisierung mit dem Server.
 *
 * push: die Warteschlange (outbox) hochladen; der Server führt feldgenau zusammen.
 * pull: alles holen, was sich seit dem letzten Abruf geändert hat, und genauso lokal
 *       zusammenführen. Ein kleiner Überlappungs-Zeitraum fängt Änderungen ab, die
 *       zeitgleich gespeichert wurden – doppelt Geholtes schadet nicht.
 */
import { db } from './db'
import type { Data, SyncRow, TableName, Vers } from './db'
import { observe } from './hlc'
import { mergeInto } from './write'

export interface PushRow {
  t: TableName
  id: string
  team_id: string
  match_id?: string
  feld?: string
  nr?: number
  data: Data
  vers: Vers
}

export interface RemoteRow {
  id: string
  team_id: string
  match_id?: string
  feld?: string
  nr?: number
  data: Data
  vers: Vers
  seq: number
  updated_at: string
}

/** Verbindung zum Server – austauschbar für Tests. */
export interface Transport {
  push(rows: PushRow[]): Promise<void>
  pull(table: TableName, teamId: string, since: string | null, afterSeq: number, limit: number): Promise<RemoteRow[]>
}

export const ORDER: TableName[] = ['players', 'matches', 'periods', 'events', 'scouts']
const BATCH = 200
const PAGE = 1000
const OVERLAP_MS = 60_000

export const pendingCount = (teamId: string) => db.outbox.filter((o) => o.cols.team_id === teamId).count()

/** Warteschlange eines Teams hochladen. Gibt die Zahl der gesendeten Zeilen zurück. */
export async function pushOutbox(t: Transport, teamId: string): Promise<number> {
  const all = (await db.outbox.toArray()).filter((o) => o.cols.team_id === teamId)
  all.sort((a, b) => ORDER.indexOf(a.table) - ORDER.indexOf(b.table))
  for (let i = 0; i < all.length; i += BATCH) {
    const batch = all.slice(i, i + BATCH)
    await t.push(batch.map((o) => ({ t: o.table, id: o.id, ...(o.cols as { team_id: string }), data: o.data, vers: o.vers })))
    // Nur entfernen, was unverändert gesendet wurde – währenddessen Getipptes bleibt in der Schlange
    await db.transaction('rw', db.outbox, async () => {
      for (const o of batch) {
        const cur = await db.outbox.get(o.key)
        if (!cur) continue
        for (const [k, v] of Object.entries(o.vers))
          if (cur.vers[k] === v) {
            delete cur.vers[k]
            delete cur.data[k]
          }
        if (Object.keys(cur.vers).length) await db.outbox.put(cur)
        else await db.outbox.delete(o.key)
      }
    })
  }
  return all.length
}

/** Fremde Zeilen lokal einarbeiten. Gibt die Zahl geänderter Zeilen zurück. */
export async function applyRemote(table: TableName, rows: RemoteRow[]): Promise<number> {
  let n = 0
  const t = db.table<SyncRow, string>(table)
  await db.transaction('rw', t, async () => {
    for (const r of rows) {
      const local: SyncRow =
        (await t.get(r.id)) ??
        ({ id: r.id, team_id: r.team_id, ...(r.match_id != null ? { match_id: r.match_id, feld: r.feld, nr: r.nr } : {}), data: {}, vers: {} } as SyncRow)
      if (mergeInto(local, r.data ?? {}, r.vers ?? {})) {
        await t.put(local)
        n++
      }
    }
  })
  for (const r of rows) for (const v of Object.values(r.vers ?? {})) observe(v)
  return n
}

const cursorKey = (teamId: string) => 'pull:' + teamId

/** Änderungen seit dem letzten Abruf holen. Gibt die Zahl geänderter Zeilen zurück. */
export async function pullTeam(t: Transport, teamId: string): Promise<number> {
  const prev = (await db.meta.get(cursorKey(teamId)))?.value as string | undefined
  const since = prev ? new Date(Date.parse(prev) - OVERLAP_MS).toISOString() : null
  let max = prev ? Date.parse(prev) : 0
  let n = 0
  for (const table of ORDER) {
    let after = 0
    for (;;) {
      const rows = await t.pull(table, teamId, since, after, PAGE)
      if (rows.length) n += await applyRemote(table, rows)
      for (const r of rows) {
        max = Math.max(max, Date.parse(r.updated_at) || 0)
        after = Math.max(after, Number(r.seq))
      }
      if (rows.length < PAGE) break
    }
  }
  if (max) await db.meta.put({ key: cursorKey(teamId), value: new Date(max).toISOString() })
  return n
}

/** Ein Durchgang: erst hochladen (nur mit Schreibrecht), dann abholen. */
export async function syncOnce(t: Transport, teamId: string, canWrite: boolean): Promise<void> {
  if (canWrite) await pushOutbox(t, teamId)
  await pullTeam(t, teamId)
}
