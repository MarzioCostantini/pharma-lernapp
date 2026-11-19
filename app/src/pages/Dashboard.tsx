import { Link } from 'react-router-dom'
import { useContent } from '../lib/store'
import { useSync } from '../lib/sync'
import { computeStats } from '../lib/stats'
import { isError } from '../lib/srs'
import { Bar } from '../components/ui'
import { Icon } from '../components/Icon'
import { useEffect } from 'react'
import { maybeStartTour } from '../lib/tour'

export default function Dashboard() {
  const { learnable, progress, topics } = useContent()
  const { user } = useSync()
  const s = computeStats(learnable, progress)
  const errors = learnable.filter((q) => isError(progress.get(q.id))).length
  const mastered = s.total ? Math.round((s.byMastery.sicher / s.total) * 100) : 0
  const firstName = (user ?? '').split(' ')[0]
  useEffect(() => { maybeStartTour() }, [])

  const rows = topics
    .map((t) => {
      const qs = learnable.filter((q) => q.topic === t.name)
      const ts = computeStats(qs, progress)
      return { t, ts, pct: qs.length ? Math.round((ts.byMastery.sicher / qs.length) * 100) : 0 }
    })
    .filter((r) => r.ts.total > 0)

  return (
    <div className="mx-auto max-w-2xl space-y-7">
      <section className="space-y-4">
        <h1 className="text-2xl font-bold md:text-3xl">Hallo {firstName}</h1>
        <div className="card space-y-3 p-5" data-tour="fortschritt">
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-semibold">Gesamtfortschritt</span>
            <span className="text-2xl font-bold tabular-nums text-accent">{mastered} %</span>
          </div>
          <Bar parts={[
            { value: s.byMastery.sicher, className: 'bg-good', label: 'sicher' },
            { value: s.byMastery.lernend + s.byMastery.unsicher, className: 'bg-accent/40', label: 'in Arbeit' },
            { value: s.byMastery.neu, className: 'bg-transparent', label: 'neu' },
          ]} />
          <p className="text-sm text-muted">{s.byMastery.sicher} von {s.total} Fragen sicher · {s.answered} schon beantwortet</p>
        </div>

        <Link to="/lernen?mode=smart" data-tour="weiterlernen" className="press flex items-center gap-4 rounded-2xl bg-accent p-5 text-white">
          <Icon name="spark" className="h-7 w-7 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-bold">Weiterlernen</span>
            <span className="block text-sm text-white/85">Die App wählt deine schwächsten Fragen</span>
          </span>
          <Icon name="arrow" className="h-5 w-5 shrink-0" />
        </Link>

        <div className="grid grid-cols-2 gap-3">
          <Link to="/lernen?mode=errors" data-tour="fehlertraining" className="press card flex min-h-[72px] flex-col justify-center gap-0.5 p-4">
            <span className="font-semibold text-bad-ink">Fehlertraining</span>
            <span className="text-sm text-muted">{errors ? `${errors} offen` : 'keine Fehler'}</span>
          </Link>
          <Link to="/pruefung" className="press card flex min-h-[72px] flex-col justify-center gap-0.5 p-4">
            <span className="font-semibold">Prüfung</span>
            <span className="text-sm text-muted">Probeprüfung starten</span>
          </Link>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold" data-tour="themen">Themen</h2>
        <ul className="card divide-y divide-line overflow-hidden">
          {rows.map(({ t, ts, pct }) => (
            <li key={t.name}>
              <Link to={`/thema/${encodeURIComponent(t.name)}`} className="press flex min-h-[60px] items-center gap-3 px-4 py-3 hover:bg-subtle active:scale-100">
                <span className="min-w-0 flex-1 space-y-1.5">
                  <span className="block truncate font-semibold">{t.name}</span>
                  <Bar className="h-1.5" parts={[{ value: ts.byMastery.sicher, className: 'bg-good' }, { value: ts.total - ts.byMastery.sicher, className: 'bg-transparent' }]} />
                </span>
                <span className="w-12 shrink-0 text-right text-sm font-semibold tabular-nums text-muted">{pct} %</span>
                <Icon name="arrow" className="h-4 w-4 shrink-0 text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
