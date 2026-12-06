import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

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
  plugins: [
    react(),
    VitePWA({
      // Neue Version erst nach Rückfrage laden (nicht mitten im Spiel), siehe UpdateBar
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Spielbericht',
        short_name: 'Spielbericht',
        description: 'Digitaler Spielberichtsbogen für das Trainerteam',
        lang: 'de',
        dir: 'ltr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        theme_color: '#0b0e0c',
        background_color: '#ffffff',
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest}'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  preview: { headers: securityHeaders },
})
