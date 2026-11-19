import { useState } from 'react'
import { asset } from '../lib/store'
import type { Question } from '../lib/types'
import { Icon } from './Icon'

/** Image of the question exactly as printed in the original PDF (reference, and required for figure tasks). */
export function OriginalImage({ q, defaultOpen = false, label = 'Original ansehen' }: { q: Question; defaultOpen?: boolean; label?: string }) {
  const [open, setOpen] = useState(defaultOpen)
  if (!q.crop) return null
  return (
    <div>
      <button type="button" onClick={() => setOpen((o) => !o)} className="press inline-flex items-center gap-1.5 text-sm font-medium text-accent">
        <Icon name="image" className="h-4 w-4" />
        {open ? 'Original ausblenden' : label}
      </button>
      {open && (
        <div className="mt-3 overflow-hidden rounded-xl border border-line bg-white">
          <img src={asset(q.crop)} alt={`Frage ${q.num} im Original`} className="w-full" loading="lazy" />
        </div>
      )}
    </div>
  )
}

export function SolutionSheet({ q }: { q: Question }) {
  const [open, setOpen] = useState(false)
  if (!q.solCrop) return null
  return (
    <div>
      <button type="button" onClick={() => setOpen((o) => !o)} className="press inline-flex items-center gap-1.5 text-sm font-medium text-accent">
        <Icon name="image" className="h-4 w-4" />
        {open ? 'Lösungsbogen ausblenden' : 'Lösungsbogen ansehen'}
      </button>
      {open && (
        <div className="mt-3 overflow-hidden rounded-xl border border-line bg-white">
          <img src={asset(q.solCrop)} alt="Lösungsbogen im Original" className="w-full" loading="lazy" />
        </div>
      )}
    </div>
  )
}
