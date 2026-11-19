import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import { inOriginalOrder, useContent } from '../lib/store'
import { isError, pickSmart } from '../lib/srs'
import { recordAnswer } from '../lib/answer'
import { QuestionView, type AnswerResult } from '../components/QuestionView'
import { Bar, Empty } from '../components/ui'
import { Icon } from '../components/Icon'
import type { Mode, Question } from '../lib/types'

export const MODE_LABEL: Record<Mode, string> = {
  smart: 'Intelligentes Lernen',
  all: 'Alle Fragen',
  errors: 'Fehlertraining',
  exam: 'Prüfungsmodus',
}

function shuffle<T>(a: T[]): T[] {
  const r = [...a]
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[r[i], r[j]] = [r[j], r[i]]
  }
  return r
}

/** Build the question list for a session. Selection happens once when the session starts. */
export function useSessionQueue(mode: Mode, filter: { topics?: string[]; catalog?: string }, n: number) {
  const { learnable, progress } = useContent()
  const ref = useRef<string[] | null>(null)
  const pool = useMemo(
    () => learnable.filter((q) => (!filter.topics?.length || filter.topics.includes(q.topic)) && (!filter.catalog || q.catalogId === filter.catalog)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [learnable, filter.catalog, (filter.topics ?? []).join('|')],
  )
  if (ref.current === null && pool.length) {
    let ids: string[]
    if (mode === 'all') ids = inOriginalOrder(pool).map((q) => q.id)
    else if (mode === 'errors') ids = shuffle(pool.filter((q) => isError(progress.get(q.id))).map((q) => q.id)).slice(0, n)
    else if (mode === 'exam') ids = shuffle(pool.map((q) => q.id)).slice(0, n)
    else ids = pickSmart(pool.map((q) => q.id), progress, n)
    ref.current = ids
  }
  return ref.current ?? []
}

export default function SessionPage() {
  const [sp] = useSearchParams()
  const mode = (sp.get('mode') as Mode) || 'smart'
  const topics = sp.getAll('topic')
  const catalog = sp.get('catalog') ?? undefined
  const n = Number(sp.get('n') ?? (mode === 'exam' ? 30 : 20))
  const { byId } = useContent()
  const ids = useSessionQueue(mode, { topics, catalog }, n)
  const [i, setI] = useState(() => Math.max(0, Math.min(Number(sp.get('start') ?? 0), Math.max(0, ids.length - 1))))
  const [results, setResults] = useState<Record<string, AnswerResult>>({})
  const [done, setDone] = useState(false)
  const nav = useNavigate()
  const exam = mode === 'exam'

  const q: Question | undefined = byId.get(ids[i])
  const submitted = !!(q && results[q.id])

  const onSubmit = async (r: AnswerResult) => {
    if (!q) return
    setResults((x) => ({ ...x, [q.id]: r }))
    // haptic confirmation on the causal moment (Android; ignored elsewhere). Not in exam mode – no hint there.
    if (!exam) try { navigator.vibrate?.(r.ok ? 12 : [16, 70, 16]) } catch { /* ignore */ }
    await recordAnswer(q.id, r.ok, r.given, mode)
    if (exam) next()
  }
  const next = () => {
    if (i + 1 >= ids.length) setDone(true)
    else setI((x) => x + 1)
    window.scrollTo({ top: 0 })
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && submitted && !exam) { e.preventDefault(); next() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const title = MODE_LABEL[mode] + (catalog ? ` · ${byId.size ? [...byId.values()].find((x) => x.catalogId === catalog)?.subtopic ?? '' : ''}` : topics.length === 1 ? ` · ${topics[0]}` : '')

  if (!ids.length)
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <Empty>
          {mode === 'errors' ? 'Keine offenen Fehler – sehr gut! Fragen, die du falsch beantwortest, landen automatisch hier.' : 'Für diese Auswahl sind keine Fragen verfügbar.'}
          <div className="mt-4"><Link to="/" className="btn-ghost">Zur Übersicht</Link></div>
        </Empty>
      </div>
    )

  if (done) {
    const answered = ids.filter((id) => results[id])
    const correct = answered.filter((id) => results[id].ok).length
    const wrong = answered.filter((id) => !results[id].ok)
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <h1 className="text-2xl font-semibold">{exam ? 'Prüfungsergebnis' : 'Sitzung abgeschlossen'}</h1>
        <div className="card p-6">
          <div className="flex items-end justify-between">
            <div>
              <div className="label">Punktzahl</div>
              <div className="text-4xl font-semibold tabular-nums">{correct} / {answered.length}</div>
            </div>
            <div className={clsx('text-3xl font-semibold tabular-nums', correct / Math.max(1, answered.length) >= 0.5 ? 'text-good' : 'text-bad')}>
              {Math.round((correct / Math.max(1, answered.length)) * 100)} %
            </div>
          </div>
          <Bar className="mt-4" parts={[{ value: correct, className: 'bg-good', label: 'richtig' }, { value: answered.length - correct, className: 'bg-bad', label: 'falsch' }]} />
        </div>
        {wrong.length > 0 && (
          <div className="space-y-3">
            <h2 className="text-lg font-semibold">Falsch beantwortet ({wrong.length})</h2>
            {wrong.map((id) => {
              const wq = byId.get(id)!
              return (
                <div key={id} className="card space-y-1 p-4 text-sm">
                  <div className="text-xs text-muted">{wq.topic} · {wq.section} · Frage {wq.num}</div>
                  <div className="font-medium">{wq.num}. {wq.text}</div>
                  <div><span className="text-muted">Deine Antwort: </span><span className="font-semibold text-bad">{results[id].given.join(', ')}</span></div>
                  <div><span className="text-muted">Lösung: </span><span className="font-semibold text-good">{(wq.solution ?? []).join(', ')}</span></div>
                </div>
              )
            })}
          </div>
        )}
        <div className="flex flex-wrap gap-3">
          <button className="btn-primary" onClick={() => nav(0)}>Neue Runde</button>
          {wrong.length > 0 && <Link to="/lernen?mode=errors" className="btn-outline">Fehlertraining</Link>}
          <Link to="/" className="btn-ghost">Übersicht</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <button onClick={() => nav(-1)} className="press rounded-lg p-1.5 text-muted hover:bg-subtle" aria-label="Zurück"><Icon name="back" /></button>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{title}</div>
          <div className="mt-1.5 flex items-center gap-3">
            <Bar parts={[{ value: i + (submitted ? 1 : 0), className: 'bg-accent' }, { value: ids.length - i - (submitted ? 1 : 0), className: 'bg-transparent' }]} />
            <span className="shrink-0 text-xs tabular-nums text-muted">{i + 1} / {ids.length}</span>
          </div>
        </div>
        <button className="press text-sm font-medium text-muted hover:text-ink" onClick={() => setDone(true)}>Beenden</button>
      </div>
      {q && (
        <div className="card p-5 md:p-8" key={q.id}>
          <QuestionView q={q} reveal={!exam} onSubmit={onSubmit} submitted={submitted} />
        </div>
      )}
      {submitted && !exam && (
        <div className="flex justify-end">
          <button className="btn-primary" onClick={next} autoFocus>
            {i + 1 >= ids.length ? 'Auswertung' : 'Weiter'} <Icon name="arrow" className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  )
}
