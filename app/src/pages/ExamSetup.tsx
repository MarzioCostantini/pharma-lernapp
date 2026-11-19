import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { useContent } from '../lib/store'

export default function ExamSetup() {
  const { topics } = useContent()
  const avail = topics.filter((t) => t.questionIds.length > 0)
  const [sel, setSel] = useState<string[]>([])
  const [n, setN] = useState(30)
  const nav = useNavigate()
  const pool = avail.filter((t) => !sel.length || sel.includes(t.name)).reduce((s, t) => s + t.questionIds.length, 0)

  const start = () => {
    const p = new URLSearchParams({ mode: 'exam', n: String(Math.min(n, pool)) })
    sel.forEach((s) => p.append('topic', s))
    nav(`/lernen?${p}`)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Prüfungsmodus</h1>
        <p className="mt-1 text-muted">Zufällige Originalfragen. Lösungen und Auswertung siehst du erst am Ende.</p>
      </div>
      <div className="card space-y-4 p-5">
        <div className="flex items-center justify-between">
          <div className="label">Themen</div>
          <button className="text-sm font-medium text-accent" onClick={() => setSel([])}>Alle Themen</button>
        </div>
        <div className="flex flex-wrap gap-2">
          {avail.map((t) => {
            const on = sel.includes(t.name)
            return (
              <button key={t.name} onClick={() => setSel((s) => (on ? s.filter((x) => x !== t.name) : [...s, t.name]))}
                className={clsx('press rounded-full border px-3 py-1.5 text-sm', on ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-surface text-ink')}>
                {t.name} <span className="text-muted">{t.questionIds.length}</span>
              </button>
            )
          })}
        </div>
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <div className="label">Anzahl Fragen</div>
          {[15, 30, 50, 100].map((x) => (
            <button key={x} onClick={() => setN(x)} className={clsx('press rounded-lg border px-3 py-1.5 text-sm tabular-nums', n === x ? 'border-accent bg-accent-soft text-accent' : 'border-line')}>{x}</button>
          ))}
        </div>
      </div>
      <button className="btn-primary w-full py-3 text-base" disabled={!pool} onClick={start}>
        Prüfung starten · {Math.min(n, pool)} Fragen
      </button>
    </div>
  )
}
