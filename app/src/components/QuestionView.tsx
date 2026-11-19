import { useEffect, useMemo, useState } from 'react'
import clsx from 'clsx'
import { DndContext, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import type { Question } from '../lib/types'
import { parsePairs, scoreMC, scoreZuordnung, zuordnungSlots } from '../lib/scoring'
import { OriginalImage, SolutionSheet } from './Original'

export interface AnswerResult { ok: boolean; given: string[] }

interface Props {
  q: Question
  reveal: boolean // show evaluation (false in exam mode)
  onSubmit: (r: AnswerResult) => void
  submitted: boolean
}

function Header({ q }: { q: Question }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <span className="chip bg-accent-soft text-accent">Frage {q.num}</span>
        <span>{q.topic}</span>
        <span aria-hidden>·</span>
        <span>{q.section}</span>
      </div>
      <h2 className="whitespace-pre-line text-lg font-semibold leading-snug md:text-xl">
        <span className="mr-1.5 text-muted">{q.num}.</span>
        {q.text}
      </h2>
      {q.hint && <p className="text-sm text-muted">{q.hint}</p>}
      {q.stem && <p className="whitespace-pre-line text-[15px] leading-relaxed">{q.stem}</p>}
      {q.figure && <OriginalImage q={q} defaultOpen label="Abbildung ansehen" />}
    </div>
  )
}

export function QuestionView(props: Props) {
  return props.q.type === 'mc' ? <MC {...props} /> : <Zuordnung {...props} />
}

function MC({ q, reveal, onSubmit, submitted }: Props) {
  const [chosen, setChosen] = useState<string[]>([])
  useEffect(() => setChosen([]), [q.id])
  const multi = (q.k ?? q.solution?.length ?? 1) > 1
  const res = submitted ? scoreMC(q, chosen) : null
  const sol = new Set(q.solution ?? [])

  const toggle = (l: string) => {
    if (submitted) return
    setChosen((c) => (multi ? (c.includes(l) ? c.filter((x) => x !== l) : [...c, l]) : c[0] === l ? [] : [l]))
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
      const l = e.key.toLowerCase()
      if (!submitted && q.options?.some((o) => o.l === l)) toggle(l)
      if (e.key === 'Enter' && !submitted && chosen.length) onSubmit({ ok: scoreMC(q, chosen).ok, given: [...chosen].sort() })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="space-y-5">
      <Header q={q} />
      <div className="space-y-2.5" role={multi ? 'group' : 'radiogroup'}>
        {q.options?.map((o) => {
          const picked = chosen.includes(o.l)
          const isSol = sol.has(o.l)
          const state = submitted && reveal ? (isSol ? (picked ? 'hit' : 'missed') : picked ? 'wrong' : 'idle') : picked ? 'picked' : 'idle'
          return (
            <button
              key={o.l}
              type="button"
              onClick={() => toggle(o.l)}
              aria-pressed={picked}
              className={clsx(
                'press flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left text-[15px] leading-relaxed md:text-base',
                state === 'idle' && 'border-line bg-surface hover:border-muted/40',
                state === 'picked' && 'border-accent bg-accent-soft',
                state === 'hit' && 'border-good bg-good-soft',
                state === 'missed' && 'border-good border-dashed bg-surface',
                state === 'wrong' && 'border-bad bg-bad-soft',
                submitted && 'cursor-default active:scale-100',
              )}
            >
              <span className={clsx('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-xs font-semibold',
                picked ? 'border-transparent bg-accent text-white dark:text-bg' : 'border-line text-muted',
                state === 'hit' && '!bg-good', state === 'wrong' && '!bg-bad')}>
                {o.l}
              </span>
              <span className="flex-1">{o.text || <em className="text-muted">(siehe Abbildung im Original)</em>}</span>
              {state === 'missed' && <span className="chip bg-good-soft text-good">richtig</span>}
            </button>
          )
        })}
      </div>
      {!submitted ? (
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-muted">{multi ? 'Mehrere Antworten auswählen' : 'Eine Antwort auswählen'}<span className="hidden md:inline"> · Tasten a–e, Enter</span></span>
          <button className="btn-primary" disabled={!chosen.length} onClick={() => onSubmit({ ok: scoreMC(q, chosen).ok, given: [...chosen].sort() })}>
            Antwort prüfen
          </button>
        </div>
      ) : reveal ? (
        <Feedback q={q} ok={res!.ok} detail={res!.wrongPicks.length ? `Falsch gewählt: ${res!.wrongPicks.join(', ')}` : res!.missed.length ? `Nicht gewählt: ${res!.missed.join(', ')}` : undefined} />
      ) : null}
    </div>
  )
}

function Chip({ id, text, used, selected, onTap, disabled }: { id: string; text: string; used: number; selected: boolean; onTap: () => void; disabled: boolean }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id, disabled })
  return (
    <button
      ref={setNodeRef}
      type="button"
      onClick={onTap}
      {...listeners}
      {...attributes}
      style={transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0) scale(1.02)`, zIndex: 30, transition: 'none' } : undefined}
      className={clsx('press flex w-full items-start gap-2 rounded-xl border px-3 py-2 text-left text-sm touch-none',
        selected ? 'border-accent bg-accent-soft' : 'border-line bg-surface hover:border-muted/40', isDragging && 'opacity-90 shadow-xl ring-1 ring-accent/30')}
    >
      <span className="font-semibold text-muted">{id})</span>
      <span className="flex-1">{text || <em className="text-muted">Position {id.toUpperCase()} in der Abbildung</em>}</span>
      {used > 0 && <span className="chip bg-subtle text-muted">{used}×</span>}
    </button>
  )
}

function Slot({ n, text, value, onTap, state, solLetter }: { n: number; text: string; value?: string; onTap: () => void; state: 'idle' | 'ok' | 'bad'; solLetter?: string }) {
  const { setNodeRef, isOver } = useDroppable({ id: `slot-${n}` })
  return (
    <div ref={setNodeRef} className={clsx('flex items-stretch gap-3 rounded-xl border p-2 pl-3',
      state === 'ok' ? 'border-good bg-good-soft' : state === 'bad' ? 'border-bad bg-bad-soft' : isOver ? 'border-accent bg-accent-soft' : 'border-line bg-surface')}>
      <div className="flex flex-1 items-center gap-2 text-[15px]">
        <span className="font-semibold text-muted">{n}.</span>
        <span>{text || <em className="text-muted">Position {n} (siehe Abbildung)</em>}</span>
      </div>
      <button type="button" onClick={onTap}
        className={clsx('press min-w-[3rem] rounded-lg border border-dashed px-3 text-sm font-semibold', value ? 'border-solid border-accent bg-surface text-accent' : 'border-line text-muted')}>
        {value ?? '–'}
      </button>
      {state === 'bad' && solLetter && <span className="self-center pr-1 text-sm font-semibold text-good">→ {solLetter}</span>}
    </div>
  )
}

function Zuordnung({ q, reveal, onSubmit, submitted }: Props) {
  const slots = useMemo(() => zuordnungSlots(q), [q])
  const [map, setMap] = useState<Map<number, string>>(new Map())
  const [picked, setPicked] = useState<string | null>(null)
  useEffect(() => { setMap(new Map()); setPicked(null) }, [q.id])
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }))
  const sol = parsePairs(q.solution)
  const res = submitted ? scoreZuordnung(q, map) : null
  const letters = (q.liste2 ?? []).map((x) => x.l.toLowerCase())

  const assign = (n: number, l: string) => setMap((m) => new Map(m).set(n, l))
  const onDragEnd = (e: DragEndEvent) => {
    if (submitted || !e.over) return
    const n = Number(String(e.over.id).replace('slot-', ''))
    assign(n, String(e.active.id))
    setPicked(null)
  }
  const onSlotTap = (n: number) => {
    if (submitted) return
    if (picked) { assign(n, picked); setPicked(null) } else setMap((m) => { const c = new Map(m); c.delete(n); return c })
  }
  const complete = slots.every((n) => map.has(n))
  const given = slots.map((n) => `${n}${map.get(n) ?? '?'}`)

  return (
    <div className="space-y-5">
      <Header q={q} />
      <DndContext sensors={sensors} onDragEnd={onDragEnd}>
        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-2">
            <div className="label">Liste 1</div>
            {slots.map((n) => {
              const item = q.liste1?.find((x) => x.n === n)
              const st = submitted && reveal ? (sol.get(n) === map.get(n) ? 'ok' : 'bad') : 'idle'
              return <Slot key={n} n={n} text={item?.text ?? ''} value={map.get(n)} onTap={() => onSlotTap(n)} state={st} solLetter={sol.get(n)} />
            })}
          </div>
          <div className="space-y-2">
            <div className="label">Liste 2 {!submitted && <span className="normal-case tracking-normal">· antippen, dann Feld wählen – oder ziehen</span>}</div>
            {letters.map((l, i) => (
              <Chip key={l} id={l} text={q.liste2![i].text} used={[...map.values()].filter((v) => v === l).length}
                selected={picked === l} disabled={submitted} onTap={() => !submitted && setPicked((p) => (p === l ? null : l))} />
            ))}
          </div>
        </div>
      </DndContext>
      {!submitted ? (
        <div className="flex justify-end">
          <button className="btn-primary" disabled={!complete} onClick={() => onSubmit({ ok: scoreZuordnung(q, map).ok, given })}>Antwort prüfen</button>
        </div>
      ) : reveal ? (
        <Feedback q={q} ok={res!.ok} detail={res!.wrongItems.length ? `Falsch zugeordnet: ${res!.wrongItems.join(', ')}` : undefined} />
      ) : null}
    </div>
  )
}

function Feedback({ q, ok, detail }: { q: Question; ok: boolean; detail?: string }) {
  return (
    <div className={clsx('fade-in space-y-3 rounded-xl border p-4', ok ? 'border-good/40 bg-good-soft' : 'border-bad/40 bg-bad-soft')}>
      <div className={clsx('text-base font-semibold', ok ? 'text-good' : 'text-bad')}>{ok ? 'Richtig' : 'Falsch'}</div>
      <div className="text-sm">
        <span className="text-muted">Lösung laut Lösungsbogen: </span>
        <span className="font-semibold">{(q.solution ?? []).join(', ')}</span>
      </div>
      {detail && <div className="text-sm text-muted">{detail}</div>}
      {q.explanation && (
        <div className="rounded-lg bg-surface p-3 text-sm">
          <div className="label mb-1">Zusätzliche Erklärung (nicht Teil des Originals)</div>
          {q.explanation}
        </div>
      )}
      <div className="flex flex-wrap gap-4">
        {!q.figure && <OriginalImage q={q} />}
        <SolutionSheet q={q} />
      </div>
    </div>
  )
}
