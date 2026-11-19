import { Link, useParams } from 'react-router-dom'
import { useState } from 'react'
import clsx from 'clsx'
import { inOriginalOrder, useContent } from '../lib/store'
import { computeStats, pct } from '../lib/stats'
import { isError, mastery } from '../lib/srs'
import { Bar, MasteryChip, masteryColors } from '../components/ui'
import { Icon } from '../components/Icon'

export default function TopicPage() {
  const { topic = '' } = useParams()
  const name = decodeURIComponent(topic)
  const { topics, learnable, progress } = useContent()
  const t = topics.find((x) => x.name === name)
  const [open, setOpen] = useState<string | null>(null)
  if (!t) return <div className="text-muted">Thema nicht gefunden.</div>
  const qs = learnable.filter((q) => q.topic === name)
  const s = computeStats(qs, progress)
  const enc = encodeURIComponent(name)

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-3">
        <Link to="/" className="press rounded-lg p-1.5 text-muted hover:bg-subtle" aria-label="Zurück"><Icon name="back" /></Link>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{name}</h1>
          <p className="text-sm text-muted">{s.total} Fragen · Trefferquote {pct(s.rate)} · {s.byMastery.sicher} sicher</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Link to={`/lernen?mode=smart&topic=${enc}`} className="btn-primary py-3">Intelligent lernen</Link>
        <Link to={`/lernen?mode=all&topic=${enc}`} className="btn-outline py-3">Alle Fragen (Originalreihenfolge)</Link>
        <Link to={`/lernen?mode=errors&topic=${enc}`} className="btn-outline py-3">Fehlertraining ({qs.filter((q) => isError(progress.get(q.id))).length})</Link>
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Unterthemen</h2>
        {t.catalogs.map((c) => {
          const cq = inOriginalOrder(qs.filter((q) => q.catalogId === c.id))
          const cs = computeStats(cq, progress)
          const isOpen = open === c.id
          return (
            <div key={c.id} className="card">
              <div className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{c.subtopic}</div>
                  <div className="truncate text-xs text-muted" title={c.qFile}>{c.qFile}</div>
                </div>
                <div className="flex gap-2">
                  <Link to={`/lernen?mode=smart&catalog=${c.id}`} className="btn-ghost">Lernen</Link>
                  <Link to={`/lernen?mode=all&catalog=${c.id}`} className="btn-ghost">Alle {cq.length}</Link>
                  <button className="btn-ghost" onClick={() => setOpen(isOpen ? null : c.id)} aria-expanded={isOpen}>
                    <Icon name="list" className="h-4 w-4" />
                  </button>
                </div>
                <Bar className="basis-full" parts={[
                  { value: cs.byMastery.sicher, className: masteryColors.sicher }, { value: cs.byMastery.lernend, className: masteryColors.lernend },
                  { value: cs.byMastery.unsicher, className: masteryColors.unsicher }, { value: cs.byMastery.neu, className: masteryColors.neu },
                ]} />
              </div>
              {isOpen && (
                <ul className="divide-y divide-line border-t border-line">
                  {cq.map((q) => {
                    const p = progress.get(q.id)
                    return (
                      <li key={q.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                        <span className="w-10 shrink-0 tabular-nums text-muted">{q.type === 'zuordnung' ? 'Z' : ''}{q.num}.</span>
                        <span className="min-w-0 flex-1 truncate">{q.text}</span>
                        <span className={clsx('hidden shrink-0 tabular-nums text-xs text-muted sm:inline')}>{p ? `${p.correct}/${p.seen}` : ''}</span>
                        <MasteryChip m={mastery(p)} />
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
