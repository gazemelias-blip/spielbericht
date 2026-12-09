import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { createScout, deleteScout, setScout, setScoutPos, setScoutRating } from '../../src/db/actions'
import type { Ctx } from '../../src/db/actions'
import { SpielberichtDB, _useDB, db } from '../../src/db/db'
import { _resetClock } from '../../src/db/hlc'
import { loadTeamData } from '../../src/db/team'
import { buildScoutPDF } from '../../src/domain/pdf/scout'
import { avg, fmtAvg, scoutFileName, scoutsCSV, scoutTitle } from '../../src/domain/scout'
import { today } from '../../src/domain/util'

const ctx: Ctx = { teamId: 't1', teamName: 'U13' }
let n = 0

beforeEach(() => {
  _useDB(new SpielberichtDB('scout-' + ++n))
  _resetClock('dev1')
})

async function bericht() {
  const id = await createScout(ctx)
  await setScout(ctx, id, 'event', 'Hallenturnier Neu-Ulm')
  await setScout(ctx, id, 'ak', 'U13')
  await setScout(ctx, id, 'verein', 'FC Muster')
  await setScout(ctx, id, 'nr', '10')
  await setScout(ctx, id, 'name', 'Leo')
  await setScoutPos(ctx, id, 'OM', true)
  await setScoutPos(ctx, id, 'ZM', true)
  await setScoutPos(ctx, id, 'OM', false)
  await setScoutRating(ctx, id, 'T', 4)
  await setScoutRating(ctx, id, 'S', 5)
  await setScout(ctx, id, 'empf', 'A')
  await setScout(ctx, id, 'staerken', '=schneller Antritt')
  return id
}

describe('Scouting', () => {
  it('speichert Bericht feldgenau und liest ihn wieder ein', async () => {
    const id = await bericht()
    const s = (await loadTeamData('t1')).scouts.find((x) => x.id === id)!
    expect(s).toMatchObject({ event: 'Hallenturnier Neu-Ulm', ak: 'U13', verein: 'FC Muster', nr: '10', name: 'Leo', pos: ['ZM'], empf: 'A', datum: today() })
    expect(s.r).toEqual({ T: 4, I: 0, P: 0, S: 5 })
    expect(avg(s)).toBe(4.5)
    expect(fmtAvg(avg(s))).toBe('4,5')
    expect(scoutTitle(s)).toBe('#10 Leo')
    expect(await db.outbox.count()).toBeGreaterThan(0)
  })

  it('nächster Spieler übernimmt Veranstaltung und Altersklasse, aber keine Spielerdaten', async () => {
    const id = await bericht()
    const first = (await loadTeamData('t1')).scouts.find((x) => x.id === id)!
    const id2 = await createScout(ctx, first)
    const s2 = (await loadTeamData('t1')).scouts.find((x) => x.id === id2)!
    expect(s2).toMatchObject({ event: 'Hallenturnier Neu-Ulm', ak: 'U13', verein: '', nr: '', name: '', empf: '', pos: [] })
    expect(avg(s2)).toBeNull()
  })

  it('löschen entfernt den Bericht aus der Liste', async () => {
    const id = await bericht()
    await deleteScout(ctx, id)
    expect((await loadTeamData('t1')).scouts).toHaveLength(0)
  })

  it('CSV schützt vor Formeln, PDF enthält die Bewertung', async () => {
    const id = await bericht()
    const s = (await loadTeamData('t1')).scouts.find((x) => x.id === id)!
    const csv = scoutsCSV([s])
    expect(csv.split('\r\n')[1]).toContain("FC Muster;10;Leo;;ZM;;4;;;5;4,5;Einladen;'=schneller Antritt;;")
    const pdf = new TextDecoder('latin1').decode(buildScoutPDF(s, 'U13'))
    expect(pdf.startsWith('%PDF')).toBe(true)
    for (const t of ['Scouting-Bericht', '#10 Leo', 'Technik', '4  \xb7  sehr gut', 'Einladen', 'Vertraulich']) expect(pdf).toContain(t)
    expect(scoutFileName(s)).toBe(`Scouting 10 Leo FC Muster ${today()}.pdf`)
  })
})
