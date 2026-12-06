/** Beispielspiel für die Vorschau (fiktive Vornamen). */
import type { Match } from '../domain/types'

const clk = { run: false, t0: 0, acc: 0 }

export function sampleMatch(): Match {
  return {
    id: 'beispiel',
    created: 0,
    gegner: 'FC Musterstadt',
    datum: '2026-09-14',
    ort: 'Heim',
    wettbewerb: 'NLZ-Liga',
    mannschaft: 'U13',
    format: 7,
    abschnitte: 6,
    dauer: 10,
    felder: ['A', 'B'],
    notiz: 'Vorgabe: hoch anlaufen, nach Ballgewinn schnell in die Tiefe.\nFazit: gute Reaktion nach dem Rückstand, Umschalten nach Ballverlust weiter üben.',
    squads: {
      A: ['Ben', 'Elias', 'Finn', 'Jonas', 'Leon', 'Luca', 'Max', 'Mats', 'Noah'],
      B: ['Paul', 'Theo', 'Tim', 'Ömer', 'Jan', 'Tom (Gast)', 'Ole'],
    },
    p: {
      A1: {
        f: '2-3-1',
        lu: ['Ben', 'Elias', 'Finn', 'Jonas', 'Leon', 'Luca', 'Max'],
        gf: '3-2-1',
        goals: [
          { id: 'g1', min: 3, us: true, sc: 'Luca', as: 'Leon', art: 'Konter', opp: '' },
          { id: 'g2', min: 7, us: false, sc: '', as: '', art: 'Ecke', opp: 'Nr. 9' },
        ],
        subs: [{ id: 's1', min: 5, out: 'Finn', in: 'Mats' }],
        note: 'Torwart gut im Spielaufbau. Linke Seite zu offen.',
        clk,
      },
      A2: {
        f: '3-2-1',
        lu: ['Ben', 'Elias', 'Mats', 'Noah', 'Leon', 'Luca', 'Max'],
        gf: '3-2-1',
        goals: [{ id: 'g3', min: 8, us: true, sc: 'Max', as: 'Noah', art: 'Spielzug', opp: '' }],
        subs: [{ id: 's2', min: 6, out: 'Luca', in: 'Jonas' }],
        note: '',
        clk,
      },
      B1: {
        f: '2-3-1',
        lu: ['Paul', 'Theo', 'Tim', 'Ömer', 'Jan', 'Tom (Gast)', 'Ole'],
        gf: '2-2-2',
        goals: [{ id: 'g4', min: 2, us: true, sc: 'Ömer', as: 'Jan', art: 'Standard', opp: '' }],
        subs: [],
        note: 'Gast Tom aus der U12 hat sehr gut mitgespielt.',
        clk,
      },
    },
  }
}
