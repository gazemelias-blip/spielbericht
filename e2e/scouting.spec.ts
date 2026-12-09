import { expect, test } from '@playwright/test'
import { sheet } from './helpers'

test('Scouting: Spieler auf dem Turnier erfassen, nächster Spieler, PDF, Liste mit Filter, löschen', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Scouting', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Scouting' })).toBeVisible()
  await page.getByRole('button', { name: '+ Spieler sichten' }).click()

  // erster Spieler des Tages: Veranstaltung ist geöffnet und hat den Fokus
  const event = page.getByRole('textbox', { name: 'Veranstaltung' })
  await expect(event).toBeFocused()
  await event.fill('Hallenturnier Neu-Ulm')
  await page.getByRole('textbox', { name: 'Altersklasse' }).fill('U13')
  await page.getByRole('textbox', { name: 'Rückennummer' }).fill('10')
  await page.getByRole('textbox', { name: 'Vorname / Kürzel' }).fill('Leo')
  await page.getByRole('textbox', { name: 'Verein' }).fill('FC Muster')
  await page.getByRole('group', { name: 'Position' }).getByRole('button', { name: 'ZM' }).click()
  await page.getByRole('group', { name: 'Starker Fuß' }).getByRole('button', { name: 'links' }).click()
  await page.getByRole('button', { name: 'Technik: 4 – sehr gut' }).click()
  await page.getByRole('button', { name: 'Schnelligkeit: 5 – herausragend' }).click()
  await expect(page.getByRole('heading', { name: 'Bewertung Ø 4,5' })).toBeVisible()
  await page.getByRole('group', { name: 'Empfehlung' }).getByRole('button', { name: /Einladen/ }).click()
  await page.getByRole('textbox', { name: 'Stärken' }).fill('Schneller Antritt')

  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'PDF-Bericht' }).click()])
  expect(pdf.suggestedFilename()).toMatch(/^Scouting 10 Leo FC Muster \d{4}-\d{2}-\d{2}\.pdf$/)

  // nächster Spieler: Veranstaltung bleibt, Spielerfelder sind leer, Fokus auf Rückennummer
  await page.getByRole('button', { name: '+ Nächster Spieler' }).click()
  await expect(page.getByRole('textbox', { name: 'Rückennummer' })).toBeFocused()
  await expect(page.getByRole('textbox', { name: 'Rückennummer' })).toHaveValue('')
  await expect(page.locator('.meta summary b')).toHaveText('Hallenturnier Neu-Ulm')
  await page.getByRole('textbox', { name: 'Rückennummer' }).fill('7')
  await page.getByRole('textbox', { name: 'Verein' }).fill('SV Beispiel')
  await page.getByRole('group', { name: 'Empfehlung' }).getByRole('button', { name: /Beobachten/ }).click()

  // nach Neuladen alles noch da; Liste gruppiert nach Veranstaltung
  await page.reload()
  await page.getByRole('button', { name: 'Zurück' }).click()
  await expect(page.getByRole('heading', { name: /Hallenturnier Neu-Ulm/ })).toBeVisible()
  await expect(page.locator('.mcard')).toHaveCount(2)
  await page.getByRole('group', { name: 'Empfehlung' }).getByRole('button', { name: 'Einladen' }).click()
  await expect(page.locator('.mcard')).toHaveCount(1)
  await expect(page.locator('.mcard b')).toHaveText('#10 Leo')

  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Als CSV exportieren' }).click()])
  expect(csv.suggestedFilename()).toMatch(/^Scouting \d{4}-\d{2}-\d{2}\.csv$/)

  await page.getByRole('group', { name: 'Empfehlung' }).getByRole('button', { name: 'Alle' }).click()
  await page.locator('.mcard', { hasText: '#7' }).click()
  await page.getByRole('button', { name: 'Löschen' }).click()
  await sheet(page).getByRole('button', { name: 'Löschen' }).click()
  await expect(page.getByRole('heading', { name: 'Scouting' })).toBeVisible()
  await expect(page.locator('.mcard')).toHaveCount(1)
})
