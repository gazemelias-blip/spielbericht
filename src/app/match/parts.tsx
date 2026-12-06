import { useEffect, useState } from 'react'
import { PRE } from '../../domain/constants'
import { el, fmtClk } from '../../domain/match'
import type { Format, Period } from '../../domain/types'
import { ChangeField } from '../../components/Fields'

/** Formations-Chips mit Feld für eigene Formation (fchips im Prototyp). */
export function FormationChips({
  cur,
  n,
  onPick,
  onCustom,
  allowNone,
  label,
}: {
  cur: string
  n: Format
  onPick: (v: string) => void
  onCustom: (v: string) => void
  allowNone?: boolean
  label: string
}) {
  const pre = PRE[n]
  const custom = !!cur && !pre.includes(cur)
  const example = n === 7 ? '1-3-2' : n === 9 ? '4-2-2' : n === 11 ? '5-3-2' : '1-1-2'
  return (
    <div className="fchips" role="group" aria-label={label}>
      {pre.map((x) => (
        <button type="button" key={x} className={x === cur ? 'on' : ''} aria-pressed={x === cur} onClick={() => onPick(x)}>
          {x}
        </button>
      ))}
      <ChangeField value={custom ? cur : ''} onCommit={onCustom} placeholder={`Andere, z. B. ${example}`} aria-label={`${label}: eigene Formation`} />
      {allowNone && cur && (
        <button type="button" onClick={() => onPick('')}>
          keine
        </button>
      )}
    </div>
  )
}

/** Laufende Spieluhr; aktualisiert sich jede Sekunde. */
export function ClockText({ p, dauer }: { p: Period; dauer: number }) {
  const [, tick] = useState(0)
  useEffect(() => {
    if (!p.clk.run) return
    const t = setInterval(() => tick((x) => x + 1), 1000)
    return () => clearInterval(t)
  }, [p.clk.run])
  const ms = el(p)
  return (
    <span id="clkt" className={ms >= dauer * 60000 ? 'over' : ''} aria-label="Spieluhr" role="timer">
      {fmtClk(ms)}
    </span>
  )
}
