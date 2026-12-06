/** Kader: Spieler anlegen, umbenennen, entfernen (kaderHTML im Prototyp). */
import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ChangeField } from '../../components/Fields'
import { addPlayer, addPlayers, updatePlayer } from '../../db/actions'
import type { Player } from '../../db/assemble'
import { useApp } from '../context'

export function KaderPage() {
  const { ctx, data, toast, confirm } = useApp()
  const { active, players } = data.roster
  const archived = [...players.values()].filter((p) => p.archived && p.name).sort((a, b) => a.name.localeCompare(b.name, 'de'))
  const [nr, setNr] = useState('')
  const [name, setName] = useState('')
  const [bulk, setBulk] = useState('')
  const nameRef = useRef<HTMLInputElement>(null)

  /** Gleichnamigen ehemaligen Spieler zurückholen statt doppelt anzulegen – so bleibt die Statistik zusammen. */
  const findArchived = (n: string) => archived.find((p) => p.name === n)

  async function add(e: FormEvent) {
    e.preventDefault()
    const n = name.trim()
    if (!n) return
    if (active.some((p) => p.name === n)) {
      toast(n + ' ist schon im Kader')
      return
    }
    const old = findArchived(n)
    if (old) await updatePlayer(ctx, old.id, { archived: false, ...(nr.trim() ? { nr: nr.trim() } : {}) })
    else await addPlayer(ctx, n, nr)
    setName('')
    setNr('')
    nameRef.current?.focus()
  }

  async function addBulk() {
    const names = bulk
      .split(/\n|,|;/)
      .map((x) => x.trim())
      .filter(Boolean)
    const seen = new Set(active.map((p) => p.name))
    const fresh: string[] = []
    let k = 0
    for (const n of names) {
      if (seen.has(n)) continue
      seen.add(n)
      const old = findArchived(n)
      if (old) await updatePlayer(ctx, old.id, { archived: false })
      else fresh.push(n)
      k++
    }
    if (fresh.length) await addPlayers(ctx, fresh)
    setBulk('')
    toast(k + ' Spieler hinzugefügt')
  }

  const remove = (p: Player) =>
    confirm({
      title: 'Spieler entfernen?',
      text: `${p.name} wird aus dem Kader entfernt. Bestehende Spielberichte bleiben unverändert.`,
      yes: 'Entfernen',
      onYes: () => updatePlayer(ctx, p.id, { archived: true }),
    })

  return (
    <>
      <div className="lhead">
        <div>
          <h1>Kader</h1>
          <div className="mut">
            Diese Spieler stehen beim Aufstellen zur Auswahl. Gastspieler kannst du im Spiel direkt eintippen.
          </div>
        </div>
      </div>
      <p className="mut" style={{ fontSize: 14, margin: '8px 0 0' }}>
        Bitte nur Vorname oder Kürzel und Rückennummer eintragen – keine weiteren Daten zu den Kindern.
      </p>
      <form className="addrow" onSubmit={add}>
        <input placeholder="Nr." inputMode="numeric" aria-label="Rückennummer" value={nr} onChange={(e) => setNr(e.target.value)} maxLength={4} />
        <input
          ref={nameRef}
          placeholder="Name, z. B. Max E."
          aria-label="Name"
          autoComplete="off"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
        />
        <button className="btn pri">Hinzufügen</button>
      </form>
      <details style={{ marginTop: 10 }}>
        <summary className="mut" style={{ cursor: 'pointer', minHeight: 44, display: 'flex', alignItems: 'center' }}>
          Mehrere Namen auf einmal einfügen
        </summary>
        <textarea placeholder="Ein Name pro Zeile" aria-label="Mehrere Namen" value={bulk} onChange={(e) => setBulk(e.target.value)} />
        <div className="row" style={{ marginTop: 8 }}>
          <button type="button" className="btn" onClick={addBulk}>
            Übernehmen
          </button>
        </div>
      </details>
      <ul className="klist">
        {active.map((p) => (
          <li key={p.id}>
            <ChangeField
              value={p.nr}
              inputMode="numeric"
              aria-label={`Nummer von ${p.name}`}
              maxLength={4}
              onCommit={(v) => updatePlayer(ctx, p.id, { nr: v.trim() })}
            />
            <ChangeField
              value={p.name}
              aria-label="Name"
              maxLength={40}
              onCommit={(v) => {
                const t = v.trim()
                if (!t) return false
                return updatePlayer(ctx, p.id, { name: t })
              }}
            />
            <button type="button" className="x" aria-label={`${p.name} entfernen`} onClick={() => remove(p)}>
              ×
            </button>
          </li>
        ))}
      </ul>
      {!active.length && (
        <p className="none" style={{ marginTop: 12 }}>
          Noch keine Spieler. Trag oben den ersten Namen ein.
        </p>
      )}
      {archived.length > 0 && (
        <details style={{ marginTop: 18 }}>
          <summary className="mut" style={{ cursor: 'pointer', minHeight: 44, display: 'flex', alignItems: 'center' }}>
            Entfernte Spieler ({archived.length})
          </summary>
          <ul className="klist arch">
            {archived.map((p) => (
              <li key={p.id}>
                <span className="mut">{p.nr}</span>
                <span>{p.name}</span>
                <button type="button" className="btn" onClick={() => updatePlayer(ctx, p.id, { archived: false })}>
                  Zurückholen
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  )
}
