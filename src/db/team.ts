/**
 * Team auf diesem Gerät. In Phase 2 gibt es genau ein lokales Team; ab Phase 3 kommen
 * Teams vom Server (Team-Links) dazu.
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { uid } from '../domain/util'
import { assembleAll } from './assemble'
import type { TeamData } from './assemble'
import { db } from './db'
import type { TeamRow } from './db'

export const CURRENT = 'currentTeam'

export async function ensureLocalTeam(): Promise<TeamRow> {
  return db.transaction('rw', db.teams, db.meta, async () => {
    const cur = await db.meta.get(CURRENT)
    const t = cur ? await db.teams.get(String(cur.value)) : undefined
    if (t) return t
    const team = { id: uid(), name: 'U13' }
    await db.teams.put(team)
    await db.meta.put({ key: CURRENT, value: team.id })
    return team
  })
}

export async function loadTeamData(teamId: string): Promise<TeamData> {
  const [m, p, e, pl, sc] = await Promise.all([
    db.matches.where('team_id').equals(teamId).toArray(),
    db.periods.where('team_id').equals(teamId).toArray(),
    db.events.where('team_id').equals(teamId).toArray(),
    db.players.where('team_id').equals(teamId).toArray(),
    db.scouts.where('team_id').equals(teamId).toArray(),
  ])
  return assembleAll(m, p, e, pl, sc)
}

/** Aktuell gewähltes Team (reagiert auf Teamwechsel). */
export function useCurrentTeam(): TeamRow | undefined | null {
  return useLiveQuery(async () => {
    const cur = await db.meta.get(CURRENT)
    return (cur && (await db.teams.get(String(cur.value)))) || null
  }, [])
}

export const useTeams = () => useLiveQuery(() => db.teams.toArray(), [])

export const setCurrentTeam = (id: string) => db.meta.put({ key: CURRENT, value: id })

export function useTeamData(teamId: string | undefined): TeamData | undefined {
  return useLiveQuery(() => (teamId ? loadTeamData(teamId) : undefined), [teamId])
}

/** Browser bitten, die Daten nicht automatisch zu löschen (wichtig für Offline-Daten). */
export async function requestPersistence(): Promise<void> {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist()
  } catch {
    // nicht unterstützt – egal
  }
}
