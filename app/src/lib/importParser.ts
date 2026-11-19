import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { Option, Question, ListItem } from './types'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

interface Line { text: string; x: number; y: number; page: number }

/** Read the text layer of a PDF into visual lines (grouped by y, ordered by x). */
export async function pdfLines(file: File): Promise<{ lines: Line[]; pages: number; chars: number }> {
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise
  const out: Line[] = []
  let chars = 0
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p)
    const vp = page.getViewport({ scale: 1 })
    const tc = await page.getTextContent()
    const items = (tc.items as { str: string; transform: number[]; width: number; height: number }[])
      .filter((it) => it.str.trim())
      .map((it) => ({ str: it.str, x: it.transform[4] / vp.width, y: 1 - it.transform[5] / vp.height, h: (it.height || 10) / vp.height, w: it.width / vp.width }))
    chars += items.reduce((s, it) => s + it.str.length, 0)
    items.sort((a, b) => a.y - b.y || a.x - b.x)
    const rows: (typeof items)[] = []
    for (const it of items) {
      const r = rows[rows.length - 1]
      if (r && Math.abs(r[0].y - it.y) < Math.max(0.004, it.h * 0.45)) r.push(it)
      else rows.push([it])
    }
    for (const r of rows) {
      r.sort((a, b) => a.x - b.x)
      let text = ''
      let prevEnd = -1
      for (const it of r) {
        if (text && it.x - prevEnd > 0.004 && !text.endsWith(' ') && !it.str.startsWith(' ')) text += ' '
        text += it.str
        prevEnd = it.x + it.w
      }
      const t = text.replace(/\s+/g, ' ').trim()
      if (r[0].y > 0.92 || r[0].y < 0.07) continue // header/footer band
      if (/^Fortbildung zum/.test(t) || /^PHARMA\s*\|?\s*AKADEMIE$/i.test(t)) continue
      out.push({ text: t, x: r[0].x, y: r[0].y, page: p })
    }
  }
  return { lines: out, pages: doc.numPages, chars }
}

const RE_Q = /^(\d{1,3})\.\s*(.*)$/
const RE_ANZ = /[[(]\s*Anzahl der korrekten Antworten\s*:\s*(\d)\s*[\])]/
const RE_OPT = /^([a-e])\)\s*(.*)$/
const RE_SEC = /(Übungsaufgaben|Zuordnungen|Zuordnung|Zusatz-Übungsaufgaben|Zusatzfragen)\s*$/
const RE_LISTE = /^Liste\s*([12])\s*:?\s*(.*)$/

const join = (a: string, b: string) => (!a ? b : a.endsWith('-') ? a + b : `${a} ${b}`)

export interface Draft {
  section: string
  sectionIndex: number
  num: number
  type: 'mc' | 'zuordnung'
  text: string
  hint?: string
  k?: number
  stem?: string
  options: Option[]
  liste1: ListItem[]
  liste2: Option[]
  page: number
  flags: string[]
}

export function parseQuestions(lines: Line[]): Draft[] {
  const xs = lines.filter((l) => RE_Q.test(l.text)).map((l) => l.x).sort((a, b) => a - b)
  const qx = xs.length ? xs[Math.floor(xs.length / 10)] : 0.1
  const out: Draft[] = []
  let section = '(ohne Abschnitt)'
  let si = -1
  let q: (Draft & { state: string }) | null = null
  const close = () => { if (q) out.push(q); q = null }
  for (const l of lines) {
    const t = l.text
    if (RE_SEC.test(t) && !RE_Q.test(t) && l.y < 0.25 && t.length < 90) {
      close(); if (t !== section) { section = t; si++ } continue
    }
    if (si < 0) si = 0
    const m = RE_Q.exec(t)
    const expected = q ? q.num + 1 : (out.filter((d) => d.sectionIndex === si).pop()?.num ?? 0) + 1
    if (m && Number(m[1]) === expected && l.x < qx + 0.02 && (!q || q.state !== 'liste1')) {
      close()
      q = { section, sectionIndex: si, num: Number(m[1]), type: 'mc', text: m[2], options: [], liste1: [], liste2: [], page: l.page, flags: [], state: 'q' }
      const a = RE_ANZ.exec(m[2])
      if (a) { q.text = m[2].slice(0, a.index).trim(); q.hint = a[0]; q.k = Number(a[1]); q.state = 'stem' }
      continue
    }
    if (!q) continue
    const cur = q as Draft & { state: string }
    const a = RE_ANZ.exec(t)
    if (a && cur.k == null) {
      const before = t.slice(0, a.index).trim()
      if (before) cur.text = join(cur.text, before)
      cur.hint = a[0]; cur.k = Number(a[1]); cur.state = 'stem'; continue
    }
    const lm = RE_LISTE.exec(t)
    if (lm) { cur.state = `liste${lm[1]}`; cur.type = 'zuordnung'; if (!lm[2]) continue }
    const txt = lm?.[2] || t
    if (cur.state === 'liste1') {
      const im = RE_Q.exec(txt)
      if (im) cur.liste1.push({ n: Number(im[1]), text: im[2] })
      else if (cur.liste1.length) cur.liste1[cur.liste1.length - 1].text = join(cur.liste1[cur.liste1.length - 1].text, txt)
      else cur.text = join(cur.text, txt)
      continue
    }
    const om = RE_OPT.exec(txt)
    if (cur.state === 'liste2') {
      if (om) cur.liste2.push({ l: om[1], text: om[2] })
      else if (cur.liste2.length) cur.liste2[cur.liste2.length - 1].text = join(cur.liste2[cur.liste2.length - 1].text, txt)
      continue
    }
    if (om) { cur.state = 'opts'; cur.options.push({ l: om[1], text: om[2] }); continue }
    if (cur.state === 'opts') { cur.options[cur.options.length - 1].text = join(cur.options[cur.options.length - 1].text, txt); continue }
    if (cur.state === 'stem') { cur.stem = cur.stem ? join(cur.stem, txt) : txt; continue }
    cur.text = join(cur.text, txt)
  }
  close()
  for (const d of out) {
    if (d.type === 'mc') {
      const letters = d.options.map((o) => o.l).join('')
      if (letters !== 'abcde'.slice(0, d.options.length)) d.flags.push(`Antwortbuchstaben unvollständig: ${letters}`)
      if (d.options.length < 2) d.flags.push('Antwortmöglichkeiten nicht erkannt')
      if (d.k == null) d.flags.push('„Anzahl der korrekten Antworten“ nicht gefunden')
    } else {
      if (!d.liste1.length) d.flags.push('Liste 1 nicht erkannt')
      if (!d.liste2.length) d.flags.push('Liste 2 nicht erkannt (evtl. Abbildung)')
    }
    if (!d.text) d.flags.push('Fragetext leer')
  }
  return out
}

/** Lösungsbogen: sections in order, each a map num -> key. */
export function parseSolutions(lines: Line[]): Map<number, string[]>[] {
  const secs: Map<number, string[]>[] = []
  let cur: Map<number, string[]> | null = null
  for (const l of lines) {
    if (/Lösung/.test(l.text) && !/^\d/.test(l.text)) { cur = new Map(); secs.push(cur); continue }
    if (!cur) { cur = new Map(); secs.push(cur) }
    const re = /(\d{1,3})\.\s*((?:\d?[a-e])(?:\s*,\s*\d?[a-e])*)/g
    let m: RegExpExecArray | null
    while ((m = re.exec(l.text))) cur.set(Number(m[1]), m[2].split(',').map((x) => x.trim()))
  }
  return secs.filter((s) => s.size)
}

export function toQuestions(drafts: Draft[], sols: Map<number, string[]>[], meta: { catalogId: string; topic: string; subtopic: string; qFile: string; lFile: string }): Question[] {
  return drafts.map((d) => {
    const sol = sols[d.sectionIndex]?.get(d.num) ?? null
    const reasons = [...d.flags]
    if (!sol) reasons.push('Keine Lösung im Lösungsbogen gefunden')
    else if (d.type === 'mc' && d.k && sol.length !== d.k) reasons.push(`Anzahl Lösungen ${sol.length} ≠ ${d.k}`)
    reasons.push('Importiert – bitte mit dem Original vergleichen')
    return {
      id: `${meta.catalogId}|${d.sectionIndex}|${d.num}`,
      catalogId: meta.catalogId,
      topic: meta.topic,
      subtopic: meta.subtopic,
      section: d.section,
      num: d.num,
      type: d.type,
      text: d.text,
      hint: d.hint,
      k: d.k,
      stem: d.stem,
      options: d.type === 'mc' ? d.options : undefined,
      liste1: d.type === 'zuordnung' ? d.liste1 : undefined,
      liste2: d.type === 'zuordnung' ? d.liste2 : undefined,
      solution: sol,
      source: { qFile: meta.qFile, lFile: meta.lFile, pages: [d.page], origin: 'text' },
      status: 'review',
      reasons,
    }
  })
}
