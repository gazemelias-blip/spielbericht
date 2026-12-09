/**
 * Schreiben in die lokale Datenbank – feldgenau mit Versionsstempeln.
 * Jede Änderung landet zusätzlich in der Warteschlange (outbox) für die Synchronisierung.
 */
import { db } from './db'
import type { Data, SyncRow, TableName, Vers } from './db'
import { nextVersion } from './hlc'

export interface RowKey {
  id: string
  team_id: string
  match_id?: string
  feld?: string
  nr?: number
}

const colsOf = (k: RowKey): Record<string, unknown> => {
  const c: Record<string, unknown> = { team_id: k.team_id }
  if (k.match_id !== undefined) c.match_id = k.match_id
  if (k.feld !== undefined) c.feld = k.feld
  if (k.nr !== undefined) c.nr = k.nr
  return c
}

export interface Patch {
  table: TableName
  key: RowKey
  fields: Data
}

/**
 * Mehrere Änderungen atomar schreiben. Alle Felder eines Aufrufs bekommen denselben,
 * neuen Versionsstempel.
 */
export async function write(patches: Patch[]): Promise<void> {
  if (!patches.length) return
  const v = nextVersion()
  await db.transaction('rw', [db.players, db.matches, db.periods, db.events, db.scouts, db.outbox], async () => {
    for (const { table, key, fields } of patches) {
      const t = db.table<SyncRow, string>(table)
      const row: SyncRow = (await t.get(key.id)) ?? ({ id: key.id, ...colsOf(key), data: {}, vers: {} } as SyncRow)
      const vers: Vers = {}
      for (const [k, val] of Object.entries(fields)) {
        row.data[k] = val
        row.vers[k] = v
        vers[k] = v
      }
      await t.put(row)
      const okey = `${table}:${key.id}`
      const ob = (await db.outbox.get(okey)) ?? { key: okey, table, id: key.id, cols: colsOf(key), data: {}, vers: {} }
      Object.assign(ob.data, fields)
      Object.assign(ob.vers, vers)
      await db.outbox.put(ob)
    }
  })
}

export const patch = (table: TableName, key: RowKey, fields: Data) => write([{ table, key, fields }])

/**
 * Zeile als gelöscht markieren: alle Angaben leeren (keine Personendaten bleiben übrig),
 * nur der Grabstein _del bleibt, damit die Löschung auch Offline-Geräte erreicht.
 */
export function tombstone(table: TableName, row: SyncRow & Partial<RowKey>): Patch {
  const fields: Data = { _del: true }
  for (const k of Object.keys(row.data)) if (k !== '_del') fields[k] = null
  return { table, key: { id: row.id, team_id: row.team_id, match_id: row.match_id, feld: row.feld, nr: row.nr }, fields }
}

/**
 * Fremde Angaben einarbeiten (Synchronisierung): je Schlüssel gewinnt der größere Stempel.
 * Gibt true zurück, wenn sich etwas geändert hat.
 */
export function mergeInto(row: SyncRow, data: Data, vers: Vers): boolean {
  let changed = false
  for (const [k, v] of Object.entries(vers)) {
    if (!row.vers[k] || v > row.vers[k]) {
      row.vers[k] = v
      row.data[k] = data[k]
      changed = true
    }
  }
  return changed
}
