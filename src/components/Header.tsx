import { CLUB } from '../domain/constants'

export function Header({ status, onBack }: { status: string; onBack?: () => void }) {
  return (
    <header className="top">
      <button className="ib" aria-label="Zurück" hidden={!onBack} onClick={onBack}>
        ‹
      </button>
      <div className="brand">
        <b>Spielbericht</b>
        <span>{CLUB} · Nachwuchs</span>
      </div>
      <span className="st" role="status">
        {status}
      </span>
    </header>
  )
}
