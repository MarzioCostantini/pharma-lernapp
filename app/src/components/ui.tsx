import clsx from 'clsx'
import type { ReactNode } from 'react'
import { masteryLabel, type Mastery } from '../lib/srs'

export function Bar({ parts, className }: { parts: { value: number; className: string; label?: string }[]; className?: string }) {
  // segments are positioned with transform only (compositor-friendly), never width
  const total = parts.reduce((s, p) => s + p.value, 0) || 1
  let offset = 0
  return (
    <div className={clsx('relative h-2 w-full overflow-hidden rounded-full bg-subtle', className)} role="img"
      aria-label={parts.filter((p) => p.label).map((p) => `${p.label}: ${p.value}`).join(', ')}>
      {parts.map((p, i) => {
        const start = offset / total
        offset += p.value
        return (
          <div key={i} className={clsx('bar-seg absolute inset-y-0 left-0 w-full origin-left', p.className)}
            style={{ transform: `translateX(${start * 100}%) scaleX(${p.value / total})` }} />
        )
      })}
    </div>
  )
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'good' | 'bad' | 'accent' | 'warn' }) {
  return (
    <div className="card p-4">
      <div className="label">{label}</div>
      <div className={clsx('mt-1 text-2xl font-semibold tabular-nums tracking-tight',
        tone === 'good' && 'text-good', tone === 'bad' && 'text-bad', tone === 'accent' && 'text-accent', tone === 'warn' && 'text-warn')}>
        {value}
      </div>
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
    </div>
  )
}

const MCLS: Record<Mastery, string> = {
  neu: 'bg-subtle text-muted',
  unsicher: 'bg-bad-soft text-bad',
  lernend: 'bg-warn-soft text-warn',
  sicher: 'bg-good-soft text-good',
}
export function MasteryChip({ m }: { m: Mastery }) {
  return <span className={clsx('chip', MCLS[m])}>{masteryLabel[m]}</span>
}

export const masteryColors = {
  sicher: 'bg-good',
  lernend: 'bg-warn',
  unsicher: 'bg-bad',
  neu: 'bg-line',
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="card p-8 text-center text-muted">{children}</div>
}
