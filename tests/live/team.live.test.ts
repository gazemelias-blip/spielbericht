/**
 * Gegen den echten Supabase-Server: fremdes Team sieht nichts, Leitung liest nur.
 * Läuft nur mit SUPABASE_LIVE=1 (legt anonyme Test-Nutzer und ein Test-Team an).
 *   SUPABASE_LIVE=1 npx vitest run tests/live
 */
import { createClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'

const URL = process.env.VITE_SUPABASE_URL || 'https://vcplvrfdolzjshnxrwxh.supabase.co'
const KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_N4YiD7bwj8e1TBLSBRj9CQ_fN7_ntKP'

async function device() {
  const c = createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  const { error } = await c.auth.signInAnonymously()
  if (error) throw error
  return c
}

describe.skipIf(!process.env.SUPABASE_LIVE)('Supabase live', () => {
  it('Zeilenrechte über die echte API', async () => {
    const [trainer, fremd, leitung] = await Promise.all([device(), device(), device()])
    const team = crypto.randomUUID()
    expect((await trainer.rpc('create_team', { p_id: team, p_name: 'Live-Test' })).error).toBeNull()
    const m = { id: crypto.randomUUID(), team_id: team, data: { gegner: 'FC Live' }, vers: {} }
    expect((await trainer.from('matches').insert(m)).error).toBeNull()
    const link = await trainer.rpc('create_link', { p_team: team, p_role: 'leitung' })
    expect(link.error).toBeNull()

    // fremdes Gerät ohne Link
    expect((await fremd.from('matches').select('id').eq('team_id', team)).data).toEqual([])
    expect((await fremd.from('teams').select('id').eq('id', team)).data).toEqual([])
    expect((await fremd.from('matches').insert({ ...m, id: crypto.randomUUID() })).error?.code).toBe('42501')
    const upd = await fremd.from('matches').update({ data: { gegner: 'gehackt' } }).eq('id', m.id).select()
    expect(upd.data).toEqual([])

    // Leitung per Link
    const j = await leitung.rpc('join_team', { p_token: link.data })
    expect(j.data?.[0]).toMatchObject({ team_id: team, role: 'leitung' })
    expect((await leitung.from('matches').select('data').eq('id', m.id)).data).toEqual([{ data: { gegner: 'FC Live' } }])
    expect((await leitung.from('players').insert({ id: crypto.randomUUID(), team_id: team })).error?.code).toBe('42501')
  })
})
