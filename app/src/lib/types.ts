// Content model. All text fields hold the ORIGINAL wording from the PDFs — never edited by the app.

export type QType = 'mc' | 'zuordnung'

export interface Option { l: string; text: string; orig?: string } // orig: letter in the PDF when the answers are shuffled
export interface ListItem { n: number; text: string }

export interface Question {
  id: string // stable id: `${catalogId}|${sectionIndex}|${num}`
  catalogId: string
  topic: string
  subtopic: string
  section: string // original section heading, e.g. "Anatomie und Physiologie, Übungsaufgaben"
  num: number // ORIGINAL question number
  type: QType
  text: string
  hint?: string // original "[Anzahl der korrekten Antworten: k]"
  k?: number
  stem?: string
  options?: Option[]
  liste1?: ListItem[]
  liste2?: Option[]
  columns?: string[] // MC whose options are rows of a printed table: column headings; option text cells are separated by ' | '
  figure?: boolean // Zuordnung whose Liste 2 is only a drawing → show original image
  solution: string[] | null // from the Lösungsbogen, e.g. ["a","e"] or ["1d","2a","3b"]
  crop?: string // image of the question as it appears in the original PDF
  solCrop?: string // image of the Lösungsbogen page
  source: { qFile: string; lFile: string; pages: number[]; origin: 'text' | 'ocr' }
  status: 'ok' | 'review'
  reasons: string[]
  explanation?: string // optional, clearly marked additional explanation (never replaces original text)
  explanationSource?: string
  explanationConflict?: boolean
  explanationOrigin?: 'skript' | 'claude'
  mnemonic?: string // Eselsbrücke (always created by Claude)
}

export interface CatalogMeta {
  id: string
  topic: string
  subtopic: string
  qFile: string
  lFile: string
  imported?: boolean
  importedAt?: number
}

/** Images of the user's handwritten notes, by question id (content/notes.json, built by tools/notes/build_notes.py). */
export type NotesIndex = Record<string, { src: string; w: number; h: number }[]>

export interface ContentBundle {
  generatedAt: string
  catalogs: CatalogMeta[]
  questions: Question[]
}

export interface Progress {
  qid: string
  seen: number
  correct: number
  wrong: number
  streak: number // consecutive correct answers
  lastAnswered: number | null
  lastResult: 'correct' | 'wrong' | null
  ease: number // SM-2 ease factor
  interval: number // days
  due: number // timestamp
  step?: number // 0/1 = still learning, 2 = learned (missing in records from before 30.12.2026)
  history: { t: number; ok: boolean }[]
  hiddenUntil?: number // "Heute ausblenden": not asked before this time
}

export interface AnswerLog { id?: number; qid: string; t: number; ok: boolean; given: string[]; mode: string }

export interface ReviewDecision {
  qid: string
  confirmed: boolean // user compared with original and confirmed the text
  solution?: string[] // key the user read off the original Lösungsbogen (only for missing keys)
  note?: string
  t: number
}

export type Mode = 'smart' | 'all' | 'errors' | 'new' | 'exam'
