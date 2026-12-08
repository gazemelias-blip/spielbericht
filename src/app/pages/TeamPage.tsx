/** Team: online anlegen, Links für Trainer und Leitung teilen, Team wechseln. */
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import type { Role } from '../../db/db'
import { createLink, publishTeam, remoteError, storedLink } from '../../db/remote'
import { setCurrentTeam, useTeams } from '../../db/team'
import { useApp } from '../context'

const ROLES: { role: Role; title: string; text: string }[] = [
  { role: 'trainer', title: 'Link fürs Trainerteam', text: 'Wer diesen Link öffnet, kann Spiele eintragen und ändern.' },
  { role: 'leitung', title: 'Link für die Leitung', text: 'Wer diesen Link öffnet, kann alles lesen, aber nichts ändern.' },
]

export function TeamPage() {
  const { team, toast } = useApp()
  const teams = useTeams() ?? []
  const [busy, setBusy] = useState(false)

  async function publish() {
    setBusy(true)
    try {
      await publishTeam(team)
      toast('Team ist online')
    } catch (e) {
      toast(remoteError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="lhead">
        <div>
          <h1>Team {team.name}</h1>
          <div className="mut">
            {!team.remote ? 'Nur auf diesem Gerät gespeichert' : team.role === 'leitung' ? 'Du kannst mitlesen' : 'Du bist Trainer in diesem Team'}
          </div>
        </div>
      </div>
      {!team.remote ? (
        <div className="ro">
          <p style={{ margin: '0 0 10px' }}>
            Lege das Team online an, um es mit dem Trainerteam und der Leitung zu teilen. Niemand braucht ein Konto oder eine E-Mail-Adresse – geteilt wird
            über zwei geheime Links.
          </p>
          <button type="button" className="btn pri" disabled={busy} onClick={publish}>
            Team online anlegen
          </button>
        </div>
      ) : team.role === 'trainer' ? (
        <div className="links">
          {ROLES.map((r) => (
            <LinkCard key={r.role} teamId={team.id} {...r} />
          ))}
          <p className="mut" style={{ fontSize: 13, margin: 0 }}>
            Links wie ein Passwort behandeln. Ist einer in falsche Hände geraten, erstelle einen neuen – der alte funktioniert dann nicht mehr.
          </p>
        </div>
      ) : null}
      {teams.length > 1 && (
        <div style={{ marginTop: 22 }}>
          <h3>Teams auf diesem Gerät</h3>
          <div className="fchips" role="group" aria-label="Team wählen">
            {teams.map((t) => (
              <button type="button" key={t.id} className={t.id === team.id ? 'on' : ''} aria-pressed={t.id === team.id} onClick={() => void setCurrentTeam(t.id)}>
                {t.name}
                {t.role === 'leitung' ? ' (lesen)' : ''}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  )
}

function LinkCard({ teamId, role, title, text }: { teamId: string; role: Role; title: string; text: string }) {
  const { toast, confirm } = useApp()
  const link = useLiveQuery(() => storedLink(teamId, role), [teamId, role])
  const [busy, setBusy] = useState(false)

  async function make() {
    setBusy(true)
    try {
      await createLink(teamId, role)
      toast('Neuer Link erstellt')
    } catch (e) {
      toast(remoteError(e))
    } finally {
      setBusy(false)
    }
  }

  async function share(url: string) {
    try {
      if (navigator.share) await navigator.share({ title: 'Spielbericht', text: title, url })
      else {
        await navigator.clipboard.writeText(url)
        toast('Link kopiert')
      }
    } catch (e) {
      if ((e as DOMException)?.name !== 'AbortError') toast('Teilen nicht möglich')
    }
  }

  return (
    <div className="ro">
      <b>{title}</b>
      <p className="mut" style={{ margin: '2px 0 10px', fontSize: 14 }}>
        {text}
      </p>
      <div className="row">
        {link ? (
          <>
            <button type="button" className="btn pri" onClick={() => void share(link)}>
              Link teilen
            </button>
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() =>
                confirm({
                  title: 'Neuen Link erstellen?',
                  text: 'Der bisherige Link funktioniert danach nicht mehr. Wer schon beigetreten ist, bleibt im Team.',
                  yes: 'Neuer Link',
                  onYes: make,
                })
              }
            >
              Neuer Link
            </button>
          </>
        ) : (
          <button type="button" className="btn pri" disabled={busy} onClick={make}>
            Link erstellen
          </button>
        )}
      </div>
    </div>
  )
}
