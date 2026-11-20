import { useState } from 'react'
import clsx from 'clsx'

/** Small coloured dot that tells where a learning tip comes from. Hover (desktop) or tap (phone) shows the source. */
export function SourceDot({ origin, source }: { origin: 'skript' | 'claude'; source?: string }) {
  const [open, setOpen] = useState(false)
  const label = origin === 'skript' ? 'Lernhinweis aus dem Skript' : 'Lerntipp von Claude erstellt'
  return (
    <span className="group relative inline-flex">
      <button type="button" onClick={() => setOpen((o) => !o)} onBlur={() => setOpen(false)} aria-label={`${label}${source ? ' – ' + source : ''}`}
        className="inline-flex h-6 items-center gap-1.5 rounded-full px-1 text-xs font-semibold text-muted">
        <span className={clsx('h-2.5 w-2.5 rounded-full', origin === 'skript' ? 'bg-good' : 'bg-[#f59e0b]')} />
        <span>{origin === 'skript' ? 'Skript' : 'Claude'}</span>
      </button>
      <span role="tooltip"
        className={clsx('pointer-events-none absolute bottom-full right-0 z-20 mb-2 w-64 max-w-[calc(100vw-48px)] rounded-xl bg-ink px-3 py-2 text-xs font-medium leading-snug text-white shadow-lg transition-opacity duration-150',
          open ? 'opacity-100' : 'opacity-0 group-hover:opacity-100')}>
        <span className="block font-bold">{label}</span>
        {source && <span className="block text-white/80">{source}</span>}
      </span>
    </span>
  )
}
