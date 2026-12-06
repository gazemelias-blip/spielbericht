/**
 * Spielbericht als PDF im Layout des Papierbogens – 1:1 aus dem Prototyp (buildPDF).
 * Einzige Erweiterung: `label` löst Spieler-Referenzen in Namen auf (Standard: Identität).
 */
import { safeFileName } from '../csv'
import { againstArt, events, isEmpty, norm, perOf, playTime, scorers, score, sim, teamName, total, usedF } from '../match'
import { identity } from '../types'
import type { Goal, Label, Match, Period, Sub } from '../types'
import { fmtDate, mtxt, spots, validF } from '../util'
import { PDF, wrap } from './pdf'

const INK = '#111613'
const GRY = '#6b736d'
const LGR = '#b9c0ba'
const RED = '#cf2637'

function pdfPitch(d: PDF, x: number, y: number, w: number, h: number, flip: boolean): void {
  const X = (v: number) => x + (v * w) / 100
  const Y = (v: number) => y + ((flip ? 120 - v : v) * h) / 120
  const sx = w / 100
  d.fill('#eef5ef')
  d.rect(x, y, w, h, 'f')
  d.stroke(LGR)
  d.lw(0.4)
  d.dash([2, 2])
  for (const v of [22, 36, 64, 78]) d.line(X(v), y, X(v), y + h)
  for (const v of [48, 72]) d.line(x, Y(v), x + w, Y(v))
  d.dash(null)
  d.stroke(INK)
  d.lw(0.7)
  d.rect(x, y, w, h)
  d.line(x, Y(18), x + w, Y(18))
  d.circ(X(50), Y(18), 14 * sx)
  const box = (x1: number, y1: number, x2: number, y2: number) => {
    const a = Y(y1)
    const b = Y(y2)
    d.rect(X(x1), Math.min(a, b), X(x2) - X(x1), Math.abs(b - a))
  }
  box(22, 92, 78, 120)
  box(36, 110, 64, 120)
  box(42, 120, 58, 123.5)
  const arc: [number, number][] = []
  for (let k = 0; k <= 16; k++) {
    const t = Math.PI + 0.66 + (k * (Math.PI - 1.32)) / 16
    arc.push([X(50 + 15.5 * Math.cos(t)), Y(101.5 + 15.5 * Math.sin(t))])
  }
  d.poly(arc)
  d.fill(INK)
  d.circ(X(50), Y(18), 0.9, 'f')
  d.circ(X(50), Y(101.5), 0.9, 'f')
}

interface Col {
  t: string
  w: number
  a?: 'c'
  b?: number
}
type Row = unknown[] & { c?: (string | null)[] }

function pdfTable(d: PDF, x: number, y: number, cols: Col[], rows: Row[], o: { min?: number } = {}): number {
  const rh = 15
  const hh = 16
  const sz = 8.5
  const n = Math.max(rows.length, o.min || 0)
  const W = cols.reduce((s, c) => s + c.w, 0)
  const H = hh + n * rh
  d.fill('#eef1ed')
  d.rect(x, y, W, hh, 'f')
  d.stroke(LGR)
  d.lw(0.4)
  for (let r = 1; r < n; r++) d.line(x, y + hh + r * rh, x + W, y + hh + r * rh)
  let cx = x
  d.stroke(INK)
  d.lw(0.7)
  d.rect(x, y, W, H)
  d.line(x, y + hh, x + W, y + hh)
  cols.forEach((c, k) => {
    if (k) d.line(cx, y, cx, y + H)
    const tx = c.a === 'c' ? cx + c.w / 2 : cx + 5
    d.text(c.t, tx, y + 11, 8.5, { b: 1, a: c.a === 'c' ? 'c' : 'l', w: c.w - 8 })
    rows.forEach((r, ri) =>
      d.text(r[k] ?? '', tx, y + hh + ri * rh + 10.5, sz, {
        a: c.a === 'c' ? 'c' : 'l',
        w: c.w - 8,
        b: c.b,
        c: r.c && r.c[k],
      }),
    )
    cx += c.w
  })
  return y + H
}

const row = (cells: unknown[], c?: (string | null)[]): Row => {
  const r = cells as Row
  if (c) r.c = c
  return r
}

export function fileName(m: Pick<Match, 'mannschaft' | 'gegner' | 'datum'>): string {
  const s = safeFileName(`Spielbericht ${m.mannschaft || 'SSV Ulm'} - ${m.gegner || 'Gegner'} ${m.datum || ''}`)
    .replace(/\s+/g, ' ')
    .trim()
  return s + '.pdf'
}

/**
 * Erzeugt das PDF. Achtung: normalisiert `m` (mutiert) – wie im Prototyp.
 * Für Spiele aus dem Speicher vorher klonen.
 */
export function buildPDF(m: Match, label: Label = identity): Uint8Array<ArrayBuffer> {
  norm(m)
  const L = label
  const d = new PDF()
  const M = 36
  const CW = 523
  const H = 841.89
  const A = m.abschnitte
  const UF = usedF(m)
  const multi = UF.length > 1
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
  d.text('Spielbericht', M, 36, 10, { b: 1, c: '#9aa49c' })
  d.text(`${teamName(m)} – ${m.gegner || 'Gegner'}`, M, 66, 21, { b: 1, c: '#ffffff', w: CW })
  d.text(
    [fmtDate(m.datum), m.wettbewerb, m.ort, `${m.format} gegen ${m.format}`, `${A} × ${m.dauer} Min.`].filter(Boolean).join('   ·   '),
    M,
    92,
    10,
    { c: '#c9d1cb', w: CW },
  )
  y = 134
  const k = UF.length
  const bw = (CW - 12 * (k - 1)) / k
  UF.forEach((f, i) => {
    const [a, b] = total(m, f)
    const bx = M + i * (bw + 12)
    d.stroke(INK)
    d.lw(1.2)
    d.rect(bx, y, bw, 62)
    d.text('Endstand' + (multi ? ' Team ' + f : ''), bx + 12, y + 20, 9.5, { b: 1, c: GRY })
    d.text(`${a} : ${b}`, bx + bw - 14, y + 48, 32, { b: 1, a: 'r' })
  })
  y += 84
  d.text('Spielstände', M, y, 11, { b: 1 })
  y += 8
  const sw = Math.min(52, (CW - 70 - 60) / A)
  const sc: Col[] = [
    { t: 'Team', w: 70 },
    ...Array.from({ length: A }, (_, i): Col => ({ t: `${i + 1}/${A}`, w: sw, a: 'c' })),
    { t: 'Gesamt', w: 60, a: 'c', b: 1 },
  ]
  y =
    pdfTable(
      d,
      M,
      y,
      sc,
      UF.map((f) =>
        row([
          f,
          ...Array.from({ length: A }, (_, i) => {
            const p = perOf(m, f, i + 1)
            const s = score(p)
            return isEmpty(p) ? '–' : s[0] + ':' + s[1]
          }),
          total(m, f).join(':'),
        ]),
      ),
    ) + 26
  const srs = scorers(m)
  const ga = againstArt(m)
  d.text('Torschützen & Vorlagen', M, y, 11, { b: 1 })
  d.text('Gegentore nach Entstehung', M + 273, y, 11, { b: 1 })
  y += 8
  const y1 = pdfTable(
    d,
    M,
    y,
    [
      { t: 'Spieler', w: 150 },
      { t: 'Tore', w: 50, a: 'c' },
      { t: 'Vorlagen', w: 50, a: 'c' },
    ],
    srs.length ? srs.map((r) => row([L(r.n), r.g, r.a])) : [row(['–', '', ''])],
    { min: 2 },
  )
  const y2 = pdfTable(
    d,
    M + 273,
    y,
    [
      { t: 'Entstehung', w: 190 },
      { t: 'Anzahl', w: 60, a: 'c' },
    ],
    ga.length ? ga.map((g) => row(g)) : [row(['–', ''])],
    { min: 2 },
  )
  y = Math.max(y1, y2) + 26
  const pt = playTime(m, L)
  const max = A * m.dauer
  if (pt.length) {
    need(40)
    d.text('Einsatzzeiten', M, y, 11, { b: 1 })
    d.text(
      `max. ${max} Min.${pt.some((r) => r.ap) ? '  ·  ca. = Wechsel ohne Minute zählt als Abschnittsmitte' : ''}`,
      M + CW,
      y,
      8,
      { a: 'r', c: GRY },
    )
    y += 8
    const cw = Math.min(16, 200 / A)
    const gx = M + 140
    d.fill('#eef1ed')
    d.rect(M, y, CW, 16, 'f')
    d.text('Spieler', M + 5, y + 11, 8.5, { b: 1 })
    d.text('Abschnitte', gx, y + 11, 8.5, { b: 1 })
    d.text('Minuten', M + 360, y + 11, 8.5, { b: 1, a: 'r' })
    d.text('Anteil', M + 372, y + 11, 8.5, { b: 1 })
    y += 16
    for (const r of pt) {
      need(15)
      d.text(L(r.n) + (multi ? ` (${[...r.felder].join('/') || '–'})` : ''), M + 5, y + 10.5, 8.5, { w: 130 })
      for (let i = 1; i <= A; i++) {
        d.stroke(LGR)
        d.lw(0.5)
        const on = r.per.has(i)
        if (on) {
          d.fill(INK)
          d.rect(gx + (i - 1) * (cw + 2), y + 3, cw, 9, 'f')
        } else d.rect(gx + (i - 1) * (cw + 2), y + 3, cw, 9)
      }
      d.text(r.min ? (r.ap ? 'ca. ' : '') + Math.round(r.min) : '–', M + 360, y + 10.5, 8.5, { a: 'r', b: 1 })
      const pct = Math.min(1, r.min / max)
      d.fill('#e3e8e3')
      d.rect(M + 372, y + 4, CW - 372 - 36, 7, 'f')
      if (pct) {
        d.fill('#2e7a4a')
        d.rect(M + 372, y + 4, (CW - 372 - 36) * pct, 7, 'f')
      }
      d.text(Math.round(pct * 100) + ' %', M + CW, y + 10.5, 8, { a: 'r', c: GRY })
      d.stroke('#e3e8e3')
      d.lw(0.4)
      d.line(M, y + 15, M + CW, y + 15)
      y += 15
    }
    y += 22
  }
  if (m.notiz.trim()) {
    const lines = wrap(m.notiz, CW, 9.5)
    need(24 + lines.length * 13)
    d.text('Notizen zum Spiel', M, y, 11, { b: 1 })
    y += 16
    for (const l of lines) {
      need(13)
      d.text(l, M, y, 9.5)
      y += 13
    }
  }
  const blocks: [string, number, Period][] = []
  for (let i = 1; i <= A; i++)
    for (const f of m.felder) {
      const p = perOf(m, f, i)
      if (p && !isEmpty(p)) blocks.push([f, i, p])
    }
  if (blocks.length) {
    d.add()
    y = M
  }
  for (const [f, i, p] of blocks) {
    const ev = events(p)
    const subs = ev.filter((e) => e.t === 'sub')
    const goals = ev.filter((e) => e.t === 'goal')
    const rows = Math.max(3, subs.length, goals.length)
    const lab = `${i}/${A}` + (m.felder.length > 1 ? ` (${f})` : '')
    const note = wrap(p.note, CW - 88, 9)
    const bh = 40 + 158 + 24 + 16 + rows * 15 + (note.length ? 14 + note.length * 12 : 22) + 10
    need(bh)
    const y0 = y
    const [a, b] = score(p)
    d.text(lab, M, y0 + 13, 14, { b: 1 })
    d.stroke(INK)
    d.lw(0.9)
    d.line(M, y0 + 19, M + CW, y0 + 19)
    d.fill('#0b0e0c')
    d.rect(M + CW - 122, y0, 122, 17, 'f')
    d.text(`Spielstand ${lab}`, M + CW - 114, y0 + 12, 8, { c: '#c9d1cb' })
    d.text(`${a} : ${b}`, M + CW - 8, y0 + 13, 12, { b: 1, a: 'r', c: '#ffffff' })
    const pw = 132
    const ph = 158
    const py = y0 + 40
    d.text('Eigene Formation', M, y0 + 34, 9.5, { b: 1 })
    d.text(p.f, M + pw, y0 + 34, 9, { a: 'r', c: GRY })
    pdfPitch(d, M, py, pw, ph, false)
    const { si } = sim(m, p)
    spots(p.f, m.format).forEach((q, j) => {
      const nm = p.lu[j]
      if (!nm) return
      const px = M + (q.x * pw) / 100
      const yy = py + (q.y * ph) / 120
      const nw = Math.min(56, ((76 / q.c) * pw) / 100 - 3)
      const fz = q.c >= 4 ? 6.6 : 7.5
      d.stroke(INK)
      d.lw(0.8)
      d.fill(j === 0 ? INK : '#ffffff')
      d.circ(px, yy, 4.3, 'B')
      d.text(L(nm), px, yy + 12, fz, { b: 1, a: 'c', w: nw })
      const s = si[j].map((z) => `ab ${mtxt(z.min) || '?'} ${z.in ? L(z.in) : 'raus'}`).join(', ')
      if (s) d.text(s, px, yy + 20, 6.1, { a: 'c', w: nw + 6, c: RED })
    })
    const bench = m.squads[f].filter((x) => !p.lu.includes(x))
    const bx = M + pw + 18
    d.text('Bank', bx, y0 + 34, 9.5, { b: 1 })
    if (bench.length)
      bench.slice(0, 22).forEach((x, k) => d.text(L(x), bx + (k >= 11 ? 100 : 0), py + 12 + (k % 11) * 13, 8.5, { w: 94 }))
    else d.text('–', bx, py + 12, 8.5, { c: GRY })
    const ox = M + CW - pw
    d.text('Formation Gegner', ox, y0 + 34, 9.5, { b: 1 })
    if (p.gf) d.text(p.gf, ox + pw, y0 + 34, 9, { a: 'r', c: GRY })
    pdfPitch(d, ox, py, pw, ph, true)
    if (validF(p.gf, m.format))
      spots(p.gf, m.format).forEach((q) => {
        d.fill(RED)
        d.stroke('#ffffff')
        d.lw(0.6)
        d.circ(ox + (q.x * pw) / 100, py + ((120 - q.y) * ph) / 120, 3.6, 'B')
      })
    const ty = py + ph + 24
    d.text('Spielerwechsel', M, ty - 6, 9.5, { b: 1 })
    d.text('Tore', M + CW - 260, ty - 6, 9.5, { b: 1 })
    const e1 = pdfTable(
      d,
      M,
      ty,
      [
        { t: 'Auswechslung', w: 100 },
        { t: 'Minute', w: 48, a: 'c' },
        { t: 'Einwechslung', w: 100 },
      ],
      subs.map((e) => {
        const o = e.o as Sub
        return row([L(o.out), mtxt(o.min), o.in ? L(o.in) : '–'])
      }),
      { min: 3 },
    )
    const e2 = pdfTable(
      d,
      M + CW - 260,
      ty,
      [
        { t: 'Minute', w: 42, a: 'c' },
        { t: 'Tore', w: 38, a: 'c', b: 1 },
        { t: 'Torschütze', w: 104 },
        { t: 'Assist', w: 76 },
      ],
      goals.map((e) => {
        const o = e.o as Goal
        const cells = [
          mtxt(o.min),
          e.sc,
          o.us
            ? [o.sc ? L(o.sc) : o.sc, o.art].filter(Boolean).join(' · ') || 'eigenes Tor'
            : 'Gegner' + (o.art || o.opp ? ': ' + [o.art, o.opp].filter(Boolean).join(', ') : ''),
          o.us ? (o.as ? L(o.as) : o.as) : '',
        ]
        return o.us ? row(cells) : row(cells, [null, RED, RED, null])
      }),
      { min: 3 },
    )
    const ny = Math.max(e1, e2) + 16
    d.text('Besonderheiten:', M, ny, 9.5, { b: 1 })
    if (note.length) note.forEach((l, k) => d.text(l, M + 88, ny + k * 12, 9))
    else d.text('–', M + 88, ny, 9, { c: GRY })
    y = y0 + bh + 8
  }
  const tot = d.P.length
  d.P.forEach((c, i) => {
    d.c = c
    d.stroke(LGR)
    d.lw(0.5)
    d.line(M, H - 30, M + CW, H - 30)
    d.text(`${teamName(m)} – ${m.gegner || 'Gegner'}${m.datum ? '  ·  ' + fmtDate(m.datum) : ''}`, M, H - 18, 7.5, { c: GRY, w: 400 })
    d.text(`Seite ${i + 1} / ${tot}`, M + CW, H - 18, 7.5, { a: 'r', c: GRY })
  })
  return d.out(`Spielbericht ${teamName(m)} – ${m.gegner}`)
}
