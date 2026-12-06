import type { ReactNode } from 'react'

/** Spielfeld-Grafik (wie pitchSVG im Prototyp). Kinder werden über das Feld gelegt. */
export function PitchSvg({ flip, children }: { flip?: boolean; children?: ReactNode }) {
  return (
    <svg viewBox="0 0 100 120" preserveAspectRatio="none" aria-hidden="true">
      <g transform={flip ? 'translate(0 120) scale(1 -1)' : undefined}>
        <g fill="none" stroke="rgba(255,255,255,.85)" strokeWidth=".6">
          <path
            stroke="rgba(255,255,255,.25)"
            strokeDasharray="1.6 1.6"
            d="M22 0V120M36 0V120M64 0V120M78 0V120M0 48H100M0 72H100"
          />
          <rect x=".5" y=".5" width="99" height="119" />
          <path d="M0 18H100" />
          <circle cx="50" cy="18" r="14" />
          <rect x="22" y="92" width="56" height="27.5" />
          <rect x="36" y="110" width="28" height="9.5" />
          <path d="M37.8 92A15.5 15.5 0 0 1 62.2 92" />
        </g>
        <circle cx="50" cy="18" r=".9" fill="#fff" />
        <circle cx="50" cy="101.5" r=".9" fill="#fff" />
      </g>
      {children}
    </svg>
  )
}
