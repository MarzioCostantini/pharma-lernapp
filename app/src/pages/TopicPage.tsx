import { Link, useParams, useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import { inOriginalOrder, useContent } from '../lib/store'
import { computeStats, pct } from '../lib/stats'
import { isError, learnStatus, mastery } from '../lib/srs'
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
  const learned = qs.filter((q) => learnStatus(progress.get(q.id)) !== 'neu').length
  const nextDue = Math.min(...qs.map((q) => progress.get(q.id)).filter((p) => p?.seen).map((p) => p!.due), Infinity)
  const allLearned = qs.length > 0 && learned === qs.length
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
        <div className="max-w-xl">
          <div className="space-y-3">
            <h2 className="text-lg">Lernen</h2>
            <Link to={`/lernen?mode=smart&topic=${enc}`} className={clsx('card press flex items-center gap-3 p-4', !s.due && 'pointer-events-none opacity-60')} aria-disabled={!s.due}>
              <Icon name="calendar" className={clsx('h-6 w-6', s.due ? 'text-accent' : 'text-muted')} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Fällige Fragen wiederholen</span>
                <span className="block text-sm text-muted">{s.due ? 'heute zu wiederholen' : nextDue < Infinity ? `Nächste Wiederholung: ${new Date(nextDue).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}` : 'Noch nichts gelernt'}</span>
              </span>
              <span className={clsx('font-display text-2xl font-semibold tabular-nums', s.due ? 'text-accent' : 'text-muted')}>{s.due}</span>
            </Link>
            <Link to={`/lernen?mode=errors&topic=${enc}`} className={clsx('card press flex items-center gap-3 p-4', !errors && 'pointer-events-none opacity-60')} aria-disabled={!errors}>
              <Icon name="redo" className={clsx('h-6 w-6', errors ? 'text-bad' : 'text-muted')} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Falsche Fragen wiederholen</span>
                <span className="block text-sm text-muted">{errors ? `${errors} offene ${errors === 1 ? 'Fehlerfrage' : 'Fehlerfragen'}` : 'Keine offenen Fehler'}</span>
              </span>
              <span className={clsx('font-display text-2xl font-semibold tabular-nums', errors ? 'text-bad-ink' : 'text-muted')}>{errors}</span>
            </Link>
            <Link to={`/lernen?mode=new&topic=${enc}`} className={clsx('card press block space-y-2.5 p-4', allLearned && 'pointer-events-none')} aria-disabled={allLearned}>
              <span className="flex items-center gap-3">
                <Icon name={allLearned ? 'check' : 'spark'} className={clsx('h-6 w-6', allLearned ? 'text-good' : 'text-accent')} />
                <span className="min-w-0 flex-1 font-semibold">Neue Fragen lernen</span>
                {allLearned
                  ? <span className="chip bg-good-soft text-good-ink">Abgeschlossen</span>
                  : <Icon name="right" className="h-4 w-4 text-muted" />}
              </span>
              <span className="block text-sm text-muted"><b className="tabular-nums text-ink">{learned} von {qs.length}</b> Fragen gelernt – {qs.length ? Math.round((learned / qs.length) * 100) : 0} %</span>
              <Bar className="h-2" parts={[{ value: learned, className: allLearned ? 'bg-good' : 'bg-accent', label: 'gelernt' }, { value: qs.length - learned, className: 'bg-transparent', label: 'neu' }]} />
            </Link>
          </div>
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
          {(() => {
            const cq = inOriginalOrder(qs)
            return (
              <section className="card overflow-hidden">
                <div className="border-b border-line px-4 py-3 font-display font-semibold">{name} <span className="text-sm font-normal text-muted">· {cq.length} Fragen</span></div>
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
          })()}
        </div>
      )}
    </div>
  )
}
