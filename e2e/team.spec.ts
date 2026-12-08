import { expect, test } from '@playwright/test'

const TEAM = 'cccccccc-0000-4000-8000-000000000003'

test('Team ohne Netz: verständlicher Hinweis statt Fehler', async ({ page, context }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Team', exact: true }).click()
  await expect(page.getByText('Nur auf diesem Gerät gespeichert')).toBeVisible()
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Team online anlegen' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Dafür brauchst du eine Internetverbindung.' })).toBeVisible()
  await context.setOffline(false)
})

test('Beitreten per Leitungs-Link: Team wird gewählt, nur lesen, Link verschwindet aus der Adresse', async ({ page }) => {
  // Server nachgestellt (echter Server: siehe tests/live und supabase/tests/rls_test.sql)
  const calls: string[] = []
  await page.route('**/auth/v1/signup**', (r) => {
    calls.push('signup')
    const now = Math.floor(Date.now() / 1000)
    return r.fulfill({
      json: {
        access_token: 'test',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: now + 3600,
        refresh_token: 'test',
        user: { id: '00000000-0000-4000-8000-0000000000d4', aud: 'authenticated', role: 'authenticated', is_anonymous: true, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
      },
    })
  })
  await page.route('**/rest/v1/rpc/join_team', async (r) => {
    calls.push('join:' + JSON.parse(r.request().postData() || '{}').p_token)
    return r.fulfill({ json: [{ team_id: TEAM, name: 'U13 NLZ', role: 'leitung' }] })
  })

  await page.goto('/beitreten#geheim123')
  await expect(page.getByRole('heading', { name: 'Spielberichte' })).toBeVisible()
  expect(calls).toEqual(['signup', 'join:geheim123'])
  expect(page.url()).not.toContain('geheim123')
  await expect(page.locator('header .st')).toHaveText('Nur lesen')
  await expect(page.getByText('Du hast hier nur Leserechte.')).toBeVisible()
  await page.getByRole('button', { name: 'Team', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Team U13 NLZ' })).toBeVisible()
  // leeres Start-Team wurde aufgeräumt → keine Teamauswahl nötig
  await expect(page.getByRole('group', { name: 'Team wählen' })).toHaveCount(0)
})

test('ungültiger Link: klare Meldung', async ({ page }) => {
  await page.route('**/auth/v1/signup**', (r) =>
    r.fulfill({ json: { access_token: 't', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 't', user: { id: '00000000-0000-4000-8000-0000000000e5', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } } }),
  )
  await page.route('**/rest/v1/rpc/join_team', (r) => r.fulfill({ status: 404, json: { code: 'P0002', message: 'Link ungültig oder abgelaufen' } }))
  await page.goto('/beitreten#alt')
  await expect(page.getByRole('heading', { name: 'Beitreten nicht möglich' })).toBeVisible()
  await expect(page.getByText('Dieser Link ist ungültig')).toBeVisible()
})
