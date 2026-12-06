/** Übersicht eines Spiels (sumHTML im Prototyp). */
import { useNavigate } from 'react-router'
import { againstArt, isEmpty, perOf, playTime, score, scorers, total, usedF } from '../../domain/match'
import { buildPDF, fileName } from '../../domain/pdf/report'
import type { Match } from '../../domain/types'
import { clone } from '../../domain/util'
import { TextArea } from '../../components/Fields'
import { deleteMatch, setMeta } from '../../db/actions'
import { saveFile } from '../../lib/download'
import { useApp } from '../context'

export function SummaryView({ m }: { m: Match }) {
  const { ctx, data, toast, confirm } = useApp()
  const nav = useNavigate()
  const L = data.roster.label
  const A = m.abschnitte
  const pt = playTime(m, L)
  const sc = scorers(m)
  const ga = againstArt(m)
  const max = A * m.dauer
  const uf = usedF(m)

  async function pdf() {
    let bytes: Uint8Array<ArrayBuffer>
    try {
      bytes = buildPDF(clone(m), L)
    } catch {
      toast('PDF konnte nicht erstellt werden')
      return
    }
    try {
      const r = await saveFile(fileName(m), bytes, 'application/pdf')
      toast(r === 'cancelled' ? 'Export abgebrochen' : r === 'shared' ? 'PDF übergeben' : 'PDF gespeichert')
    } catch {
      toast('PDF konnte nicht gespeichert werden')
    }
  }

  return (
    <div className="sum">
      <div className="fin">
        {uf.map((f) => {
          const [a, b] = total(m, f)
          return (
            <div key={f}>
              <span>Endstand{uf.length > 1 ? ' Team ' + f : ''}</span>
              <strong>
                {a} : {b}
              </strong>
            </div>
          )
        })}
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Team</th>
              {Array.from({ length: A }, (_, k) => (
                <th key={k}>
                  {k + 1}/{A}
                </th>
              ))}
              <th>Gesamt</th>
            </tr>
          </thead>
          <tbody>
            {uf.map((f) => (
              <tr key={f}>
                <td>
                  <b>{f}</b>
                </td>
                {Array.from({ length: A }, (_, k) => {
                  const p = perOf(m, f, k + 1)
                  const s = score(p)
                  return <td key={k}>{isEmpty(p) ? '–' : s[0] + ':' + s[1]}</td>
                })}
                <td>
                  <b>{total(m, f).join(':')}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="cols2">
        <div>
          <h3>Torschützen</h3>
          {sc.length ? (
            <table>
              <thead>
                <tr>
                  <th>Spieler</th>
                  <th>Tore</th>
                  <th>Vorlagen</th>
                </tr>
              </thead>
              <tbody>
                {sc.map((r) => (
                  <tr key={r.n}>
                    <td>{L(r.n)}</td>
                    <td>{r.g}</td>
                    <td>{r.a}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="none">Noch keine eigenen Tore.</div>
          )}
        </div>
        <div>
          <h3>Gegentore nach Entstehung</h3>
          {ga.length ? (
            <table>
              <tbody>
                {ga.map(([k, v]) => (
                  <tr key={k}>
                    <td>{k}</td>
                    <td>{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="none">Keine Gegentore.</div>
          )}
        </div>
      </div>
      <div>
        <h3>Einsatzzeiten</h3>
        <div className="pt">
          {pt.length ? (
            pt.map((r) => (
              <div className="pr" key={r.n}>
                <span>{L(r.n)}</span>
                <span className="bar">
                  <i style={{ width: Math.min(100, (r.min / max) * 100).toFixed(1) + '%' }} />
                </span>
                <em>{r.min ? `${r.ap ? '≈ ' : ''}${Math.round(r.min)} Min. · ${r.per.size}/${A}` : 'nicht eingesetzt'}</em>
              </div>
            ))
          ) : (
            <div className="none">Sobald eine Aufstellung steht, siehst du hier die Minuten pro Spieler.</div>
          )}
        </div>
        {pt.some((r) => r.ap) && (
          <p className="mut" style={{ fontSize: 13 }}>
            ≈ Wechsel ohne Minute zählen als Mitte des Abschnitts.
          </p>
        )}
      </div>
      <div>
        <h3>Notizen zum Spiel</h3>
        <TextArea
          key={m.id}
          aria-label="Notizen zum Spiel"
          placeholder="Vorgaben, Halbzeitansprache, Fazit …"
          value={m.notiz}
          onCommit={(v) => setMeta(ctx, m, 'notiz', v)}
        />
      </div>
      <div className="exp">
        <button type="button" className="btn pri" onClick={pdf}>
          PDF exportieren
        </button>
        <span className="mut" style={{ fontSize: 14 }}>
          Übersicht + alle Abschnitte im Layout eures Bogens
        </span>
      </div>
      <div>
        <button
          type="button"
          className="btn danger"
          onClick={() =>
            confirm({
              title: 'Spiel löschen?',
              text: `${m.gegner || 'Dieses Spiel'} wird mit allen Abschnitten gelöscht. Das lässt sich nicht rückgängig machen.`,
              onYes: async () => {
                await deleteMatch(ctx, m)
                nav('/')
              },
            })
          }
        >
          Spiel löschen
        </button>
      </div>
    </div>
  )
}
