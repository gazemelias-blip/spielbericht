/**
 * Datei herunterladen – ersetzt window.claude.use('downloads') aus dem Prototyp.
 *
 * Normalfall: Blob + <a download>. In der installierten iPhone-App (Homescreen) öffnet iOS
 * heruntergeladene Dateien in einer Vorschau ohne Zurück-Knopf; dort nehmen wir den
 * Teilen-Dialog („In Dateien sichern“), sofern verfügbar.
 */
export type SaveResult = 'downloaded' | 'shared' | 'cancelled'

const isIOS = (): boolean =>
  /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

const isStandalone = (): boolean =>
  matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

export async function saveFile(name: string, data: Uint8Array<ArrayBuffer> | string, type: string): Promise<SaveResult> {
  const blob = new Blob([data], { type })
  if (isIOS() && isStandalone() && typeof navigator.canShare === 'function') {
    const file = new File([blob], name, { type })
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: name })
        return 'shared'
      } catch (e) {
        if ((e as DOMException)?.name === 'AbortError') return 'cancelled'
        // sonst: normaler Download als Rückfall
      }
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
  return 'downloaded'
}
