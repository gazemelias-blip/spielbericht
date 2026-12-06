import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test.describe('Vorschau Phase 1', () => {
  test('Startseite im Stil des Prototyps', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Spielberichte' })).toBeVisible()
    await expect(page.locator('header.top')).toContainText('SSV Ulm 1846')
    // Schriften lokal geladen (kein Google Fonts)
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => document.fonts.check('700 21px "Barlow Condensed"'))).toBe(true)
    // Touch-Ziele mindestens 44 px hoch
    for (const b of await page.getByRole('button', { name: /herunterladen/ }).all()) {
      const box = await b.boundingBox()
      expect(box!.height).toBeGreaterThanOrEqual(44)
    }
    // keine horizontale Scrollleiste
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })

  test('PDF wird als Datei heruntergeladen', async ({ page }) => {
    await page.goto('/')
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Beispiel-PDF herunterladen' }).click()])
    expect(dl.suggestedFilename()).toBe('Spielbericht U13 - FC Musterstadt 2026-09-14.pdf')
    const buf = await readFile((await dl.path())!)
    expect(buf.subarray(0, 8).toString('latin1')).toBe('%PDF-1.4')
    expect(buf.subarray(-5).toString('latin1')).toBe('%%EOF')
    await expect(page.getByRole('status').filter({ hasText: 'PDF gespeichert' })).toBeVisible()
  })

  test('CSV wird als Datei heruntergeladen', async ({ page }) => {
    await page.goto('/')
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Beispiel-CSV herunterladen' }).click()])
    expect(dl.suggestedFilename()).toBe('Statistik U13.csv')
    const text = await readFile((await dl.path())!, 'utf8')
    expect(text.startsWith('﻿Spieler;Spiele im Kader;Einsätze;Minuten;Anteil %;Tore;Vorlagen\r\n')).toBe(true)
  })

  test('keine Konsolenfehler, Sicherheits-Header aktiv', async ({ page }) => {
    const errors: string[] = []
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    page.on('pageerror', (e) => errors.push(e.message))
    const res = await page.goto('/')
    expect(res!.headers()['content-security-policy']).toContain("script-src 'self'")
    await page.evaluate(() => document.fonts.ready)
    await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Beispiel-PDF herunterladen' }).click()])
    expect(errors).toEqual([])
  })

  test('PDF entsteht auch ohne Netz', async ({ page, context }) => {
    await page.goto('/')
    await context.setOffline(true)
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Beispiel-PDF herunterladen' }).click()])
    const buf = await readFile((await dl.path())!)
    expect(buf.subarray(0, 8).toString('latin1')).toBe('%PDF-1.4')
    await context.setOffline(false)
  })
})
