/**
 * Verbindung zu Supabase (Frankfurt). Niemand meldet sich an: Jedes Gerät bekommt beim
 * ersten Bedarf einen anonymen Nutzer; Rechte gibt es nur über einen Team-Link.
 * Der Schlüssel ist der öffentliche "publishable key" – die Daten schützen die Zeilenrechte.
 */
import { createClient } from '@supabase/supabase-js'

const URL = import.meta.env.VITE_SUPABASE_URL || 'https://vcplvrfdolzjshnxrwxh.supabase.co'
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_N4YiD7bwj8e1TBLSBRj9CQ_fN7_ntKP'

export const supabase = createClient(URL, KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'sb-auth' },
})

/** Anonyme Geräte-Sitzung sicherstellen; gibt die Nutzer-ID zurück. */
export async function ensureSession(): Promise<string> {
  const { data } = await supabase.auth.getSession()
  if (data.session) return data.session.user.id
  const res = await supabase.auth.signInAnonymously()
  if (res.error || !res.data.user) throw res.error ?? new Error('keine Sitzung')
  return res.data.user.id
}
