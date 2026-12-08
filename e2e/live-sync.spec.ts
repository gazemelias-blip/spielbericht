/**
 * Abnahme gegen den echten Server (legt anonyme Test-Geräte und ein Test-Team an):
 * Trainer A erfasst ein Spiel offline, nach dem Wiederverbinden sieht Co-Trainer B es.
 *   SUPABASE_LIVE=1 npx playwright test e2e/live-sync.spec.ts --project handy
 */
import { expect, test } from '@playwright/test'
import { besetzen, kaderAnlegen, neuesSpiel, sheet } from './helpers'

test.skip(!process.env.SUPABASE_LIVE, 'nur mit SUPABASE_LIVE=1')
test.setTimeout(120_000)

test('offline erfasstes Spiel erscheint nach dem Wiederverbinden beim Co-Trainer', async ({ browser }) => {
  const a = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] })
  const b = await browser.newContext()
  const pa = await a.newPage()
  const pb = await b.newPage()

  // A: Team online anlegen und Trainer-Link holen
  await pa.goto('/')
  await pa.getByRole('button', { name: 'Team', exact: true }).click()
  await pa.getByRole('button', { name: 'Team online anlegen' }).click()
  await expect(pa.locator('header .st')).toHaveText('Synchronisiert', { timeout: 20_000 })
  await pa.getByRole('button', { name: 'Link erstellen' }).first().click()
  await pa.getByRole('button', { name: 'Link teilen' }).first().click()
  const link = await pa.evaluate(() => navigator.clipboard.readText())
  expect(link).toMatch(/\/beitreten#[0-9a-f]{64}$/)

  // B: tritt bei
  await pb.goto(link.replace(/^https?:\/\/[^/]+/, ''))
  await expect(pb.getByRole('heading', { name: 'Spielberichte' })).toBeVisible()
  await expect(pb.locator('header .st')).toHaveText('Synchronisiert', { timeout: 20_000 })

  // A: offline ein ganzes Spiel erfassen
  await pa.getByRole('button', { name: 'Zurück' }).click()
  await a.setOffline(true)
  await kaderAnlegen(pa)
  await neuesSpiel(pa, 'FC Offline')
  for (const [i, n] of ['Ben', 'Luca', 'Max E.', 'Aaron', 'Leon', 'Tim', 'Noah'].entries()) await besetzen(pa, i, n)
  await pa.getByRole('button', { name: '+ Tor' }).click()
  await sheet(pa).getByRole('group', { name: 'Torschütze' }).getByRole('button', { name: 'Luca' }).click()
  await sheet(pa).getByRole('button', { name: 'Speichern' }).click()
  await expect(pa.locator('header .st')).toHaveText('Offline – wird synchronisiert')

  // wieder online → hochladen; B bekommt es live
  await a.setOffline(false)
  await expect(pa.locator('header .st')).toHaveText('Synchronisiert', { timeout: 20_000 })
  await expect(pb.locator('.mcard', { hasText: 'FC Offline' })).toBeVisible({ timeout: 70_000 })
  await pb.locator('.mcard', { hasText: 'FC Offline' }).click()
  await expect(pb.getByLabel('Spielstand 1 zu 0')).toBeVisible()
  await expect(pb.getByRole('button', { name: 'Position 1: Luca' })).toBeVisible()
})
