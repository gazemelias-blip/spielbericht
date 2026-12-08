/**
 * Team auf dem Server: anlegen, Links erzeugen, per Link beitreten.
 * Der Supabase-Client wird erst bei Bedarf geladen (kleinerer Start, offline egal).
 */
import { db } from './db'
import type { Role, TeamRow } from './db'
import { CURRENT, setCurrentTeam } from './team'

const api = () => import('../lib/supabase')

/** Verständliche Meldung für Fehler bei Server-Aufrufen. */
export function remoteError(e: unknown): string {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return 'Dafür brauchst du eine Internetverbindung.'
  const err = e as { code?: string; message?: string } | null
  if (err?.code === 'anonymous_provider_disabled') return 'Der Server lässt gerade keine neuen Geräte zu. Bitte später nochmal versuchen.'
  if (err?.code === 'P0002') return 'Dieser Link ist ungültig oder wurde durch einen neuen ersetzt. Frag nach dem aktuellen Link.'
  if (err?.code === '42501') return 'Dafür fehlen dir die Rechte.'
  if (err?.message?.includes('Failed to fetch')) return 'Server nicht erreichbar. Bitte später nochmal versuchen.'
  return 'Das hat nicht geklappt. Bitte später nochmal versuchen.'
}

/** Lokales Team auf dem Server anlegen – gleiche ID, damit die Spiele später dazu passen. */
export async function publishTeam(team: TeamRow): Promise<void> {
  const { supabase, ensureSession } = await api()
  await ensureSession()
  const { error } = await supabase.rpc('create_team', { p_id: team.id, p_name: team.name })
  if (error) throw error
  await db.teams.put({ ...team, remote: true, role: 'trainer' })
}

const linkKey = (teamId: string, role: Role) => `link:${teamId}:${role}`

export const joinUrl = (token: string) => `${location.origin}/beitreten#${token}`

/** Neuen Link erzeugen; der bisherige Link dieser Rolle wird dabei ungültig. */
export async function createLink(teamId: string, role: Role): Promise<string> {
  const { supabase, ensureSession } = await api()
  await ensureSession()
  const { data, error } = await supabase.rpc('create_link', { p_team: teamId, p_role: role })
  if (error) throw error
  const url = joinUrl(String(data))
  // nur auf diesem Gerät gemerkt, damit man ihn erneut teilen kann (Server kennt nur den Hash)
  await db.meta.put({ key: linkKey(teamId, role), value: url })
  return url
}

export async function storedLink(teamId: string, role: Role): Promise<string | undefined> {
  const r = await db.meta.get(linkKey(teamId, role))
  return r ? String(r.value) : undefined
}

/** Mit einem Link beitreten und das Team auf diesem Gerät auswählen. */
export async function joinTeam(token: string): Promise<TeamRow> {
  const { supabase, ensureSession } = await api()
  await ensureSession()
  const { data, error } = await supabase.rpc('join_team', { p_token: token })
  if (error) throw error
  const row = (Array.isArray(data) ? data[0] : data) as { team_id: string; name: string; role: Role } | undefined
  if (!row) throw Object.assign(new Error('kein Team'), { code: 'P0002' })
  const team: TeamRow = { id: row.team_id, name: row.name, remote: true, role: row.role }
  const prev = await db.meta.get(CURRENT)
  await db.teams.put(team)
  await setCurrentTeam(team.id)
  // leeres, nur lokales Start-Team aufräumen, damit die Teamauswahl übersichtlich bleibt
  const old = prev && prev.value !== team.id ? await db.teams.get(String(prev.value)) : undefined
  if (old && !old.remote && !(await db.matches.where('team_id').equals(old.id).count()) && !(await db.players.where('team_id').equals(old.id).count()))
    await db.teams.delete(old.id)
  return team
}
