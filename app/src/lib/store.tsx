import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import type { CatalogMeta, ContentBundle, NotesIndex, Progress, Question, ReviewDecision } from './types'

export interface TopicNode {
  name: string
  catalogs: CatalogMeta[]
  questionIds: string[]
}

interface Ctx {
  loading: boolean
  error: string | null
  all: Question[] // every question incl. those under review
  learnable: Question[] // usable for learning (ok, or confirmed by the user)
  byId: Map<string, Question>
  catalogs: CatalogMeta[]
  topics: TopicNode[]
  progress: Map<string, Progress>
  reviews: Map<string, ReviewDecision>
  generatedAt: string | null
  notes: NotesIndex
}

const C = createContext<Ctx | null>(null)

export const asset = (p: string) => `${import.meta.env.BASE_URL}content/${p}`

export function isLearnable(q: Question, r?: ReviewDecision) {
  const sol = r?.solution ?? q.solution
  if (!sol || sol.length === 0) return false
  if (q.status === 'ok') return true
  return !!r?.confirmed
}

export function ContentProvider({ children }: { children: ReactNode }) {
  const [base, setBase] = useState<ContentBundle | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notes, setNotes] = useState<NotesIndex>({})

  useEffect(() => {
    fetch(asset('catalog.json'))
      .then((r) => {
        if (!r.ok) throw new Error(`Inhalte konnten nicht geladen werden (${r.status})`)
        return r.json()
      })
      .then(setBase)
      .catch((e) => setError(String(e.message ?? e)))
    // optional extra: learning works without the notes
    fetch(asset('notes.json')).then((r) => (r.ok ? r.json() : {})).then(setNotes).catch(() => {})
  }, [])

  const importedQ = useLiveQuery(() => db.importedQuestions.toArray(), [], [] as Question[])
  const importedC = useLiveQuery(() => db.importedCatalogs.toArray(), [], [] as CatalogMeta[])
  const progArr = useLiveQuery(() => db.progress.toArray(), [], [] as Progress[])
  const revArr = useLiveQuery(() => db.reviews.toArray(), [], [] as ReviewDecision[])

  const value = useMemo<Ctx>(() => {
    const reviews = new Map(revArr.map((r) => [r.qid, r]))
    const all: Question[] = [...(base?.questions ?? []), ...importedQ].map((q) => {
      const r = reviews.get(q.id)
      return r?.solution ? { ...q, solution: r.solution } : q
    })
    const learnable = all.filter((q) => isLearnable(q, reviews.get(q.id)))
    const catalogs = [...(base?.catalogs ?? []), ...importedC]
    const topicMap = new Map<string, TopicNode>()
    for (const c of catalogs) {
      if (!topicMap.has(c.topic)) topicMap.set(c.topic, { name: c.topic, catalogs: [], questionIds: [] })
      topicMap.get(c.topic)!.catalogs.push(c)
    }
    for (const q of learnable) topicMap.get(q.topic)?.questionIds.push(q.id)
    const topics = [...topicMap.values()].sort((a, b) => a.name.localeCompare(b.name, 'de'))
    return {
      loading: !base && !error,
      error,
      all,
      learnable,
      byId: new Map(all.map((q) => [q.id, q])),
      catalogs,
      topics,
      progress: new Map(progArr.map((p) => [p.qid, p])),
      reviews,
      generatedAt: base?.generatedAt ?? null,
      notes,
    }
  }, [base, error, notes, importedQ, importedC, progArr, revArr])

  return <C.Provider value={value}>{children}</C.Provider>
}

export function useContent() {
  const c = useContext(C)
  if (!c) throw new Error('ContentProvider fehlt')
  return c
}

/** Questions of a catalog in ORIGINAL order (section, then original number). */
export function inOriginalOrder(qs: Question[]): Question[] {
  const sec = (q: Question) => Number(q.id.split('|')[1] ?? 0)
  return [...qs].sort((a, b) => a.catalogId.localeCompare(b.catalogId) || sec(a) - sec(b) || a.num - b.num)
}
