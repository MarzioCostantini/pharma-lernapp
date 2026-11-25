import { Link, useParams, useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import { inOriginalOrder, useContent } from '../lib/store'
import { computeStats, pct } from '../lib/stats'
import { isError, mastery } from '../lib/srs'
import { Bar, MasteryChip, masteryColors } from '../components/ui'
import { Icon } from '../components/Icon'

const TABS = [
  { id: 'lernen', label: 'Lernen' },
  { id: 'fortschritt', label: 'Fortschritt' },
  { id: 'fragen', label: 'Fragen' },
] as const
type Tab = (typeof TABS)[number]['id']

export default function TopicPage() {
  const { topic = '' } = useParams()
  const name = decodeURIComponent(topic)
  const { topics, learnable, progress } = useContent()
  const [sp, setSp] = useSearchParams()
  const tab = (TABS.find((t) => t.id === sp.get('tab'))?.id ?? 'lernen') as Tab
  const t = topics.find((x) => x.name === name)
  if (!t) return <div className="text-muted">Thema nicht gefunden.</div>
  const qs = learnable.filter((q) => q.topic === name)
  const s = computeStats(qs, progress)
  const enc = encodeURIComponent(name)
  const errors = qs.filter((q) => isError(progress.get(q.id))).length
  const done = s.total ? Math.round((s.byMastery.sicher / s.total) * 100) : 0

  return (
    <div className="space-y-6">
      {/* header: back, title, segmented tabs */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line pb-4">
        <Link to="/themen" className="press -ml-1.5 rounded-lg p-1.5 text-ink hover:bg-subtle" aria-label="Zurück zu den Themen"><Icon name="back" /></Link>
        <h1 className="min-w-0 flex-1 text-[22px] md:text-2xl">{name}</h1>
        <div className="flex w-full rounded-full border border-line bg-subtle p-1 sm:w-auto" role="tablist">
          {TABS.map((x) => (
            <button key={x.id} role="tab" aria-selected={tab === x.id} onClick={() => setSp(x.id === 'lernen' ? {} : { tab: x.id }, { replace: true })}
              className={clsx('flex-1 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors sm:flex-none', tab === x.id ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}>
              {x.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'lernen' && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
          <div className="min-w-0 space-y-3">
            <h2 className="text-lg">Unterthemen</h2>
            {t.catalogs.map((c) => {
              const cq = qs.filter((q) => q.catalogId === c.id)
              const cs = computeStats(cq, progress)
              const cp = cq.length ? Math.round((cs.byMastery.sicher / cq.length) * 100) : 0
              return (
                <div key={c.id} className="card space-y-3 p-4">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="font-display text-[17px] font-semibold">{c.subtopic}</div>
                      <div className="truncate text-xs text-muted" title={c.qFile}>{c.qFile}</div>
                    </div>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-muted">{cp} %</span>
                  </div>
                  <Bar className="h-1.5" parts={[
                    { value: cs.byMastery.sicher, className: masteryColors.sicher }, { value: cs.byMastery.lernend, className: masteryColors.lernend },
                    { value: cs.byMastery.unsicher, className: masteryColors.unsicher }, { value: cs.byMastery.neu, className: 'bg-transparent' },
                  ]} />
                  <div className="flex flex-wrap gap-2">
                    <Link to={`/lernen?mode=smart&catalog=${c.id}`} className="btn-primary min-h-[38px] py-1.5 text-sm">Lernen starten</Link>
                    <Link to={`/lernen?mode=all&catalog=${c.id}`} className="btn-white min-h-[38px] py-1.5 text-sm">Alle {cq.length} in Originalreihenfolge</Link>
                  </div>
                </div>
              )
            })}
          </div>

          <aside className="space-y-3 lg:sticky lg:top-4">
            <h2 className="text-lg">Als Nächstes</h2>
            <div className="card space-y-2 p-3">
              <Link to={`/lernen?mode=smart&topic=${enc}`} className="press flex items-center gap-3 rounded-xl bg-accent px-3 py-3 text-white active:scale-[0.99]">
                <Icon name="spark" className="h-5 w-5" />
                <span className="flex-1 font-semibold">Intelligent lernen</span>
                <Icon name="right" className="h-4 w-4" />
              </Link>
              <Link to={`/lernen?mode=all&topic=${enc}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-subtle">
                <Icon name="list" className="h-5 w-5 text-muted" />
                <span className="flex-1 text-[15px] font-medium">Alle Fragen (Originalreihenfolge)</span>
                <Icon name="right" className="h-4 w-4 text-muted" />
              </Link>
              <Link to={`/lernen?mode=errors&topic=${enc}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-subtle">
                <Icon name="redo" className="h-5 w-5 text-muted" />
                <span className="flex-1 text-[15px] font-medium">Fehlertraining</span>
                <span className={clsx('text-sm tabular-nums', errors ? 'font-semibold text-bad-ink' : 'text-muted')}>{errors}</span>
              </Link>
            </div>
          </aside>
        </div>
      )}

      {tab === 'fortschritt' && (
        <div className="grid gap-3 md:grid-cols-2">
          <div className="card space-y-2 p-4 md:col-span-2">
            <div className="text-sm font-semibold text-muted">Gelernt</div>
            <div className="font-display text-2xl font-semibold"><span className="tabular-nums">{done} %</span> <span className="text-base font-normal text-muted">von diesem Thema</span></div>
            <Bar className="h-2" parts={[{ value: s.byMastery.sicher, className: 'bg-accent' }, { value: s.total - s.byMastery.sicher, className: 'bg-transparent' }]} />
            <div className="text-xs text-muted">{s.byMastery.sicher}/{s.total} Fragen sicher</div>
          </div>
          <div className="card space-y-1 p-4">
            <div className="text-sm font-semibold text-muted">Zu wiederholen</div>
            <div className="font-display text-2xl font-semibold tabular-nums">{s.due} <span className="text-base font-normal text-muted">von {s.answered} gelernten Fragen</span></div>
            <div className="text-xs text-muted">heute fällig</div>
          </div>
          <div className="card space-y-1 p-4">
            <div className="text-sm font-semibold text-muted">Trefferquote</div>
            <div className="font-display text-2xl font-semibold tabular-nums">{pct(s.rate)}</div>
            <div className="text-xs text-muted">{s.correct} richtig · {s.wrong} falsch</div>
          </div>
          <div className="card space-y-3 p-4 md:col-span-2">
            <div className="text-sm font-semibold text-muted">Stand der Fragen</div>
            <Bar className="h-2.5" parts={[
              { value: s.byMastery.sicher, className: masteryColors.sicher, label: 'sicher' }, { value: s.byMastery.lernend, className: masteryColors.lernend, label: 'im Aufbau' },
              { value: s.byMastery.unsicher, className: masteryColors.unsicher, label: 'unsicher' }, { value: s.byMastery.neu, className: 'bg-transparent', label: 'neu' },
            ]} />
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {([['sicher', 'Sicher', 'bg-good'], ['lernend', 'Im Aufbau', 'bg-warn'], ['unsicher', 'Unsicher', 'bg-bad'], ['neu', 'Neu', 'bg-line']] as const).map(([k, l, c]) => (
                <span key={k} className="flex items-center gap-1.5"><span className={clsx('h-2.5 w-2.5 rounded-full', c)} />{l} <b className="tabular-nums">{s.byMastery[k]}</b></span>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'fragen' && (
        <div className="space-y-4">
          {t.catalogs.map((c) => {
            const cq = inOriginalOrder(qs.filter((q) => q.catalogId === c.id))
            return (
              <section key={c.id} className="card overflow-hidden">
                <div className="border-b border-line px-4 py-3 font-display font-semibold">{c.subtopic} <span className="text-sm font-normal text-muted">· {cq.length} Fragen</span></div>
                <ul className="divide-y divide-line">
                  {cq.map((q) => {
                    const p = progress.get(q.id)
                    return (
                      <li key={q.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                        <span className="w-10 shrink-0 tabular-nums text-muted">{q.type === 'zuordnung' ? 'Z' : ''}{q.num}.</span>
                        <span className="min-w-0 flex-1 truncate">{q.text}</span>
                        <span className="hidden shrink-0 text-xs tabular-nums text-muted sm:inline">{p ? `${p.correct}/${p.seen}` : ''}</span>
                        <MasteryChip m={mastery(p)} />
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
