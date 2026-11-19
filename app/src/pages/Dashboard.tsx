import { Link } from 'react-router-dom'
import { useContent } from '../lib/store'
import { computeStats, pct } from '../lib/stats'
import { isError } from '../lib/srs'
import { Bar, Stat, masteryColors } from '../components/ui'
import { Icon } from '../components/Icon'

export default function Dashboard() {
  const { learnable, progress, topics, all } = useContent()
  const s = computeStats(learnable, progress)
  const errors = learnable.filter((q) => isError(progress.get(q.id))).length
  const review = all.length - learnable.length

  const topicRows = topics
    .map((t) => {
      const qs = learnable.filter((q) => q.topic === t.name)
      const ts = computeStats(qs, progress)
      const mastery = qs.length ? ts.byMastery.sicher / qs.length : 0
      return { t, ts, mastery }
    })
    .filter((r) => r.ts.total > 0)

  return (
    <div className="space-y-10">
      <section className="space-y-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Dein Lernstand</h1>
          <p className="mt-1 text-muted">Geprüfte/r Pharmareferent/in · {s.total} Originalfragen aus {topics.length} Themen</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Link to="/lernen?mode=smart" className="press card group flex flex-col gap-2 p-5 hover:border-accent/50">
            <span className="flex items-center gap-2 text-accent"><Icon name="spark" /> <span className="font-semibold">Intelligentes Lernen</span></span>
            <span className="text-sm text-muted">{s.due + s.byMastery.neu > 0 ? `${s.due} fällig · ${s.byMastery.neu} neu` : 'Alles wiederholt – weiter festigen'}</span>
          </Link>
          <Link to="/lernen?mode=errors" className="press card flex flex-col gap-2 p-5 hover:border-bad/50">
            <span className="flex items-center gap-2 text-bad"><Icon name="redo" /> <span className="font-semibold">Fehlertraining</span></span>
            <span className="text-sm text-muted">{errors ? `${errors} Fragen zum Wiederholen` : 'Keine offenen Fehler'}</span>
          </Link>
          <Link to="/pruefung" className="press card flex flex-col gap-2 p-5 hover:border-accent/50">
            <span className="flex items-center gap-2"><Icon name="exam" /> <span className="font-semibold">Prüfungsmodus</span></span>
            <span className="text-sm text-muted">Zufällige Fragen, Auswertung am Ende</span>
          </Link>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Fragen gesamt" value={s.total} sub={`${s.answered} schon beantwortet`} />
        <Stat label="Trefferquote" value={pct(s.rate)} sub={`${s.correct} richtig · ${s.wrong} falsch`} tone="accent" />
        <Stat label="Sicher" value={s.byMastery.sicher} sub="3× in Folge richtig" tone="good" />
        <Stat label="Unsicher" value={s.byMastery.unsicher} sub={`${s.byMastery.lernend} im Aufbau`} tone="bad" />
      </section>

      <section className="space-y-4">
        <div className="flex items-end justify-between">
          <h2 className="text-lg font-semibold">Themen</h2>
          <div className="hidden items-center gap-3 text-xs text-muted sm:flex">
            <Legend c={masteryColors.sicher} l="sicher" /><Legend c={masteryColors.lernend} l="im Aufbau" /><Legend c={masteryColors.unsicher} l="unsicher" /><Legend c={masteryColors.neu} l="neu" />
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {topicRows.map(({ t, ts, mastery }) => (
            <Link key={t.name} to={`/thema/${encodeURIComponent(t.name)}`} className="press card flex flex-col gap-3 p-4 hover:border-muted/40">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-soft text-accent"><Icon name="folder" className="h-5 w-5" /></span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{t.name}</div>
                  <div className="text-xs text-muted">{t.catalogs.length} {t.catalogs.length === 1 ? 'Katalog' : 'Kataloge'} · {ts.total} Fragen · Trefferquote {pct(ts.rate)}</div>
                </div>
                <div className="text-right text-sm font-semibold tabular-nums">{Math.round(mastery * 100)} %</div>
              </div>
              <Bar parts={[
                { value: ts.byMastery.sicher, className: masteryColors.sicher, label: 'sicher' },
                { value: ts.byMastery.lernend, className: masteryColors.lernend, label: 'im Aufbau' },
                { value: ts.byMastery.unsicher, className: masteryColors.unsicher, label: 'unsicher' },
                { value: ts.byMastery.neu, className: masteryColors.neu, label: 'neu' },
              ]} />
            </Link>
          ))}
        </div>
        {review > 0 && (
          <Link to="/pruefliste" className="press flex items-center justify-between rounded-xl border border-warn/40 bg-warn-soft px-4 py-3 text-sm">
            <span><span className="font-semibold text-warn">{review} Fragen</span> warten auf deine Kontrolle und sind noch nicht im Lernbereich.</span>
            <Icon name="arrow" className="h-4 w-4 text-warn" />
          </Link>
        )}
      </section>
    </div>
  )
}

function Legend({ c, l }: { c: string; l: string }) {
  return <span className="flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${c}`} />{l}</span>
}
