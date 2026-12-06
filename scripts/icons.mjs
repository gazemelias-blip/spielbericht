// Erzeugt die App-Icons (PNG) aus dem Spielfeld-Symbol. Aufruf: node scripts/icons.mjs
import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'

const pitch = `<g fill="none" stroke="#fff" stroke-width="2.6"><rect x="12" y="8" width="40" height="48" rx="1"/><path d="M12 32h40"/><circle cx="32" cy="32" r="7"/><path d="M23 8v7h18V8M23 56v-7h18v7"/></g>`
// rund für Browser/Android "any", vollflächig für iOS und "maskable" (Inhalt in der sicheren Zone)
const rounded = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#2e7a4a"/>${pitch}</svg>`
const full = (scale) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#2e7a4a"/><g transform="translate(32 32) scale(${scale}) translate(-32 -32)">${pitch}</g></svg>`

const out = [
  ['public/pwa-192.png', 192, rounded],
  ['public/pwa-512.png', 512, rounded],
  ['public/maskable-512.png', 512, full(0.72)],
  ['public/apple-touch-icon.png', 180, full(0.86)],
]

const browser = await chromium.launch()
const page = await browser.newPage({ deviceScaleFactor: 1 })
for (const [file, size, svg] of out) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`)
  writeFileSync(file, await page.screenshot({ omitBackground: true }))
  console.log(file)
}
await browser.close()
