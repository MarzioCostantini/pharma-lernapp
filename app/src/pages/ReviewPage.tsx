import { useState } from 'react'
import clsx from 'clsx'
import { useContent } from '../lib/store'
import { db } from '../lib/db'
import { scheduleSync } from '../lib/sync'
import { OriginalImage, SolutionSheet } from '../components/Original'
import { Empty } from '../components/ui'
import type { Question } from '../lib/types'

export default function ReviewPage() {
  const { all, reviews } = useContent()
  const [showDone, setShowDone] = useState(false)
  const items = all.filter((q) => q.status === 'review' || !q.solution?.length)
  const open = items.filter((q) => !reviews.get(q.id)?.confirmed)
  const done = items.filter((q) => reviews.get(q.id)?.confirmed)

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Prüfliste</h1>
        <p className="mt-1 text-muted">
          Fragen, die bei der Übernahme nicht zweifelsfrei waren. Sie erscheinen erst im Lernbereich, wenn du sie mit dem Original verglichen und bestätigt hast.
          Der Text wird dabei nie automatisch verändert.
        </p>
      </div>
      {open.length === 0 ? <Empty>Keine offenen Punkte. 🎉</Empty> : open.map((q) => <ReviewItem key={q.id} q={q} />)}
      {done.length > 0 && (
        <div className="space-y-3">
          <button className="text-sm font-medium text-accent" onClick={() => setShowDone((s) => !s)}>
            {showDone ? 'Bestätigte ausblenden' : `Bereits bestätigt (${done.length}) anzeigen`}
          </button>
          {showDone && done.map((q) => <ReviewItem key={q.id} q={q} />)}
        </div>
      )}
    </div>
  )
}

function ReviewItem({ q }: { q: Question }) {
  const { reviews } = useContent()
  const r = reviews.get(q.id)
  const [key, setKey] = useState((r?.solution ?? q.solution ?? []).join(', '))
  const needsKey = !q.solution?.length
  const parsed = key.split(/[,\s]+/).map((x) => x.trim().toLowerCase()).filter(Boolean)
  const valid = q.type === 'mc' ? parsed.length > 0 && parsed.every((x) => /^[a-e]$/.test(x)) : parsed.length > 0 && parsed.every((x) => /^\d+[a-z]$/.test(x))

  const confirm = async () => {
    await db.reviews.put({ qid: q.id, confirmed: true, solution: needsKey ? parsed : undefined, t: Date.now() })
    scheduleSync(300)
  }
  const undo = async () => { await db.reviews.delete(q.id); scheduleSync(300) }

  return (
    <div className={clsx('card space-y-4 p-5', r?.confirmed && 'opacity-70')}>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <span className="chip bg-accent-soft text-accent">Frage {q.num}</span>
        <span>{q.topic} · {q.subtopic} · {q.section}</span>
      </div>
      <ul className="space-y-1 text-sm">
        {q.reasons.map((x, i) => <li key={i} className="rounded-lg bg-warn-soft px-3 py-1.5 text-warn">{x}</li>)}
        {needsKey && !q.reasons.length && <li className="rounded-lg bg-warn-soft px-3 py-1.5 text-warn">Lösung fehlt</li>}
      </ul>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2 text-[15px]">
          <div className="label">Übernommener Text</div>
          <p className="font-medium">{q.num}. {q.text}</p>
          {q.hint && <p className="text-sm text-muted">{q.hint}</p>}
          {q.stem && <p className="whitespace-pre-line">{q.stem}</p>}
          {q.options?.map((o) => <p key={o.l}><span className="font-semibold text-muted">{o.l})</span> {o.text}</p>)}
          {q.liste1 && <div className="pt-1"><div className="label">Liste 1</div>{q.liste1.map((x) => <p key={x.n}>{x.n}. {x.text || '(Abbildung)'}</p>)}</div>}
          {q.liste2 && <div className="pt-1"><div className="label">Liste 2</div>{q.liste2.map((x) => <p key={x.l}>{x.l}) {x.text || '(Abbildung)'}</p>)}</div>}
          <p className="pt-1 text-sm"><span className="text-muted">Lösung: </span><span className="font-semibold">{(q.solution ?? []).join(', ') || '—'}</span></p>
        </div>
        <div className="space-y-3">
          <OriginalImage q={q} defaultOpen />
          <SolutionSheet q={q} />
        </div>
      </div>
      {r?.confirmed ? (
        <div className="flex items-center justify-between rounded-xl bg-good-soft px-4 py-2 text-sm text-good">
          Bestätigt – im Lernbereich. <button className="font-medium underline" onClick={undo}>Rückgängig</button>
        </div>
      ) : (
        <div className="flex flex-wrap items-end gap-3">
          {needsKey && (
            <label className="flex-1 space-y-1 text-sm">
              <span className="label">Lösung aus dem Lösungsbogen ablesen</span>
              <input value={key} onChange={(e) => setKey(e.target.value)} placeholder={q.type === 'mc' ? 'z. B. a, e' : 'z. B. 1d, 2a, 3b'}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2" />
            </label>
          )}
          <button className="btn-primary" disabled={needsKey && !valid} onClick={confirm}>Stimmt mit dem Original überein</button>
        </div>
      )}
    </div>
  )
}
