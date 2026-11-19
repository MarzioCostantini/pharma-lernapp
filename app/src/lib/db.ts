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
