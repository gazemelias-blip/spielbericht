import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { besetzen, kaderAnlegen, neuesSpiel, sheet } from './helpers'

test('komplettes Spiel erfassen: Aufstellung, Uhr, Tor, Wechsel, Übersicht, PDF, Statistik', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-09-14T10:00:00+02:00') })
  await page.goto('/')
  await kaderAnlegen(page)
  await neuesSpiel(page, 'FC Test')

  // Aufstellung per Antippen
  const elf = ['Ben', 'Luca', 'Max E.', 'Aaron', 'Leon', 'Tim', 'Noah']
  for (let i = 0; i < elf.length; i++) await besetzen(page, i, elf[i])
  await expect(page.getByRole('button', { name: 'Position 4: Leon' })).toBeVisible()
  // Tausch: Luca ins Tor → Ben auf Position 1
  await besetzen(page, 0, 'Luca')
  await expect(page.getByRole('button', { name: 'Torwart: Luca' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Position 1: Ben' })).toBeVisible()
  // Bank zeigt den übrigen Spieler
  await expect(page.locator('.bench')).toContainText('Elias')

  // Spieluhr: Minute wird automatisch eingetragen
  await page.getByRole('button', { name: 'Start' }).click()
  await page.clock.fastForward('03:10')
  await expect(page.getByRole('timer')).toHaveText('03:10')

  await page.getByRole('button', { name: '+ Tor' }).click()
  await expect(sheet(page).getByLabel('Minute')).toHaveValue('4')
  await sheet(page).getByRole('group', { name: 'Torschütze' }).getByRole('button', { name: 'Max E.' }).click()
  await sheet(page).getByRole('group', { name: 'Vorlage' }).getByRole('button', { name: 'Ben' }).click()
  await sheet(page).getByRole('group', { name: 'Entstehung' }).getByRole('button', { name: 'Konter' }).click()
  await sheet(page).getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByLabel('Spielstand 1 zu 0')).toBeVisible()
  await expect(page.locator('.ev')).toContainText('Tor Max E.')
  await expect(page.locator('.ev')).toContainText('Vorlage Ben · Konter')

  await page.getByRole('button', { name: 'Wechsel', exact: true }).click()
  await sheet(page).getByRole('group', { name: 'Raus' }).getByRole('button', { name: /^Leon/ }).click()
  await sheet(page).getByRole('group', { name: 'Rein' }).getByRole('button', { name: /^Elias/ }).click()
  await sheet(page).getByRole('button', { name: 'Speichern' }).click()
  await expect(page.locator('.ev')).toContainText('Elias für Leon')

  await page.getByRole('button', { name: '+ Gegentor' }).click()
  await sheet(page).getByRole('group', { name: 'Entstehung' }).getByRole('button', { name: 'Ecke' }).click()
  await sheet(page).getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByLabel('Spielstand 1 zu 1')).toBeVisible()
  await page.getByRole('button', { name: 'Pause' }).click()

  // Abschnitt 2: Aufstellung inkl. Wechsel übernehmen, Tor ohne Uhr
  await page.getByRole('button', { name: /^Abschnitt 2 von 2/ }).click()
  await page.getByRole('button', { name: 'Aufstellung aus 1/2 übernehmen' }).click()
  await expect(page.getByRole('button', { name: 'Position 4: Elias' })).toBeVisible()
  await page.getByRole('button', { name: '+ Tor' }).click()
  await expect(sheet(page).getByLabel('Minute')).toHaveValue('')
  await sheet(page).getByRole('group', { name: 'Torschütze' }).getByRole('button', { name: 'Elias' }).click()
  await sheet(page).getByRole('button', { name: 'Speichern' }).click()

  // Übersicht
  await page.getByRole('button', { name: 'Übersicht' }).click()
  await expect(page.locator('.fin')).toContainText('2 : 1')
  await expect(page.locator('.pr', { hasText: 'Ben' })).toContainText('20 Min. · 2/2')
  await expect(page.locator('.pr', { hasText: 'Luca' })).toContainText('20 Min. · 2/2')

  // PDF als Datei
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'PDF exportieren' }).click()])
  expect(pdf.suggestedFilename()).toBe('Spielbericht U13 - FC Test 2026-09-14.pdf')
  const buf = await readFile((await pdf.path())!)
  expect(buf.subarray(0, 8).toString('latin1')).toBe('%PDF-1.4')
  expect(buf.subarray(-5).toString('latin1')).toBe('%%EOF')

  // Nach dem Neuladen ist alles noch da
  await page.reload()
  await expect(page.getByText('U13 – FC Test')).toBeVisible()
  await page.getByRole('button', { name: 'Zurück' }).click()
  await expect(page.locator('.mcard')).toContainText('FC Test')
  await expect(page.locator('.mcard .rs.w')).toHaveText('2:1')

  // Statistik + CSV
  await page.getByRole('button', { name: 'Statistik' }).click()
  await expect(page.locator('.fin')).toContainText('1–0–0')
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Als CSV exportieren' }).click()])
  expect(csv.suggestedFilename()).toBe('Statistik alle Mannschaften.csv')
  const text = await readFile((await csv.path())!, 'utf8')
  const rows = text.replace(/^﻿/, '').split('\r\n')
  expect(rows[0]).toBe('Spieler;Spiele im Kader;Einsätze;Minuten;Anteil %;Tore;Vorlagen')
  expect(rows).toContain('Ben;1;1;20;100;0;1')
  expect(rows).toContain('Max E.;1;1;20;100;1;0')
})

test('Kader: doppelte Namen, entfernen und zurückholen', async ({ page }) => {
  await page.goto('/')
  await kaderAnlegen(page, [['1', 'Ben']])
  await page.getByRole('button', { name: 'Kader', exact: true }).click()
  const form = page.locator('form.addrow')
  await form.getByLabel('Name').fill('Ben')
  await form.getByRole('button', { name: 'Hinzufügen' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Ben ist schon im Kader' })).toBeVisible()

  await page.getByRole('button', { name: 'Ben entfernen' }).click()
  await sheet(page).getByRole('button', { name: 'Entfernen' }).click()
  await expect(page.getByText('Noch keine Spieler.')).toBeVisible()
  await page.getByText('Entfernte Spieler (1)').click()
  await page.getByRole('button', { name: 'Zurückholen' }).click()
  await expect(page.getByRole('textbox', { name: 'Nummer von Ben' })).toHaveValue('1')

  await page.getByText('Mehrere Namen auf einmal einfügen').click()
  await page.getByLabel('Mehrere Namen').fill('Tim\nNoah, Ben')
  await page.getByRole('button', { name: 'Übernehmen' }).click()
  await expect(page.getByRole('status').filter({ hasText: '2 Spieler hinzugefügt' })).toBeVisible()
  await expect(page.locator('.klist:not(.arch) li')).toHaveCount(3)
})

test('Stil des Prototyps, Touch-Ziele, keine Fehler, Sicherheits-Header', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(e.message))
  const res = await page.goto('/')
  expect(res!.headers()['content-security-policy']).toContain("script-src 'self'")
  await expect(page.locator('header.top')).toContainText('SSV Ulm 1846')
  await page.evaluate(() => document.fonts.ready)
  expect(await page.evaluate(() => document.fonts.check('700 21px "Barlow Condensed"'))).toBe(true)

  await kaderAnlegen(page)
  await neuesSpiel(page, 'FC Stil')
  await besetzen(page, 0, 'Ben')

  // keine horizontale Scrollleiste, Bedienelemente mindestens 44 px hoch
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  const small = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('main button, main input, main select, header button')]
      .filter((el) => el.offsetParent)
      .map((el) => [el.getAttribute('aria-label') || el.textContent?.trim(), Math.round(el.getBoundingClientRect().height)] as const)
      .filter(([, h]) => h < 44),
  )
  expect(small).toEqual([])
  // Rasengrün fürs Spielfeld (gestreift wie im Prototyp)
  expect(await page.locator('.pitch').evaluate((el) => getComputedStyle(el).backgroundImage)).toContain('rgb(46, 122, 74)')
  expect(errors).toEqual([])
})
