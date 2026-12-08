// Pure merge logic for learning data (used in the browser and in the /api/profile function).
import type { AnswerLog, CatalogMeta, Progress, Question, ReviewDecision } from './types'

export interface ProfileData {
  app: 'pharma-lernplattform'
  version: 1
  name: string
  updatedAt: string
  progress: Progress[]
  answers: AnswerLog[]
  reviews: ReviewDecision[]
  importedCatalogs: CatalogMeta[]
  importedQuestions: Question[]
}

export const slugName = (name: string) =>
  name.trim().toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)

export function emptyProfile(name: string): ProfileData {
  return { app: 'pharma-lernplattform', version: 1, name, updatedAt: new Date(0).toISOString(), progress: [], answers: [], reviews: [], importedCatalogs: [], importedQuestions: [] }
}

/** Union of two profiles. Per question the more recently answered progress wins; answer logs are merged without duplicates. */
export function mergeProfiles(a: ProfileData, b: ProfileData): ProfileData {
  const prog = new Map<string, Progress>()
  for (const p of [...a.progress, ...b.progress]) {
    const cur = prog.get(p.qid)
    const newer = !cur || (p.lastAnswered ?? 0) > (cur.lastAnswered ?? 0) || ((p.lastAnswered ?? 0) === (cur.lastAnswered ?? 0) && p.seen > cur.seen)
    const win = newer ? p : cur
    // hiding is not an answer, so it must survive whichever record wins
    const hiddenUntil = Math.max(p.hiddenUntil ?? 0, cur?.hiddenUntil ?? 0)
    prog.set(p.qid, hiddenUntil ? { ...win, hiddenUntil } : win)
  }
  const ans = new Map<string, AnswerLog>()
  for (const x of [...a.answers, ...b.answers]) {
    const { id: _id, ...rest } = x
    void _id
    ans.set(`${x.qid}|${x.t}`, rest)
  }
  const rev = new Map<string, ReviewDecision>()
  for (const r of [...a.reviews, ...b.reviews]) {
    const cur = rev.get(r.qid)
    if (!cur || r.t > cur.t) rev.set(r.qid, r)
  }
  const cats = new Map<string, CatalogMeta>()
  for (const c of [...a.importedCatalogs, ...b.importedCatalogs]) if (!cats.has(c.id)) cats.set(c.id, c)
  const qs = new Map<string, Question>()
  for (const q of [...a.importedQuestions, ...b.importedQuestions]) if (!qs.has(q.id)) qs.set(q.id, q)
  return {
    app: 'pharma-lernplattform',
    version: 1,
    name: a.name || b.name,
    updatedAt: new Date().toISOString(),
    progress: [...prog.values()],
    answers: [...ans.values()].sort((x, y) => x.t - y.t),
    reviews: [...rev.values()],
    importedCatalogs: [...cats.values()],
    importedQuestions: [...qs.values()],
  }
}
