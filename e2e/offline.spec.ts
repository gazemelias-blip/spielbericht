import { expect, test } from '@playwright/test'
import { besetzen, kaderAnlegen, neuesSpiel, sheet } from './helpers'

test('App startet ohne Netz neu und speichert weiter auf dem Gerät', async ({ page, context }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Spielberichte' })).toBeVisible()
  // Service Worker ist aktiv, App-Dateien liegen im Cache
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Spielberichte' })).toBeVisible()
  await expect(page.locator('header .st')).toHaveText('Offline')

  // ganzes Spiel offline erfassen
  await kaderAnlegen(page)
  await neuesSpiel(page, 'FC Offline')
  for (const [i, n] of ['Ben', 'Luca', 'Max E.', 'Aaron', 'Leon', 'Tim', 'Noah'].entries()) await besetzen(page, i, n)
  await page.getByRole('button', { name: '+ Tor' }).click()
  await sheet(page).getByRole('group', { name: 'Torschütze' }).getByRole('button', { name: 'Luca' }).click()
  await sheet(page).getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByLabel('Spielstand 1 zu 0')).toBeVisible()

  // Neustart ohne Netz direkt auf der Spielseite
  await page.reload()
  await expect(page.getByText('U13 – FC Offline')).toBeVisible()
  await expect(page.getByLabel('Spielstand 1 zu 0')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Torwart: Ben' })).toBeVisible()

  await context.setOffline(false)
  await expect(page.locator('header .st')).toHaveText('Nur auf diesem Gerät')
})
