/** Saisonstatistik mit Mannschafts- und Saison-Filter (statsHTML im Prototyp). */
import { useState } from 'react'
import { statsCSV, statsFileName } from '../../domain/csv'
import { seasonData, seasonOf } from '../../domain/season'
import { saveFile } from '../../lib/download'
import { useApp } from '../context'

/** Filter bleibt erhalten, solange die App offen ist (wie S.statTeam im Prototyp). */
const memo: { team?: string; season?: string } = {}

const byName = (a: string, b: string) => a.localeCompare(b, 'de')

export function StatsPage() {
  const { data, toast } = useApp()
  const L = data.roster.label

  // Saison (neu gegenüber dem Prototyp): nur anzeigen, wenn es mehrere gibt
  const seasons = [...new Set(data.matches.map((m) => seasonOf(m.datum)).filter(Boolean))].sort().reverse()
  const [seasonSel, setSeason] = useState<string>(memo.season ?? seasons[0] ?? '')
  const season = seasonSel && !seasons.includes(seasonSel) ? (seasons[0] ?? '') : seasonSel
  const inSeason = seasons.length > 1 && season ? data.matches.filter((m) => seasonOf(m.datum) === season) : data.matches

  const cnt: Record<string, number> = {}
  for (const m of inSeason) if (m.mannschaft) cnt[m.mannschaft] = (cnt[m.mannschaft] || 0) + 1
  const teams = Object.keys(cnt).sort(byName)
  const defTeam = teams.length > 1 ? [...teams].sort((a, b) => cnt[b] - cnt[a])[0] : ''
  const [teamSel, setTeam] = useState<string | undefined>(memo.team)
  const team = teamSel === undefined || (teamSel && !cnt[teamSel]) ? defTeam : teamSel

  const d = seasonData(inSeason, team, L)
  const r = d.rec
  const seasonTxt = seasons.length > 1 && season ? ' · Saison ' + season : ''

  async function csv() {
    try {
      const res = await saveFile(statsFileName(team, seasons.length > 1 ? season : ''), statsCSV(d, L), 'text/csv;charset=utf-8')
      toast(res === 'cancelled' ? 'Export abgebrochen' : res === 'shared' ? 'CSV übergeben' : 'CSV gespeichert')
    } catch {
      toast('CSV konnte nicht gespeichert werden')
    }
  }

  const artTable = (rows: [string, number][], empty: string) =>
    rows.length ? (
      <table>
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k}>
              <td>{k}</td>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    ) : (
      <div className="none">{empty}</div>
    )

  return (
    <>
      <div className="lhead">
        <div>
          <h1>Statistik</h1>
          <div className="mut">
            {d.ms.length} {d.ms.length === 1 ? 'Spiel' : 'Spiele'}
            {team ? ' · ' + team : ' · alle Mannschaften'}
            {seasonTxt}
          </div>
        </div>
        {d.P.length > 0 && (
          <div className="row">
            <button type="button" className="btn" onClick={csv}>
              Als CSV exportieren
            </button>
          </div>
        )}
      </div>
      {seasons.length > 1 && (
        <div className="fchips" role="group" aria-label="Saison">
          {seasons.map((s) => (
            <button
              type="button"
              key={s}
              className={s === season ? 'on' : ''}
              aria-pressed={s === season}
              onClick={() => {
                memo.season = s
                setSeason(s)
              }}
            >
              {s}
            </button>
          ))}
          <button
            type="button"
            className={!season ? 'on' : ''}
            aria-pressed={!season}
            onClick={() => {
              memo.season = ''
              setSeason('')
            }}
          >
            Alle Saisons
          </button>
        </div>
      )}
      {teams.length > 1 && (
        <div className="fchips" role="group" aria-label="Mannschaft">
          {['', ...teams].map((t) => (
            <button
              type="button"
              key={t}
              className={t === team ? 'on' : ''}
              aria-pressed={t === team}
              onClick={() => {
                memo.team = t
                setTeam(t)
              }}
            >
              {t || 'Alle'}
            </button>
          ))}
        </div>
      )}
      {!d.ms.length ? (
        <div className="none">Noch keine Spiele eingetragen.</div>
      ) : (
        <div className="sum">
          {r.n > 0 && (
            <div className="fin">
              <div>
                <span>Bilanz S – U – N</span>
                <strong>
                  {r.w}–{r.d}–{r.l}
                </strong>
              </div>
              <div>
                <span>Tore</span>
                <strong>
                  {r.gf} : {r.ga}
                </strong>
              </div>
            </div>
          )}
          <div>
            <h3>Spieler</h3>
            {d.P.length ? (
              <>
                <div className="scroll">
                  <table className="stt">
                    <thead>
                      <tr>
                        <th>Spieler</th>
                        <th>Einsätze</th>
                        <th>Min.</th>
                        <th>Tore</th>
                        <th>Vorl.</th>
                        <th>Anteil</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.P.map((x) => {
                        const pc = x.poss ? Math.round((x.min / x.poss) * 100) : 0
                        return (
                          <tr key={x.n}>
                            <td>{L(x.n)}</td>
                            <td>
                              {x.ein}/{x.sp}
                            </td>
                            <td>{Math.round(x.min)}</td>
                            <td>{x.g}</td>
                            <td>{x.a}</td>
                            <td style={{ textAlign: 'left' }}>
                              <span className="sbar">
                                <i style={{ width: pc + '%' }} />
                              </span>
                              {pc} %
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="mut" style={{ fontSize: 13, margin: '6px 0 0' }}>
                  Einsätze = gespielt / im Kader. Anteil = Minuten im Verhältnis zur möglichen Spielzeit in diesen Spielen.
                </p>
              </>
            ) : (
              <div className="none">Sobald Aufstellungen eingetragen sind, siehst du hier Minuten, Tore und Vorlagen pro Spieler.</div>
            )}
          </div>
          <div className="cols2">
            <div>
              <h3>Tore nach Entstehung</h3>
              {artTable(d.aU, 'Noch keine eigenen Tore.')}
            </div>
            <div>
              <h3>Gegentore nach Entstehung</h3>
              {artTable(d.aT, 'Keine Gegentore.')}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
