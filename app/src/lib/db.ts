import Dexie, { type Table } from 'dexie'
import type { AnswerLog, CatalogMeta, Progress, Question, ReviewDecision } from './types'

// Local, durable storage (IndexedDB). Everything a learner produces lives here.
// The Repository functions below are the only place that touches it, so a cloud
// sync backend (e.g. Supabase) can later be added behind the same interface.
class LernDB extends Dexie {
  progress!: Table<Progress, string>
  answers!: Table<AnswerLog, number>
  reviews!: Table<ReviewDecision, string>
  importedCatalogs!: Table<CatalogMeta, string>
  importedQuestions!: Table<Question, string>
  files!: Table<{ id: string; name: string; blob: Blob; t: number }, string>

  constructor() {
    super('pharma-lernplattform')
    this.version(1).stores({
      progress: 'qid, due, lastAnswered',
      answers: '++id, qid, t',
      reviews: 'qid',
      importedCatalogs: 'id',
      importedQuestions: 'id, catalogId',
      files: 'id',
    })
  }
}

export const db = new LernDB()

export async function requestPersistence() {
  try {
    if (navigator.storage?.persist) await navigator.storage.persist()
  } catch {
    /* ignore */
  }
}

export interface Backup {
  app: 'pharma-lernplattform'
  version: 1
  exportedAt: string
  progress: Progress[]
  answers: AnswerLog[]
  reviews: ReviewDecision[]
  importedCatalogs: CatalogMeta[]
  importedQuestions: Question[]
}

export async function exportBackup(): Promise<Backup> {
  return {
    app: 'pharma-lernplattform',
    version: 1,
    exportedAt: new Date().toISOString(),
    progress: await db.progress.toArray(),
    answers: await db.answers.toArray(),
    reviews: await db.reviews.toArray(),
    importedCatalogs: await db.importedCatalogs.toArray(),
    importedQuestions: await db.importedQuestions.toArray(),
  }
}

/** Merge a backup into the local DB. For progress the more recently answered record wins. */
export async function importBackup(b: Backup) {
  if (b.app !== 'pharma-lernplattform') throw new Error('Keine gültige Sicherungsdatei.')
  await db.transaction('rw', [db.progress, db.answers, db.reviews, db.importedCatalogs, db.importedQuestions], async () => {
    for (const p of b.progress) {
      const cur = await db.progress.get(p.qid)
      if (!cur || (p.lastAnswered ?? 0) > (cur.lastAnswered ?? 0)) await db.progress.put(p)
    }
    const seen = new Set((await db.answers.toArray()).map((a) => `${a.qid}|${a.t}`))
    for (const a of b.answers) {
      if (!seen.has(`${a.qid}|${a.t}`)) await db.answers.add({ ...a, id: undefined })
    }
    for (const r of b.reviews) {
      const cur = await db.reviews.get(r.qid)
      if (!cur || r.t > cur.t) await db.reviews.put(r)
    }
    for (const c of b.importedCatalogs) if (!(await db.importedCatalogs.get(c.id))) await db.importedCatalogs.put(c)
    for (const q of b.importedQuestions) if (!(await db.importedQuestions.get(q.id))) await db.importedQuestions.put(q)
  })
}
