import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { useContent } from '../lib/store'
import { useSync } from '../lib/sync'
import { activity, computeStats, DAILY_GOAL, lastUsed } from '../lib/stats'
import { isError } from '../lib/srs'
import { Bar } from '../components/ui'
import { Icon } from '../components/Icon'
import { maybeStartTour } from '../lib/tour'

const WD = ['M', 'D', 'M', 'D', 'F', 'S', 'S']

/** One "task card": title → topic, progress bar, open/done line, highlighted action row with "Lernen starten". */
function TaskCard({ title, to, href, pctDone, left, right, action, actionIcon = 'repeat', tour, barTour }: {
  title: string; to?: string; href: string; pctDone: number; left: string; right: string; action: string
  actionIcon?: 'repeat' | 'spark'; tour?: string; barTour?: string
}) {
  return (
    <div className="card space-y-3 p-4" data-tour={tour}>
      {to ? (
        <Link to={to} className="inline-flex items-center gap-1 font-display text-[17px] font-semibold hover:text-accent">{title}<Icon name="right" className="h-4 w-4" /></Link>
      ) : (
        <div className="font-display text-[17px] font-semibold">{title}</div>
      )}
      <div className="space-y-1.5" data-tour={barTour}>
        <Bar className="h-1.5" parts={[{ value: pctDone, className: 'bg-accent' }, { value: 100 - pctDone, className: 'bg-transparent' }]} />
        <div className="flex justify-between gap-3 text-sm text-muted"><span>{left}</span><span className="tabular-nums">{right}</span></div>
      </div>
      <Link to={href} className="press flex items-center gap-3 rounded-xl border-2 border-accent/70 bg-accent-soft/60 py-2 pl-3 pr-2 active:scale-[0.99]">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-white"><Icon name={actionIcon} className="h-4 w-4" /></span>
        <span className="min-w-0 flex-1 text-[15px] font-semibold">{action}</span>
        <span className="btn-white min-h-[36px] shrink-0 px-4 py-1.5 text-sm">Lernen starten</span>
      </Link>
    </div>
  )
}

export default function Dashboard() {
  const { learnable, progress, topics } = useContent()
  const { user } = useSync()
  const s = computeStats(learnable, progress)
  const act = activity(progress)
  const errors = learnable.filter((q) => isError(progress.get(q.id))).length
  const mastered = s.total ? Math.round((s.byMastery.sicher / s.total) * 100) : 0
  useEffect(() => { maybeStartTour() }, [])

  const rows = topics
    .map((t) => {
      const qs = learnable.filter((q) => q.topic === t.name)
      const ts = computeStats(qs, progress)
      return { t, ts, last: lastUsed(qs, progress), pct: qs.length ? Math.round((ts.byMastery.sicher / qs.length) * 100) : 0 }
    })
    .filter((r) => r.ts.total > 0)
    .sort((a, b) => b.last - a.last) // recently used first, like "Zuletzt verwendet"

  const smartAction = s.due > 0 ? `Wiederhole ${s.due} fällige Fragen` : s.byMastery.neu > 0 ? `Lerne neue Fragen (${s.byMastery.neu} offen)` : 'Festige dein Wissen'
  const first = act.week[0].date, last = act.week[6].date
  const range = `${first.getDate()}. – ${last.getDate()}. ${last.toLocaleDateString('de-DE', { month: 'short' })}`

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
      <div className="min-w-0 space-y-6">
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <span className="chip border border-line bg-surface py-1 text-ink" title="Tage in Folge gelernt"><Icon name="flame" className="h-4 w-4 text-[#f97316]" />{act.streak} {act.streak === 1 ? 'Tag' : 'Tage'}</span>
            <span className="chip border border-accent/20 bg-accent-soft py-1 text-accent" title="Sicher beherrschte Fragen"><Icon name="target" className="h-4 w-4" />{s.byMastery.sicher} sicher</span>
          </div>
          <div>
            <h1 className="text-[28px] md:text-[32px]">Hallo {user}</h1>
            <p className="mt-1 text-[15px] text-muted">Das steht heute für dich an.</p>
          </div>
        </div>

        <TaskCard tour="weiterlernen" barTour="fortschritt" title="Intelligentes Lernen" href="/lernen?mode=smart" pctDone={mastered} actionIcon="spark"
          left={`${s.byMastery.sicher} von ${s.total} Fragen sicher`} right={`${mastered} % abgeschlossen`} action={smartAction} />

        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-xl" data-tour="themen">Deine Themen</h2>
            <Link to="/themen" className="text-sm font-semibold text-accent hover:underline">Alle ansehen</Link>
          </div>
          <div className="space-y-3">
            {rows.map(({ t, ts, pct }) => {
              const enc = encodeURIComponent(t.name)
              const open = ts.total - ts.byMastery.sicher
              return (
                <TaskCard key={t.name} title={t.name} to={`/thema/${enc}`} href={`/lernen?mode=smart&topic=${enc}`} pctDone={pct}
                  left={open ? `${open} offene ${open === 1 ? 'Frage' : 'Fragen'}` : 'Alles sicher'} right={`${pct} % abgeschlossen`}
                  action={ts.due > 0 ? `Wiederhole ${ts.due} Fragen` : ts.byMastery.neu > 0 ? `${ts.byMastery.neu} neue Fragen` : 'Wiederholen'} />
              )
            })}
          </div>
        </section>
      </div>

      {/* right column: week, today's goal, shortcuts */}
      <aside className="space-y-3 lg:sticky lg:top-4">
        <div className="card space-y-4 p-4">
          <div className="flex items-center justify-center gap-2 font-display font-semibold"><Icon name="calendar" className="h-4 w-4 text-muted" />{range}</div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {act.week.map((d, i) => (
              <div key={i} className={clsx('flex flex-col items-center gap-1.5 rounded-xl py-2', d.state.includes('today') && 'border-2 border-accent bg-accent-soft/50')}>
                <span className={clsx('text-xs font-semibold', d.state.includes('today') ? 'text-accent' : 'text-muted')}>{WD[i]}</span>
                <span title={d.date.toLocaleDateString('de-DE')} className={clsx('flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold',
                  d.state.startsWith('done') ? 'bg-good text-white' : d.state === 'missed' ? 'bg-subtle text-muted' : 'border-2 border-dashed border-line text-muted')}>
                  {d.state.startsWith('done') ? '✓' : d.state === 'missed' ? '✕' : ''}
                </span>
              </div>
            ))}
          </div>
          <div className="divide-y divide-line rounded-xl bg-subtle/70 text-sm">
            <div className="flex items-center gap-2.5 px-3 py-2.5">
              <Icon name="target" className="h-4 w-4 text-muted" />
              <span className="flex-1">{act.todayLeft ? `Noch ${act.todayLeft} Fragen heute` : 'Tagesziel geschafft!'}</span>
              <span className="tabular-nums text-muted">{Math.min(act.today, DAILY_GOAL)}/{DAILY_GOAL}</span>
            </div>
            <Link to="/lernen?mode=errors" data-tour="fehlertraining" className="flex items-center gap-2.5 px-3 py-2.5 hover:text-accent">
              <Icon name="redo" className="h-4 w-4 text-muted" />
              <span className="flex-1">Fehlertraining</span>
              <span className={clsx('tabular-nums', errors ? 'font-semibold text-bad-ink' : 'text-muted')}>{errors ? `${errors} offen` : 'keine'}</span>
            </Link>
            <Link to="/pruefung" className="flex items-center gap-2.5 px-3 py-2.5 hover:text-accent">
              <Icon name="exam" className="h-4 w-4 text-muted" />
              <span className="flex-1">Probeprüfung starten</span>
              <Icon name="right" className="h-4 w-4 text-muted" />
            </Link>
          </div>
        </div>
      </aside>
    </div>
  )
}
