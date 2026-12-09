/** Scouting-Bericht als PDF (eine Seite A4, gleiche Optik wie der Spielbericht). */
import { avg, empfText, EMPFEHLUNGEN, fmtAvg, KRITERIEN, posText, scoutTitle, STUFEN } from '../scout'
import type { Scout } from '../scout'
import { fmtDate } from '../util'
import { PDF, wrap } from './pdf'

const INK = '#111613'
const GRY = '#6b736d'
const LGR = '#c9cfca'

export function buildScoutPDF(s: Scout, team = ''): Uint8Array<ArrayBuffer> {
  const d = new PDF()
  const M = 36
  const CW = 523
  const H = d.H
  let y = 0
  const need = (h: number) => {
    if (y + h > H - 46) {
      d.add()
      y = M
    }
  }

  d.add()
  d.fill('#0b0e0c')
  d.rect(0, 0, d.W, 112, 'f')
  d.text('Scouting-Bericht', M, 36, 10, { b: 1, c: '#9aa49c' })
  d.text(scoutTitle(s) + (s.verein ? '  ·  ' + s.verein : ''), M, 66, 21, { b: 1, c: '#ffffff', w: CW })
  d.text([fmtDate(s.datum), s.event, s.ort, s.ak].filter(Boolean).join('   ·   ') || ' ', M, 92, 10, { c: '#c9d1cb', w: CW })

  // Eckdaten
  y = 134
  const info: [string, string][] = [
    ['Position', posText(s)],
    ['Starker Fuß', s.fuss],
    ['Gesehen gegen', s.gegner],
  ]
  const bw = (CW - 24) / 3
  info.forEach(([k, v], i) => {
    const bx = M + i * (bw + 12)
    d.stroke(LGR)
    d.lw(1)
    d.rect(bx, y, bw, 46)
    d.text(k, bx + 10, y + 16, 8.5, { b: 1, c: GRY })
    d.text(v || '–', bx + 10, y + 35, 12, { b: 1, w: bw - 20, c: v ? INK : GRY })
  })
  y += 72

  // Bewertung nach TIPS
  d.text('Bewertung (TIPS, 1–5)', M, y, 11, { b: 1 })
  y += 12
  const bx0 = M + 250
  for (const c of KRITERIEN) {
    const v = s.r[c.k]
    d.stroke(LGR)
    d.lw(0.5)
    d.line(M, y, M + CW, y)
    d.text(c.t, M, y + 17, 10.5, { b: 1 })
    d.text(c.h, M, y + 30, 8, { c: GRY, w: 240 })
    for (let i = 0; i < 5; i++) {
      const x = bx0 + i * 26
      d.stroke(INK)
      d.lw(1)
      if (i < v) {
        d.fill(INK)
        d.rect(x, y + 10, 22, 18, 'B')
      } else d.rect(x, y + 10, 22, 18)
    }
    d.text(v ? `${v}  ·  ${STUFEN[v - 1]}` : 'nicht bewertet', bx0 + 5 * 26 + 8, y + 23, 10, { b: v ? 1 : 0, c: v ? INK : GRY })
    y += 38
  }
  d.stroke(INK)
  d.lw(1.2)
  d.line(M, y, M + CW, y)
  d.text('Gesamteindruck (Schnitt)', M, y + 20, 10.5, { b: 1 })
  d.text('Ø ' + fmtAvg(avg(s)), bx0, y + 21, 14, { b: 1 })
  y += 44

  // Empfehlung
  const e = EMPFEHLUNGEN.find((x) => x.k === s.empf)
  d.stroke(INK)
  d.lw(1.6)
  d.rect(M, y, CW, 50)
  d.text('Empfehlung', M + 12, y + 18, 8.5, { b: 1, c: GRY })
  d.text(e ? empfText(e.k) : 'offen', M + 12, y + 39, 16, { b: 1, c: e ? INK : GRY })
  if (e) d.text(e.h, M + 160, y + 37, 10, { c: GRY, w: CW - 172 })
  y += 74

  // Freitexte
  const block = (title: string, txt: string) => {
    const ls = txt.trim() ? txt.split(/\r?\n/).flatMap((l) => (l.trim() ? wrap(l, CW, 10) : [''])) : ['–']
    need(30)
    d.text(title, M, y, 11, { b: 1 })
    y += 16
    for (const l of ls) {
      need(14)
      d.text(l, M, y, 10, { c: txt.trim() ? INK : GRY })
      y += 13.5
    }
    y += 12
  }
  block('Stärken', s.staerken)
  block('Entwicklungsfelder', s.schwaechen)
  block('Notizen', s.notiz)

  const tot = d.P.length
  d.P.forEach((c, i) => {
    d.c = c
    d.stroke(LGR)
    d.lw(0.5)
    d.line(M, H - 30, M + CW, H - 30)
    d.text(`Vertraulich – nur für den internen Gebrauch${team ? '  ·  ' + team : ''}`, M, H - 18, 7.5, { c: GRY, w: 400 })
    d.text(`Seite ${i + 1} / ${tot}`, M + CW, H - 18, 7.5, { a: 'r', c: GRY })
  })
  return d.out(`Scouting-Bericht ${scoutTitle(s)}`)
}
