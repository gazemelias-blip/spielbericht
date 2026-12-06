/** Ein Abschnitt: Spielstand, Uhr, Aktionen, Formation, Feld, Bank, Ereignisse (perHTML im Prototyp). */
import { events, hasLU, liveMin, clkUsed, newPer, perOf, playTime, score, sim, total } from '../../domain/match'
import type { Match } from '../../domain/types'
import { mtxt, spots, validF } from '../../domain/util'
import { TextArea } from '../../components/Fields'
import { PitchSvg } from '../../components/PitchSvg'
import { copyFromMatch, copyFromPeriod, resetClock, setFormation, setOppFormation, setPeriodNote, toggleClock } from '../../db/actions'
import type { At } from '../../db/actions'
import { useApp } from '../context'
import { GoalSheet, SlotSheet, SquadSheet, SubSheet } from '../sheets/MatchSheets'
import { ClockText, FormationChips } from './parts'

export function PeriodView({ m, at }: { m: Match; at: At }) {
  const app = useApp()
  const { ctx, data, openSheet, toast, confirm } = app
  const { label: L, ini } = data.roster
  const f = at.feld
  const i = at.per
  const A = m.abschnitte
  const n = m.format
  const p = perOf(m, f, i) || newPer(m)
  const { cur, si } = sim(m, p)
  const [a, b] = score(p)
  const [ta, tb] = total(m, f)
  const sp = spots(p.f, n)
  const lab = `${i}/${A}${m.felder.length > 1 ? ' · Team ' + f : ''}`
  let src: number | null = null
  for (let k = i - 1; k >= 1; k--)
    if (hasLU(perOf(m, f, k))) {
      src = k
      break
    }
  const last =
    i === 1 && !hasLU(p)
      ? data.matches
          .filter((x) => x.id !== m.id && +x.format === n && hasLU(perOf(x, f, 1)))
          .sort((x, y) => (y.datum || '').localeCompare(x.datum || '') || (y.created || 0) - (x.created || 0))[0] || null
      : null
  const pm = Object.fromEntries(playTime(m, L).map((r) => [r.n, r.min]))
  const run = p.clk.run
  const bench = m.squads[f].filter((x) => !cur.includes(x))
  const ev = events(p)
  const minNow = () => (clkUsed(p) ? String(liveMin(p)) : '')

  const custom = (key: 'f' | 'gf') => (raw: string) => {
    const v = raw.trim().replace(/[–\s.]+/g, '-')
    if (!v) return
    if (!validF(v, n)) {
      toast(`Formation muss ${n - 1} Feldspieler ergeben`)
      return
    }
    if (key === 'f') setFormation(ctx, m, at, v)
    else setOppFormation(ctx, m, at, v, false)
  }

  const openGoal = (us: boolean) =>
    openSheet((close) => <GoalSheet matchId={m.id} at={at} init={{ us, min: minNow() }} close={close} />)
  const openSub = (inn?: string) =>
    openSheet((close) => <SubSheet matchId={m.id} at={at} init={{ min: minNow(), in: inn }} close={close} />)

  return (
    <div className="pgrid">
      <div>
        <div className="board">
          <div className="lb">
            <b>{lab}</b>Spielstand
          </div>
          <strong aria-label={`Spielstand ${a} zu ${b}`}>
            {a} : {b}
          </strong>
          <div className="tot">
            <b>
              {ta} : {tb}
            </b>
            gesamt
          </div>
          <div className="clkrow">
            <ClockText p={p} dauer={m.dauer} />
            <span className="clkl">{run ? 'läuft' : clkUsed(p) ? 'pausiert' : 'Spieluhr'}</span>
            <span className="cbs">
              {!run && clkUsed(p) && (
                <button
                  type="button"
                  className="cb ghost"
                  onClick={() =>
                    confirm({
                      title: 'Spieluhr zurücksetzen?',
                      text: 'Die Zeit dieses Abschnitts springt auf 00:00. Eingetragene Tore und Wechsel bleiben.',
                      yes: 'Zurücksetzen',
                      onYes: () => resetClock(ctx, m, at),
                    })
                  }
                >
                  Reset
                </button>
              )}
              <button type="button" className={'cb' + (run ? ' pause' : '')} onClick={() => toggleClock(ctx, m, at)}>
                {run ? 'Pause' : clkUsed(p) ? 'Weiter' : 'Start'}
              </button>
            </span>
          </div>
        </div>
        <div className="acts">
          <button type="button" className="big" onClick={() => openGoal(true)}>
            + Tor
          </button>
          <button type="button" className="big them" onClick={() => openGoal(false)}>
            + Gegentor
          </button>
          <button type="button" className="big sub" onClick={() => openSub()}>
            Wechsel
          </button>
        </div>
        <div className="fh">
          <h3>Eigene Formation</h3>
          <span>Position antippen</span>
        </div>
        <FormationChips label="Eigene Formation" cur={p.f} n={n} onPick={(v) => setFormation(ctx, m, at, v)} onCustom={custom('f')} />
        {!hasLU(p) && src && (
          <button
            type="button"
            className="copy"
            onClick={async () => {
              await copyFromPeriod(ctx, m, at, src!)
              toast('Aufstellung übernommen')
            }}
          >
            Aufstellung aus {src}/{A} übernehmen
          </button>
        )}
        {last && (
          <button
            type="button"
            className="copy"
            onClick={async () => {
              await copyFromMatch(ctx, m, at, last)
              toast('Startaufstellung übernommen')
            }}
          >
            Startaufstellung vom letzten Spiel übernehmen{last.gegner ? ' (vs. ' + last.gegner + ')' : ''}
          </button>
        )}
        <div className="pitch">
          <PitchSvg />
          {sp.map((q, j) => {
            const nm = p.lu[j]
            const sb = si[j].map((s) => `↻ ${mtxt(s.min)} ${s.in ? L(s.in) : 'raus'}`).join(' · ')
            return (
              <button
                type="button"
                key={j}
                className={'slot' + (j === 0 ? ' gk' : '') + (nm ? '' : ' free') + (q.c >= 5 ? ' sm' : '')}
                style={{ left: q.x + '%', top: q.y / 1.2 + '%', width: Math.min(30, 76 / q.c - 1.5) + '%' }}
                aria-label={`${j === 0 ? 'Torwart' : 'Position ' + j}${nm ? ': ' + L(nm) : ' frei'}`}
                onClick={() => openSheet((close) => <SlotSheet matchId={m.id} at={at} i={j} close={close} />)}
              >
                <span className="dot">{nm ? ini(nm) : '+'}</span>
                {nm && <span className="nm">{L(nm)}</span>}
                {sb && <span className="sb">{sb}</span>}
              </button>
            )
          })}
        </div>
        <div className="bench">
          <span>Bank</span>
          {bench.length ? (
            bench.map((x) => (
              <button type="button" key={x} className="chip" title="Einwechseln" onClick={() => openSub(x)}>
                {L(x)}
                <small>{Math.round(pm[x] || 0)}'</small>
              </button>
            ))
          ) : (
            <span className="mut" style={{ fontSize: 14 }}>
              leer
            </span>
          )}
          <button type="button" className="chip add" onClick={() => openSheet((close) => <SquadSheet matchId={m.id} at={at} close={close} />)}>
            + Kader
          </button>
        </div>
        {bench.length > 0 && (
          <div className="mut" style={{ fontSize: 13, marginTop: 4 }}>
            Zahl = Minuten in diesem Spiel. Antippen zum Einwechseln.
          </div>
        )}
      </div>
      <div className="colR">
        <h3>Tore &amp; Wechsel</h3>
        {ev.length ? (
          <ul className="ev">
            {ev.map((e) => {
              if (e.t === 'goal') {
                const o = e.o
                return (
                  <li key={o.id}>
                    <button
                      type="button"
                      onClick={() =>
                        openSheet((close) => (
                          <GoalSheet
                            matchId={m.id}
                            at={at}
                            init={{ id: o.id, us: o.us, min: o.min == null ? '' : String(o.min), sc: o.sc, as: o.as, art: o.art, opp: o.opp }}
                            close={close}
                          />
                        ))
                      }
                    >
                      <span className="mn">{mtxt(o.min) || '–'}</span>
                      <span className={'tg' + (o.us ? '' : ' th')}>{e.sc}</span>
                      <span className="tx">
                        {o.us ? (
                          <>
                            <b>Tor {L(o.sc)}</b>
                            {o.as ? (
                              <small>
                                Vorlage {L(o.as)}
                                {o.art ? ' · ' + o.art : ''}
                              </small>
                            ) : o.art ? (
                              <small>{o.art}</small>
                            ) : null}
                          </>
                        ) : (
                          <>
                            <b>Gegentor</b>
                            <small>{[o.art, o.opp].filter(Boolean).join(' · ') || 'ohne Angabe'}</small>
                          </>
                        )}
                      </span>
                    </button>
                  </li>
                )
              }
              const o = e.o
              return (
                <li key={o.id}>
                  <button
                    type="button"
                    onClick={() =>
                      openSheet((close) => (
                        <SubSheet matchId={m.id} at={at} init={{ id: o.id, min: o.min == null ? '' : String(o.min), out: o.out, in: o.in }} close={close} />
                      ))
                    }
                  >
                    <span className="mn">{mtxt(o.min) || '–'}</span>
                    <span className="tg sw">↔</span>
                    <span className="tx">
                      <b>{o.in ? L(o.in) : 'niemand'}</b> für {L(o.out)}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <div className="none">Noch keine Tore oder Wechsel in diesem Abschnitt.</div>
        )}
        <h3>Formation Gegner</h3>
        <div className="opp">
          <div className="mini">
            <PitchSvg flip>
              {validF(p.gf, n)
                ? spots(p.gf, n).map((q, k) => <circle key={k} cx={q.x} cy={120 - q.y} r="4.2" fill="#ff5d6c" stroke="#fff" strokeWidth=".8" />)
                : null}
            </PitchSvg>
          </div>
          <div>
            <FormationChips label="Formation Gegner" cur={p.gf} n={n} allowNone onPick={(v) => setOppFormation(ctx, m, at, v)} onCustom={custom('gf')} />
            <div className="mut" style={{ fontSize: 13 }}>
              {p.gf ? 'Gegner: ' + p.gf : 'Noch nicht festgelegt'}
            </div>
          </div>
        </div>
        <h3>Besonderheiten</h3>
        <TextArea
          key={`${m.id}-${f}${i}`}
          aria-label="Besonderheiten"
          placeholder="Was ist dir aufgefallen? Coachingpunkte, Verletzungen, Gegnerverhalten …"
          value={p.note}
          onCommit={(v) => setPeriodNote(ctx, m, at, v)}
        />
      </div>
    </div>
  )
}

