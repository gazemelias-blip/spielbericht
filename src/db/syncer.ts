/**
 * Steuert, wann synchronisiert wird: beim Start, nach jeder Änderung (kurz gesammelt),
 * wenn das Netz zurückkommt, wenn die App wieder sichtbar wird, bei Live-Meldungen
 * vom Server und zur Sicherheit jede Minute. Fehler: erneuter Versuch mit Pause.
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import type { TeamRow } from './db'
import { ORDER, pendingCount, syncOnce } from './sync'
import type { RemoteRow, Transport } from './sync'

export type SyncPhase = 'local' | 'idle' | 'syncing' | 'error'

async function supabaseTransport(): Promise<{ transport: Transport; subscribe: (teamId: string, onChange: () => void) => () => void }> {
  const { supabase, ensureSession } = await import('../lib/supabase')
  const transport: Transport = {
    async push(rows) {
      await ensureSession()
      const { error } = await supabase.rpc('sync_push', { p_rows: rows })
      if (error) throw error
    },
    async pull(table, teamId, since, afterSeq, limit) {
      await ensureSession()
      let q = supabase.from(table).select('*').eq('team_id', teamId).gt('seq', afterSeq).order('seq').limit(limit)
      if (since) q = q.gte('updated_at', since)
      const { data, error } = await q
      if (error) throw error
      return (data ?? []) as RemoteRow[]
    },
  }
  const subscribe = (teamId: string, onChange: () => void) => {
    let ch = supabase.channel('team-' + teamId)
    for (const table of ORDER)
      ch = ch.on('postgres_changes', { event: '*', schema: 'public', table, filter: `team_id=eq.${teamId}` }, onChange)
    ch.subscribe()
    return () => void supabase.removeChannel(ch)
  }
  return { transport, subscribe }
}

const RETRY = [5_000, 15_000, 60_000]

/** Synchronisierung für das gewählte Team. Gibt Phase und Zahl wartender Änderungen zurück. */
export function useSync(team: TeamRow | null | undefined, online: boolean): { phase: SyncPhase; pending: number } {
  const [phase, setPhase] = useState<SyncPhase>('syncing')
  const pending = useLiveQuery(() => (team ? pendingCount(team.id) : 0), [team?.id]) ?? 0
  const kickRef = useRef<(delay: number) => void>(() => {})

  const remote = !!team?.remote
  const teamId = team?.id
  const canWrite = team?.role === 'trainer'

  useEffect(() => {
    if (!remote || !teamId) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let running = false
    let again = false
    let fails = 0
    let unsubscribe = () => {}
    const api = supabaseTransport()

    const run = async () => {
      if (stopped) return
      if (running) {
        again = true
        return
      }
      if (!navigator.onLine) return
      running = true
      setPhase('syncing')
      try {
        const { transport } = await api
        do {
          again = false
          await syncOnce(transport, teamId, canWrite)
        } while (again && !stopped)
        fails = 0
        if (!stopped) setPhase('idle')
      } catch {
        if (!stopped) {
          setPhase('error')
          kick(RETRY[Math.min(fails++, RETRY.length - 1)])
        }
      } finally {
        running = false
      }
    }
    const kick = (delay: number) => {
      clearTimeout(timer)
      timer = setTimeout(() => void run(), delay)
    }
    kickRef.current = kick

    const onOnline = () => kick(0)
    const onVisible = () => document.visibilityState === 'visible' && kick(0)
    addEventListener('online', onOnline)
    document.addEventListener('visibilitychange', onVisible)
    const interval = setInterval(() => kick(0), 60_000)
    api.then(
      ({ subscribe }) => {
        if (!stopped) unsubscribe = subscribe(teamId, () => kick(300))
      },
      () => setPhase('error'),
    )
    kick(0)

    return () => {
      stopped = true
      clearTimeout(timer)
      clearInterval(interval)
      removeEventListener('online', onOnline)
      document.removeEventListener('visibilitychange', onVisible)
      unsubscribe()
      kickRef.current = () => {}
    }
  }, [remote, teamId, canWrite])

  // neue lokale Änderungen kurz sammeln und dann hochladen
  useEffect(() => {
    if (pending > 0 && online && canWrite) kickRef.current(600)
  }, [pending, online, canWrite])

  return { phase: remote ? phase : 'local', pending }
}

/** Text für die Statusanzeige oben rechts. */
export function syncStatus(team: TeamRow, online: boolean, phase: SyncPhase, pending: number): string {
  if (team.role === 'leitung') return online ? 'Nur lesen' : 'Nur lesen · offline'
  if (!team.remote) return online ? 'Nur auf diesem Gerät' : 'Offline'
  if (!online) return pending ? 'Offline – wird synchronisiert' : 'Offline'
  if (phase === 'error') return 'Nicht synchronisiert'
  if (phase === 'syncing' || pending) return 'Speichert …'
  return 'Synchronisiert'
}
