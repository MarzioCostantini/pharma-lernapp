import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import { inOriginalOrder, useContent } from '../lib/store'
import { DAY, emptyProgress, isLearned, pickErrors, pickSmart, repeatInRound, requeue, ROUND, schedule, type Repeat } from '../lib/srs'
import { hideForToday, recordAnswer } from '../lib/answer'
import { dropFromQueue, toBoxes } from '../lib/boxes'
import { shuffleOptions } from '../lib/scoring'
import { QuestionView, type AnswerResult } from '../components/QuestionView'
import { Bar, Empty } from '../components/ui'
import { OriginalImage, SolutionSheet } from '../components/Original'
import { HandNotes } from '../components/HandNotes'
import { Icon } from '../components/Icon'
import { SourceDot } from '../components/SourceDot'
import type { Mode, Progress, Question } from '../lib/types'

export const MODE_LABEL: Record<Mode, string> = {
  smart: 'Intelligentes Lernen',
  all: 'Alle Fragen',
  errors: 'Falsche Fragen wiederholen',
  new: 'Neue Fragen lernen',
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
    // the exam always draws from everything
    const open = mode === 'exam' ? pool : pool.filter((q) => (progress.get(q.id)?.hiddenUntil ?? 0) <= Date.now())
    let ids: string[]
    if (mode === 'all') ids = inOriginalOrder(open).map((q) => q.id)
    else if (mode === 'errors') ids = pickErrors(open.map((q) => q.id), progress, n)
    else if (mode === 'new') ids = shuffle(open.filter((q) => !progress.get(q.id)?.seen).map((q) => q.id)).slice(0, n)
    else if (mode === 'exam') ids = shuffle(pool.map((q) => q.id)).slice(0, n)
    else ids = pickSmart(open.map((q) => q.id), progress, n)
    ref.current = ids
  }
  return ref.current ?? []
}

export default function SessionPage() {
  const [sp] = useSearchParams()
  const mode = (sp.get('mode') as Mode) || 'smart'
  const topics = sp.getAll('topic')
  const catalog = sp.get('catalog') ?? undefined
  const n = Number(sp.get('n') ?? (mode === 'exam' ? 30 : ROUND))
  const { byId, notes, progress } = useContent()
  const initial = useSessionQueue(mode, { topics, catalog }, n)
  // the queue grows during the session: questions come back until they are learned (rules in lib/srs.ts)
  const [ids, setIds] = useState<string[]>(initial)
  useEffect(() => { if (!ids.length && initial.length) setIds(initial) }, [initial, ids.length])
  const [i, setI] = useState(() => Math.max(0, Math.min(Number(sp.get('start') ?? 0), Math.max(0, initial.length - 1))))
  const [results, setResults] = useState<Record<number, AnswerResult>>({}) // by queue position
  const [plan, setPlan] = useState<Record<number, Plan>>({}) // what happens next with the answered question
  const [done, setDone] = useState(false)
  const nav = useNavigate()
  const exam = mode === 'exam'

  const raw = byId.get(ids[i])
  // new answer order for every showing (queue position i), stable while it is on screen
  const q: Question | undefined = useMemo(() => raw && shuffleOptions(raw), [raw, i])
  const submitted = !!results[i]
  const beside = !exam && !!q && !!notes[q.id]?.length // handwritten notes to the right of the answers (≥ md)
  const width = beside ? 'max-w-5xl lg:max-w-[1600px]' : 'max-w-5xl lg:max-w-[1200px]'
  const boxes = toBoxes(ids, results)
  const box = boxes.findIndex((b) => b.id === ids[i])

  const onSubmit = async (r: AnswerResult) => {
    if (!q) return
    setResults((x) => ({ ...x, [i]: r }))
    if (!exam) {
      const after = schedule(progress.get(q.id) ?? emptyProgress(q.id), r.grade)
      // "Alle Fragen" goes through the catalog once: only wrong or partly right questions come back
      const again = mode === 'all' && r.ok ? null : repeatInRound(r.grade, after)
      setPlan((x) => ({ ...x, [i]: { again, after, left: ids.length - i - 1 } }))
      setIds((list) => requeue(list, i, again))
    }
    // haptic confirmation on the causal moment (Android; ignored elsewhere). Not in exam mode – no hint there.
    if (!exam) try { navigator.vibrate?.(r.ok ? 12 : [16, 70, 16]) } catch { /* ignore */ }
    await recordAnswer(q.id, r.grade, r.given, mode)
    if (exam) next()
  }
  const next = () => {
    if (i + 1 >= ids.length) setDone(true)
    else setI((x) => x + 1)
    window.scrollTo({ top: 0 })
  }

  const hide = async () => {
    if (!q) return
    const list = dropFromQueue(ids, i, submitted)
    const nextPos = submitted ? i + 1 : i
    if (nextPos >= list.length) setDone(true)
    else { setIds(list); setI(nextPos) }
    window.scrollTo({ top: 0 })
    await hideForToday(q.id)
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
      <div className="mx-auto max-w-5xl space-y-4">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <Empty>
          {mode === 'errors' ? 'Keine offenen Fehler – sehr gut! Fragen, die du falsch beantwortest, landen automatisch hier.' : mode === 'new' ? 'Alle Fragen sind gelernt. Ab jetzt kannst du dich ganz auf deine Fehler konzentrieren.' : 'Für diese Auswahl sind keine Fragen verfügbar. Für heute ausgeblendete Fragen kommen morgen wieder.'}
          <div className="mt-4"><Link to="/" className="btn-ghost">Zur Übersicht</Link></div>
        </Empty>
      </div>
    )

  if (done) {
    // score = first attempt per question; repeats only help learning
    const first = new Map<string, AnswerResult>()
    ids.forEach((id, pos) => { if (results[pos] && !first.has(id)) first.set(id, results[pos]) })
    const answered = [...first.keys()]
    const correct = answered.filter((id) => first.get(id)!.ok).length
    const wrong = answered.filter((id) => !first.get(id)!.ok)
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
                  <div><span className="text-muted">Deine Antwort: </span><span className="font-semibold text-bad">{first.get(id)!.given.join(', ')}</span></div>
                  <div><span className="text-muted">Lösung: </span><span className="font-semibold text-good">{(wq.solution ?? []).join(', ')}</span></div>
                </div>
              )
            })}
          </div>
        )}
        <div className="flex flex-wrap gap-3">
          <button className="btn-primary" onClick={() => nav(0)}>Neue Runde</button>
          {wrong.length > 0 && <Link to={`/lernen?mode=errors${topics.map((t) => `&topic=${encodeURIComponent(t)}`).join('')}${catalog ? `&catalog=${catalog}` : ''}`} className="btn-outline">Falsche Fragen wiederholen</Link>}
          <Link to="/" className="btn-ghost">Übersicht</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div className="chrome chrome-top sticky top-0 z-20 -mx-4 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="mx-auto max-w-5xl space-y-3 lg:max-w-none lg:space-y-5 lg:px-4 lg:py-2">
          <div className="flex items-center gap-3">
            <button onClick={() => nav(-1)} className="press -ml-1.5 rounded-lg p-1.5 text-ink hover:bg-subtle" aria-label="Schließen"><Icon name="close" /></button>
            <div className="min-w-0 flex-1 truncate text-[15px] font-bold sm:text-base lg:text-xl">{title}</div>
            <span className="shrink-0 text-sm tabular-nums text-muted">{box + 1} / {boxes.length}</span>
            <button className="press shrink-0 rounded-lg px-2 py-1 text-sm font-semibold text-muted hover:bg-subtle hover:text-ink" onClick={() => setDone(true)}>Beenden</button>
          </div>
          <QuestionBoxes boxes={boxes} current={box} exam={exam} />
        </div>
      </div>
      {q && (
        <div className={clsx('mx-auto grid gap-x-5', width, beside && 'md:grid-cols-[minmax(0,11fr)_minmax(0,9fr)] md:grid-rows-[auto_auto_1fr]')} key={`${i}-${q.id}`}>
          <div className={clsx('min-w-0 rounded-xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgb(15_32_45/0.04)] sm:p-6', beside ? 'xl:p-8' : 'md:p-8 lg:p-10')}>
            <QuestionView q={q} reveal={!exam} onSubmit={onSubmit} submitted={submitted} narrow={beside} />
          </div>
          {beside && (
            <div className={clsx('min-w-0 md:col-start-2 md:row-span-3 md:row-start-1 md:mt-0', submitted && 'mt-3')}>
              <div className="md:sticky md:top-24 lg:top-28"><HandNotes q={q} submitted={submitted} /></div>
            </div>
          )}
          {!exam && (
            <div className="mt-2 flex justify-end">
              <button type="button" className="press min-h-[44px] rounded-lg px-3 text-sm font-semibold text-muted hover:bg-subtle hover:text-ink" onClick={hide}>Heute ausblenden</button>
            </div>
          )}
          {submitted && !exam && (
            <div className="fade-in card mt-5 min-w-0 self-start p-5 md:p-6 lg:p-8">
              <FeedbackBody q={q} r={results[i]} plan={plan[i]} />
            </div>
          )}
        </div>
      )}
      {q && submitted && !exam && (
        <>
          <div className="h-20" aria-hidden />
          <div className="chrome chrome-bottom fixed inset-x-0 bottom-0 z-30 pb-[env(safe-area-inset-bottom)]">
            <div className={clsx('mx-auto p-3', !beside && 'lg:px-0', width)}>
              <button className="btn-primary w-full py-3.5 text-base" onClick={next} autoFocus>
                {i + 1 >= ids.length ? 'Auswertung' : 'Nächste Frage'} <Icon name="arrow" className="h-4 w-4" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

interface Plan { again: Repeat; after: Progress; left: number }

/** Says when the question comes up again, like the hints below StudySmarter's rating buttons. */
function planText({ again, after, left }: Plan): string {
  if (again && left === 0) return 'Diese Frage kommt gleich noch einmal.'
  if (again === 'soon') return left >= 3 ? 'Diese Frage kommt in 4 Fragen wieder.' : 'Diese Frage kommt am Ende der Runde noch einmal.'
  if (again === 'end') return after.lastResult === 'correct' ? 'Noch einmal richtig, dann ist die Frage gelernt. Sie kommt am Ende der Runde wieder.' : 'Diese Frage kommt am Ende der Runde noch einmal.'
  if (!isLearned(after)) return 'Noch einmal richtig, dann ist die Frage gelernt.'
  const days = Math.max(1, Math.round((after.due - new Date().setHours(0, 0, 0, 0)) / DAY))
  return `Gelernt. Nächste Wiederholung ${days === 1 ? 'morgen' : `in ${days} Tagen`}.`
}

function FeedbackBody({ q, r, plan }: { q: Question; r: AnswerResult; plan?: Plan }) {
  return (
    <div className="space-y-4">
      <div className={clsx('flex items-center gap-3 rounded-xl border-2 px-4 py-3', r.ok ? 'border-good bg-good-soft text-good-ink' : 'border-bad bg-bad-soft text-bad-ink')}>
        <span className={clsx('flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl font-bold text-white', r.ok ? 'bg-good' : 'bg-bad')}>{r.ok ? '✓' : '✕'}</span>
        <div className="min-w-0">
          <div className="text-lg font-bold">{r.ok ? 'Richtig!' : r.grade === 'ok' ? 'Teilweise richtig' : 'Leider falsch'}</div>
          <div className="text-sm">{q.options?.[0]?.orig ? 'Richtige Antwort' : 'Lösung laut Lösungsbogen'}: <b>{(q.solution ?? []).join(', ')}</b></div>
        </div>
      </div>
      {!r.ok && r.detail && <p className="text-sm font-medium text-bad-ink">{r.detail}</p>}
      {plan && <p className="text-sm text-muted">{planText(plan)}</p>}
      {q.mnemonic && (
        <div className="space-y-1.5 rounded-2xl bg-[#fff7ed] p-4">
          <span className="label">Eselsbrücke</span>
          <p className="text-[15px] font-medium leading-relaxed lg:text-lg">{q.mnemonic}</p>
        </div>
      )}
      {q.explanation && (
        <div className={clsx('space-y-1.5 rounded-2xl p-4', q.explanationConflict ? 'bg-warn-soft' : 'bg-subtle')}>
          <div className="flex items-center justify-between gap-2">
            <span className="label">Warum?</span>
            <SourceDot origin={q.explanationOrigin ?? 'claude'} source={q.explanationSource} />
          </div>
          <p className="text-[15px] leading-relaxed lg:text-lg">{q.explanation}</p>
        </div>
      )}
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {!q.figure && <OriginalImage q={q} />}
        <SolutionSheet q={q} />
      </div>
    </div>
  )
}

/**
 * One small box per question of the current session: green = right, red = wrong, grey = still open,
 * dark outline = current question. Long sessions ("Alle Fragen") are shown in pages of 20 boxes.
 */
function QuestionBoxes({ boxes, current, exam }: { boxes: { id: string; r?: AnswerResult }[]; current: number; exam: boolean }) {
  const PAGE = 20
  const paged = boxes.length > 40
  const start = paged ? Math.floor(current / PAGE) * PAGE : 0
  const end = paged ? Math.min(boxes.length, start + PAGE) : boxes.length
  const answered = boxes.filter((b) => b.r).length
  return (
    <div className="flex items-center gap-3">
      <div className={clsx('flex flex-1 items-center', end - start > 24 ? 'gap-[3px]' : 'gap-1 sm:gap-1.5')}
        role="progressbar" aria-valuemin={0} aria-valuemax={boxes.length} aria-valuenow={answered} aria-label={`${answered} von ${boxes.length} Fragen beantwortet`}>
        {boxes.slice(start, end).map(({ id, r }, k) => {
          const pos = start + k
          return (
            <span key={id} title={`Frage ${pos + 1}${r ? (exam ? ' – beantwortet' : r.ok ? ' – richtig' : ' – falsch') : ''}`}
              className={clsx('h-2.5 lg:h-3 min-w-0 flex-1 rounded-full border transition-colors duration-150',
                r ? (exam ? 'border-ink/50 bg-ink/40' : r.ok ? 'border-good-ink bg-good' : 'border-bad-ink bg-bad') : 'border-transparent bg-line',
                pos === current && 'border-2 !border-ink',
                pos === current && !r && 'bg-surface')} />
          )
        })}
      </div>
      {paged && <span className="shrink-0 text-xs tabular-nums text-muted">{start + 1}–{end}</span>}
    </div>
  )
}
