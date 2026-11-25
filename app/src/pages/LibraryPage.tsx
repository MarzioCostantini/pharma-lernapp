import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { useContent } from '../lib/store'
import { computeStats, lastUsed } from '../lib/stats'
import { Icon } from '../components/Icon'

/** Small progress ring (share of questions mastered). */
export function Ring({ pct, size = 36 }: { pct: number; size?: number }) {
  const r = (size - 6) / 2
  const c = 2 * Math.PI * r
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0 -rotate-90" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={4} className="stroke-subtle" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={4} strokeLinecap="round"
        className={pct >= 100 ? 'stroke-good' : 'stroke-accent'} strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, pct) / 100)} />
    </svg>
  )
}

/** "Bibliothek": all topics as cards. */
export default function LibraryPage() {
  const { learnable, progress, topics } = useContent()
  const now = Date.now()
  const cards = topics
    .map((t) => {
      const qs = learnable.filter((q) => q.topic === t.name)
      const s = computeStats(qs, progress)
      return { t, s, last: lastUsed(qs, progress), pct: qs.length ? Math.round((s.byMastery.sicher / qs.length) * 100) : 0 }
    })
    .filter((c) => c.s.total > 0)
  const recent = cards.filter((c) => c.last > now - 7 * 24 * 3600e3).sort((a, b) => b.last - a.last)
  const rest = cards.filter((c) => !recent.includes(c))

  const grid = (list: typeof cards) => (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {list.map(({ t, s, pct }) => (
        <Link key={t.name} to={`/thema/${encodeURIComponent(t.name)}`}
          className={clsx('press card flex min-h-[132px] flex-col gap-1 border-t-[3px] p-4 hover:shadow-md active:scale-[0.99]', pct >= 100 ? 'border-t-good' : 'border-t-accent')}>
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <div className="font-display text-[17px] font-semibold leading-snug">{t.name}</div>
              <div className="text-sm text-muted">{t.catalogs.length} {t.catalogs.length === 1 ? 'Unterthema' : 'Unterthemen'}</div>
            </div>
            <Ring pct={pct} />
          </div>
          <div className="mt-1 text-sm">
            <b className="tabular-nums">{s.total}</b> Fragen · <b className="tabular-nums">{s.byMastery.sicher}</b> sicher
            {s.due > 0 && <> · <span className="font-semibold text-accent">{s.due} fällig</span></>}
          </div>
          <div className="mt-auto flex items-center justify-between pt-2 text-sm text-muted">
            <span className="tabular-nums">{pct} % abgeschlossen</span>
            <Icon name="right" className="h-4 w-4" />
          </div>
        </Link>
      ))}
    </div>
  )

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[28px] md:text-[34px]">Themen</h1>
        <p className="mt-1 text-[15px] text-muted">Alle Fragenkataloge nach Thema. Tippe ein Thema an, um gezielt zu lernen.</p>
      </div>
      {recent.length > 0 && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-base">Letzte 7 Tage <span className="rounded-md bg-subtle px-1.5 text-xs font-semibold text-muted">{recent.length}</span></h2>
          {grid(recent)}
        </section>
      )}
      <section className="space-y-3">
        {recent.length > 0 && <h2 className="flex items-center gap-2 text-base">Weitere Themen <span className="rounded-md bg-subtle px-1.5 text-xs font-semibold text-muted">{rest.length}</span></h2>}
        {grid(rest)}
      </section>
    </div>
  )
}
