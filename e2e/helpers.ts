import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'

export const KADER: [string, string][] = [
  ['1', 'Ben'],
  ['7', 'Luca'],
  ['9', 'Max E.'],
  ['4', 'Aaron'],
  ['10', 'Leon'],
  ['3', 'Tim'],
  ['5', 'Noah'],
  ['8', 'Elias'],
]

/** Kader über die Oberfläche anlegen (von der Startseite aus) und zurück. */
export async function kaderAnlegen(page: Page, kader = KADER) {
  await page.getByRole('button', { name: 'Kader', exact: true }).click()
  const form = page.locator('form.addrow')
  for (const [nr, name] of kader) {
    await form.getByLabel('Rückennummer').fill(nr)
    await form.getByLabel('Name').fill(name)
    await form.getByRole('button', { name: 'Hinzufügen' }).click()
    await expect(page.getByRole('textbox', { name: `Nummer von ${name}` })).toHaveValue(nr)
  }
  await page.getByRole('button', { name: 'Zurück' }).click()
}

/** Neues Spiel anlegen: ein Team, zwei Abschnitte. */
export async function neuesSpiel(page: Page, gegner: string) {
  await page.getByRole('button', { name: '+ Neues Spiel' }).first().click()
  const g = page.getByRole('textbox', { name: 'Gegner', exact: true })
  await expect(g).toBeFocused()
  await g.fill(gegner)
  await page.getByRole('combobox', { name: 'Teams / Felder' }).selectOption('1')
  await page.getByRole('combobox', { name: 'Abschnitte' }).selectOption('2')
  await page.locator('details.meta > summary').click()
  await expect(page.getByRole('button', { name: /^Abschnitt 2 von 2/ })).toBeVisible()
}

export const sheet = (page: Page) => page.getByRole('dialog')

/** Position antippen und Spieler aus dem Sheet wählen. */
export async function besetzen(page: Page, pos: number, name: string) {
  await page.getByRole('button', { name: pos === 0 ? /^Torwart/ : new RegExp(`^Position ${pos}[: ]`) }).click()
  await sheet(page).getByRole('button', { name, exact: true }).click()
  await expect(sheet(page)).toBeHidden()
}
