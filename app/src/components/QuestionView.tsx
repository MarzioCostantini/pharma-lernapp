import { useEffect, useMemo, useState } from 'react'
import clsx from 'clsx'
import type { Question } from '../lib/types'
import { asset } from '../lib/store'
import type { Grade } from '../lib/srs'
import { parsePairs, scoreMC, scoreZuordnung, toGrade, usedElsewhere, zuordnungSlots } from '../lib/scoring'
import { OriginalImage } from './Original'
import { Icon } from './Icon'
import { Sheet } from './Sheet'
import { glossParts, useGlossary, type GlossPart } from '../lib/gloss'

export interface AnswerResult { ok: boolean; grade: Grade; given: string[]; detail?: string }

interface Props {
  q: Question
  reveal: boolean // colour the answers after submitting (false in exam mode)
  onSubmit: (r: AnswerResult) => void
  submitted: boolean
  narrow?: boolean // notes beside the question: fit the answer columns to the card, not to the screen
}

/** Original wording; on request a short explanation follows each technical term in brackets, visibly set apart. */
function Glossed({ parts, show }: { parts: GlossPart[]; show: boolean }) {
  return <>{parts.map((p, i) => <span key={i}>{p.text}{show && p.gloss && <span className="font-normal italic text-muted"> ({p.gloss})</span>}</span>)}</>
}

function Header({ q, counter }: { q: Question; counter?: React.ReactNode }) {
  const g = useGlossary()
  const [explain, setExplain] = useState(false) // off again for every new question
  const seen = new Set<string>()
  const text = glossParts(q.text, g, seen)
  const stem = q.stem ? glossParts(q.stem, g, seen) : null
  const hasTerms = [...text, ...(stem ?? [])].some((p) => p.gloss)
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <span className="chip bg-accent-soft text-accent">Frage {q.num}</span>
        <span className="min-w-0">{q.topic} · {q.section}</span>
        {hasTerms && (
          <button type="button" onClick={() => setExplain((x) => !x)} aria-expanded={explain}
            className="press ml-auto inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-accent hover:bg-accent-soft">
            <Icon name="book" className="h-4 w-4" />{explain ? 'Fachbegriffe ausblenden' : 'Fachbegriffe erklären'}
          </button>
        )}
      </div>
      <h2 className="whitespace-pre-line text-[17px] font-semibold leading-snug text-ink md:text-xl lg:text-[28px]">
        <span className="mr-1">{q.num}.</span><Glossed parts={text} show={explain} />
      </h2>
      {(q.hint || counter) && (
        <div className="flex items-baseline justify-between gap-3 text-[13px] font-medium text-muted sm:text-sm lg:text-base">
          {/* original "[Anzahl der korrekten Antworten: k]" shown without the brackets */}
          {q.hint && <span className="min-w-0">{q.hint.replace(/^\s*[[(]\s*/, '').replace(/\s*[\])|]\s*$/, '')}</span>}
          {counter}
        </div>
      )}
      {stem && <p className="whitespace-pre-line text-[15px] leading-relaxed lg:text-lg"><Glossed parts={stem} show={explain} /></p>}
      {q.figure && <OriginalImage q={q} defaultOpen label="Abbildung ansehen" />}
    </div>
  )
}

export function QuestionView(props: Props) {
  return props.q.type === 'mc' ? <MC {...props} /> : <Zuordnung {...props} />
}

function MC({ q, reveal, onSubmit, submitted, narrow }: Props) {
  const [chosen, setChosen] = useState<string[]>([])
  useEffect(() => setChosen([]), [q.id])
  // exactly as many answers as the question says ("[Anzahl der korrekten Antworten: k]")
  const max = q.k ?? q.solution?.length ?? 1
  const sol = new Set(q.solution ?? [])
  const full = chosen.length >= max

  const toggle = (l: string) => {
    if (submitted) return
    setChosen((c) => {
      if (c.includes(l)) return c.filter((x) => x !== l)
      if (max === 1) return [l] // single choice: switching is natural
      if (c.length >= max) return c // limit reached – deselect one first
      return [...c, l]
    })
  }
  const submit = () => {
    const r = scoreMC(q, chosen)
    // log the letters of the original PDF, so the answer history stays readable whatever order was shown
    onSubmit({ ok: r.ok, grade: toGrade(r.ok, sol.size - r.missed.length, sol.size), given: chosen.map((l) => q.options?.find((o) => o.l === l)?.orig ?? l).sort(), detail: r.wrongPicks.length ? `Falsch gewählt: ${r.wrongPicks.join(', ')}` : r.missed.length ? `Nicht gewählt: ${r.missed.join(', ')}` : undefined })
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
      const l = e.key.toLowerCase()
      if (!submitted && q.options?.some((o) => o.l === l)) toggle(l)
      if (e.key === 'Enter' && !submitted && chosen.length === max) submit()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="space-y-5">
      <Header q={q} counter={!submitted && (
        <span className={clsx('ml-auto shrink-0 whitespace-nowrap tabular-nums', chosen.length === max && 'font-semibold text-accent')} aria-live="polite">
          <span className="sm:hidden">{chosen.length}/{max} gewählt</span>
          <span className="hidden sm:inline">{chosen.length} von {max} {max === 1 ? 'Antwort' : 'Antworten'} gewählt</span>
        </span>
      )} />
      {q.columns && (
        <div lang="de" className="grid gap-2 px-4 pl-11 text-[11px] font-semibold leading-tight text-muted sm:text-xs" style={{ gridTemplateColumns: `repeat(${q.columns.length}, minmax(0, 1fr))` }}>
          {q.columns.map((c) => <span key={c} className="min-w-0 hyphens-auto [overflow-wrap:normal]">{c}</span>)}
        </div>
      )}
      <div className={clsx('grid gap-3 lg:gap-4', !q.columns && (narrow ? 'sm:grid-cols-2 md:grid-cols-[repeat(auto-fit,minmax(min(100%,230px),1fr))] lg:grid-cols-[repeat(auto-fit,minmax(min(100%,360px),1fr))]' : 'sm:grid-cols-2 lg:grid-cols-3'))} role={max > 1 ? 'group' : 'radiogroup'}>
        {q.options?.map((o) => {
          const picked = chosen.includes(o.l)
          const isSol = sol.has(o.l)
          const state = submitted && reveal ? (isSol ? (picked ? 'hit' : 'missed') : picked ? 'wrong' : 'dim') : picked ? 'picked' : 'idle'
          const locked = !submitted && !picked && full && max > 1
          return (
            <button key={o.l} type="button" onClick={() => toggle(o.l)} aria-pressed={picked} aria-disabled={locked}
              aria-label={state === 'hit' ? `${o.l}: richtig gewählt` : state === 'wrong' ? `${o.l}: falsch gewählt` : state === 'missed' ? `${o.l}: richtige Antwort, nicht gewählt` : undefined}
              className={clsx(
                'press flex min-h-[64px] w-full items-center gap-3 rounded-lg border-2 px-4 py-3 text-left text-[16px] leading-snug lg:gap-4 lg:px-5',
                narrow ? 'lg:text-[19px]' : 'lg:min-h-[120px] lg:py-5 lg:text-[21px]',
                state === 'idle' && 'border-line bg-surface hover:border-ink/25 hover:bg-bg',
                state === 'picked' && 'border-accent bg-accent-soft shadow-[0_0_0_3px_rgb(var(--accent)/0.12)]',
                state === 'hit' && 'border-good bg-good-soft text-good-ink',
                state === 'missed' && 'border-dashed border-good bg-good-soft text-good-ink',
                state === 'wrong' && 'border-bad bg-bad-soft text-bad-ink',
                state === 'dim' && 'border-line bg-surface opacity-55',
                locked && 'opacity-45',
                submitted && 'cursor-default active:scale-100',
              )}>
              <span className={clsx('w-5 shrink-0 text-center text-[17px] font-bold lg:text-[22px]',
                state === 'idle' || state === 'dim' ? 'text-ink' : state === 'picked' ? 'text-accent' : '')}>
                {o.l.toUpperCase()}
              </span>
              {q.columns ? (
                <span className="grid min-w-0 flex-1 gap-2 font-medium tabular-nums" style={{ gridTemplateColumns: `repeat(${q.columns.length}, minmax(0, 1fr))` }}>
                  {o.text.split(' | ').map((cell, ci) => <span key={ci} className="min-w-0">{cell}</span>)}
                </span>
              ) : (
                <span className="min-w-0 flex-1 font-medium">{o.text || <em className="font-normal opacity-80">(siehe Abbildung im Original)</em>}</span>
              )}
              {state === 'hit' && <span aria-hidden className="shrink-0 text-lg font-bold">✓</span>}
              {state === 'wrong' && <span aria-hidden className="shrink-0 text-lg font-bold">✕</span>}
              {state === 'missed' && <span className="shrink-0 rounded-md bg-good px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">richtig</span>}
            </button>
          )
        })}
      </div>
      {!submitted && (
        <button className="btn-primary w-full py-3.5 text-base lg:py-4 lg:text-lg" disabled={chosen.length !== max} onClick={submit}>Antwort prüfen</button>
      )}
    </div>
  )
}

function Zuordnung({ q, reveal, onSubmit, submitted }: Props) {
  const slots = useMemo(() => zuordnungSlots(q), [q])
  const [map, setMap] = useState<Map<number, string>>(new Map())
  const [open, setOpen] = useState<number | null>(null)
  useEffect(() => { setMap(new Map()); setOpen(null) }, [q.id])
  const sol = parsePairs(q.solution)
  const opts = (q.liste2 ?? []).map((x) => ({ l: x.l.toLowerCase(), text: x.text }))
  const complete = slots.every((n) => map.has(n))
  const used = usedElsewhere(q, map, open)
  const textOf = (l?: string) => opts.find((o) => o.l === l)?.text

  const choose = (n: number, l: string) => {
    setMap((m) => new Map(m).set(n, l))
    // jump to the next empty item – fewer taps on the phone
    const next = slots.find((s) => s > n && !map.has(s))
    setOpen(next ?? null)
  }
  const submit = () => {
    const r = scoreZuordnung(q, map)
    onSubmit({ ok: r.ok, grade: toGrade(r.ok, slots.length - r.wrongItems.length, slots.length), given: slots.map((n) => `${n}${map.get(n) ?? '?'}`), detail: r.wrongItems.length ? `Falsch zugeordnet: ${r.wrongItems.join(', ')}` : undefined })
  }

  return (
    <div className="space-y-5">
      <Header q={q} />
      <div className="space-y-2">
        <div className="label">Liste 2</div>
        <ul className="space-y-1 rounded-xl bg-subtle p-3 text-[15px] lg:p-5 lg:text-[19px]">
          {opts.map((o) => <li key={o.l} className="flex gap-2"><span className="font-bold text-muted">{o.l})</span><span className="min-w-0">{o.text || <em className="text-muted">Position {o.l.toUpperCase()} in der Abbildung</em>}</span></li>)}
        </ul>
      </div>
      <div className="space-y-2">
        <div className="label">Liste 1 · tippe ein Feld an und wähle die passende Antwort</div>
        {slots.map((n) => {
          const item = q.liste1?.find((x) => x.n === n)
          const v = map.get(n)
          const st = submitted && reveal ? (sol.get(n) === v ? 'ok' : 'bad') : 'idle'
          return (
            <button key={n} type="button" disabled={submitted} onClick={() => setOpen(n)}
              className={clsx('press flex min-h-[56px] w-full items-center gap-3 rounded-xl border-2 p-3 text-left disabled:cursor-default lg:min-h-[72px] lg:px-5 lg:text-[19px]',
                st === 'ok' ? 'border-good bg-good-soft text-good-ink' : st === 'bad' ? 'border-bad bg-bad-soft text-bad-ink' : v ? 'border-accent bg-accent-soft' : 'border-line bg-surface')}>
              <span className="w-6 shrink-0 font-bold opacity-80">{n}.</span>
              <span className="min-w-0 flex-1 font-medium">{item?.text || <em className="font-normal opacity-80">Position {n} (siehe Abbildung)</em>}</span>
              <span className={clsx('flex h-9 min-w-[2.5rem] shrink-0 items-center justify-center rounded-lg border-2 px-2 text-sm font-bold',
                st === 'ok' ? 'border-good bg-white' : st === 'bad' ? 'border-bad bg-white' : v ? 'border-accent bg-white text-accent' : 'border-dashed border-line text-muted')}>
                {v ?? 'wählen'}
              </span>
              {st === 'bad' && <span className="shrink-0 rounded-lg bg-good px-2 py-1 text-sm font-bold text-white">→ {sol.get(n)}</span>}
            </button>
          )
        })}
      </div>
      {!submitted && (
        <button className="btn-primary w-full py-3.5 text-base lg:py-4 lg:text-lg" disabled={!complete} onClick={submit}>Antwort prüfen</button>
      )}

      <Sheet open={open !== null} onClose={() => setOpen(null)} title={open !== null ? `${open}. ${q.liste1?.find((x) => x.n === open)?.text || `Position ${open}`}` : ''}
        media={q.figure && q.crop ? <img src={asset(q.crop)} alt={`Frage ${q.num} im Original`} className="max-h-[40dvh] w-full rounded-xl border border-line bg-white object-contain md:max-h-[80dvh]" /> : undefined}>
        <div className="space-y-2">
          {opts.map((o) => (
            <button key={o.l} type="button" disabled={used.has(o.l)} onClick={() => open !== null && choose(open, o.l)}
              className={clsx('press flex min-h-[52px] w-full items-start gap-3 rounded-xl border-2 px-4 py-3 text-left disabled:pointer-events-none disabled:cursor-default disabled:bg-subtle disabled:opacity-45',
                open !== null && map.get(open) === o.l ? 'border-accent bg-accent-soft' : 'border-line bg-surface')}>
              <span className="font-bold text-muted">{o.l})</span>
              <span className="min-w-0 flex-1 font-medium">{o.text || `Position ${o.l.toUpperCase()} in der Abbildung`}</span>
            </button>
          ))}
          {open !== null && map.has(open) && (
            <button type="button" className="btn-ghost w-full" onClick={() => { setMap((m) => { const c = new Map(m); c.delete(open); return c }); setOpen(null) }}>Auswahl entfernen</button>
          )}
        </div>
      </Sheet>
      {/* keep for screen readers which item answers point to */}
      <span className="sr-only">{[...map.entries()].map(([n, l]) => `${n} ${textOf(l)}`).join(', ')}</span>
    </div>
  )
}
