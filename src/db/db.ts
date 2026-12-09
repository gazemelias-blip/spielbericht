/**
 * Lokale Datenbank (IndexedDB über Dexie). Alles, was die App anzeigt, kommt von hier –
 * auch ohne Netz. Die Tabellen entsprechen den späteren Server-Tabellen (Supabase).
 *
 * Jede synchronisierte Zeile hat:
 *   data – die Angaben als flache Schlüssel ("gegner", "lu.3", "sq.A.<spieler>", …)
 *   vers – je Schlüssel der Versionsstempel der letzten Änderung (siehe hlc.ts)
 * Gelöscht wird mit data._del = true (Grabstein), der übrige Inhalt wird geleert.
 */
import Dexie from 'dexie'
import type { Table } from 'dexie'

export type Data = Record<string, unknown>
export type Vers = Record<string, string>

export interface SyncRow {
  id: string
  team_id: string
  data: Data
  vers: Vers
}

export type PlayerRow = SyncRow
export type MatchRow = SyncRow

export interface PeriodRow extends SyncRow {
  match_id: string
  feld: string
  nr: number
}

export interface EventRow extends SyncRow {
  match_id: string
  feld: string
  nr: number
}

export type Role = 'trainer' | 'leitung'

export interface TeamRow {
  id: string
  name: string
  /** true, sobald das Team auf dem Server angelegt bzw. per Link beigetreten ist */
  remote?: boolean
  /** eigene Rolle im Team (nur bei remote) */
  role?: Role
}

export type TableName = 'players' | 'matches' | 'periods' | 'events' | 'scouts'

/** Noch nicht gesendete Änderungen, je Zeile zusammengefasst. */
export interface OutboxRow {
  key: string
  table: TableName
  id: string
  /** feste Spalten der Zeile (team_id, match_id, feld, nr) */
  cols: Record<string, unknown>
  data: Data
  vers: Vers
}

export interface MetaRow {
  key: string
  value: unknown
}

export class SpielberichtDB extends Dexie {
  teams!: Table<TeamRow, string>
  players!: Table<PlayerRow, string>
  matches!: Table<MatchRow, string>
  periods!: Table<PeriodRow, string>
  events!: Table<EventRow, string>
  scouts!: Table<SyncRow, string>
  outbox!: Table<OutboxRow, string>
  meta!: Table<MetaRow, string>

  constructor(name = 'spielbericht') {
    super(name)
    this.version(1).stores({
      teams: 'id',
      players: 'id, team_id',
      matches: 'id, team_id',
      periods: 'id, team_id, match_id',
      events: 'id, team_id, match_id',
      outbox: 'key',
      meta: 'key',
    })
    // v2: Scouting-Berichte
    this.version(2).stores({ scouts: 'id, team_id' })
  }
}

export let db = new SpielberichtDB()

/** Nur für Tests: frische Datenbank. */
export function _useDB(next: SpielberichtDB): void {
  db = next
}

export const isDeleted = (r: { data: Data } | undefined | null): boolean => !r || r.data._del === true
