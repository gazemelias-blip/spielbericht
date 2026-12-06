import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/** Sicherheits-Header aus vercel.json auch lokal in `vite preview` setzen (für Tests). */
const vercel = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8')) as {
  headers: { source: string; headers: { key: string; value: string }[] }[]
}
const securityHeaders = Object.fromEntries(
  vercel.headers.filter((h) => h.source === '/(.*)').flatMap((h) => h.headers.map((x) => [x.key, x.value])),
)
delete securityHeaders['Strict-Transport-Security']
securityHeaders['Content-Security-Policy'] = securityHeaders['Content-Security-Policy'].replace('; upgrade-insecure-requests', '')

export default defineConfig({
  plugins: [react()],
  preview: { headers: securityHeaders },
})
