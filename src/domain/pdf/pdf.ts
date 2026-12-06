/**
 * Minimaler PDF-Schreiber (A4, Helvetica, WinAnsi) ohne externe Bibliothek.
 * 1:1 aus dem Prototyp portiert – jede Zahl und jeder Operator ist unverändert,
 * damit die erzeugten Dateien Byte für Byte identisch sind (siehe tests/golden).
 */
import { CPX, WB, WR } from './metrics'

/** Text → WinAnsi-Bytes als Binärstring; nicht darstellbare Zeichen werden zu "?". */
export function cp(s: unknown): string {
  let o = ''
  for (const ch of String(s ?? '')) {
    const u = ch.codePointAt(0) as number
    let b: number | undefined = (u >= 32 && u < 127) || (u >= 160 && u < 256) ? u : CPX[u]
    if (u === 9 || u === 10 || u === 13) b = 32
    o += String.fromCharCode(b || 63)
  }
  return o
}

/** Textbreite in pt (t ist bereits WinAnsi-kodiert). */
export function tw(t: string, sz: number, b?: unknown): number {
  const A = b ? WB : WR
  let w = 0
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i)
    w += A[c - 32] || 556
  }
  return (w * sz) / 1000
}

/** Auf Breite kürzen, mit Auslassungszeichen (\x85 = … in WinAnsi). */
export function fitc(t: string, w: number, sz: number, b?: unknown): string {
  if (tw(t, sz, b) <= w) return t
  while (t.length > 1 && tw(t + '\x85', sz, b) > w) t = t.slice(0, -1)
  return t + '\x85'
}

/** Zeilenumbruch nach Breite; Absätze bleiben erhalten, Leerzeilen am Ende entfallen. */
export function wrap(s: unknown, w: number, sz: number, b?: unknown): string[] {
  const out: string[] = []
  for (const para of String(s || '').split('\n')) {
    let line = ''
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const tst = line ? line + ' ' + word : word
      if (tw(cp(tst), sz, b) <= w) line = tst
      else {
        if (line) out.push(line)
        line = word
      }
    }
    out.push(line)
  }
  while (out.length && !out[out.length - 1]) out.pop()
  return out
}

export interface TextOpts {
  /** fett */
  b?: unknown
  /** Ausrichtung: c = zentriert, r = rechtsbündig */
  a?: 'c' | 'r' | 'l'
  /** maximale Breite (wird gekürzt) */
  w?: number
  /** Farbe als #rrggbb */
  c?: string | null
}

export class PDF {
  W = 595.28
  H = 841.89
  P: string[][] = []
  c: string[] = []

  add(): void {
    this.c = []
    this.P.push(this.c)
  }
  o(s: string): void {
    this.c.push(s)
  }
  n(v: number): number {
    return +(+v).toFixed(2)
  }
  col(h: string): string {
    const v = parseInt(h.slice(1), 16)
    return [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255].map((x) => +x.toFixed(3)).join(' ')
  }
  fill(h: string): void {
    this.o(this.col(h) + ' rg')
  }
  stroke(h: string): void {
    this.o(this.col(h) + ' RG')
  }
  lw(w: number): void {
    this.o(w + ' w')
  }
  dash(a: number[] | null): void {
    this.o(a ? '[' + a.join(' ') + '] 0 d' : '[] 0 d')
  }
  Y(y: number): number {
    return this.n(this.H - y)
  }
  line(a: number, b: number, c: number, d: number): void {
    this.o(`${this.n(a)} ${this.Y(b)} m ${this.n(c)} ${this.Y(d)} l S`)
  }
  rect(x: number, y: number, w: number, h: number, m?: string): void {
    this.o(`${this.n(x)} ${this.Y(y + h)} ${this.n(w)} ${this.n(h)} re ${m || 'S'}`)
  }
  poly(pts: [number, number][], m?: string): void {
    this.o(pts.map((p, i) => `${this.n(p[0])} ${this.Y(p[1])} ${i ? 'l' : 'm'}`).join(' ') + ' ' + (m || 'S'))
  }
  circ(x: number, y: number, r: number, m?: string): void {
    const k = 0.5523 * r
    const Y = this.H - y
    const f = (v: number) => this.n(v)
    this.o(
      `${f(x + r)} ${f(Y)} m ${f(x + r)} ${f(Y + k)} ${f(x + k)} ${f(Y + r)} ${f(x)} ${f(Y + r)} c ${f(x - k)} ${f(Y + r)} ${f(x - r)} ${f(Y + k)} ${f(x - r)} ${f(Y)} c ${f(x - r)} ${f(Y - k)} ${f(x - k)} ${f(Y - r)} ${f(x)} ${f(Y - r)} c ${f(x + k)} ${f(Y - r)} ${f(x + r)} ${f(Y - k)} ${f(x + r)} ${f(Y)} c ${m || 'S'}`,
    )
  }
  text(s: unknown, x: number, y: number, sz: number, o: TextOpts = {}): void {
    let t = cp(s)
    if (o.w) t = fitc(t, o.w, sz, o.b)
    const w = tw(t, sz, o.b)
    if (o.a === 'c') x -= w / 2
    else if (o.a === 'r') x -= w
    this.fill(o.c || '#111613')
    this.o(`BT /${o.b ? 'F2' : 'F1'} ${sz} Tf ${this.n(x)} ${this.Y(y)} Td (${t.replace(/[\\()]/g, '\\$&')}) Tj ET`)
  }
  out(title: string): Uint8Array<ArrayBuffer> {
    const ob: string[] = []
    const add = (s: string) => (ob.push(s), ob.length)
    add('<< /Type /Catalog /Pages 2 0 R >>')
    add('')
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>')
    const kids: number[] = []
    for (const c of this.P) {
      const s = c.join('\n')
      const cid = add(`<< /Length ${s.length} >>\nstream\n${s}\nendstream`)
      kids.push(
        add(
          `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.W} ${this.H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${cid} 0 R >>`,
        ),
      )
    }
    ob[1] = `<< /Type /Pages /Kids [${kids.map((k) => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`
    const info = add(`<< /Title (${cp(title).replace(/[\\()]/g, '\\$&')}) /Producer (Spielbericht SSV Ulm 1846) >>`)
    let b = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'
    const off: number[] = []
    ob.forEach((s, i) => {
      off.push(b.length)
      b += `${i + 1} 0 obj\n${s}\nendobj\n`
    })
    const x = b.length
    b += `xref\n0 ${ob.length + 1}\n0000000000 65535 f \n` + off.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')
    b += `trailer\n<< /Size ${ob.length + 1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${x}\n%%EOF`
    const u = new Uint8Array(b.length)
    for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i) & 255
    return u
  }
}
