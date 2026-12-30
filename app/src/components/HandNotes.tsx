import { useState } from 'react'
import { asset, useContent } from '../lib/store'
import type { Question } from '../lib/types'
import { Sheet } from './Sheet'

/** The user's own handwritten notes (Goodnotes) for one question. Only render this after the question was answered. */
export function HandNotes({ q }: { q: Question }) {
  const { notes } = useContent()
  const [zoom, setZoom] = useState<string | null>(null)
  const imgs = notes[q.id]
  if (!imgs?.length) return null
  return (
    <div className="space-y-2 rounded-2xl border border-line p-4">
      <span className="label">Meine Notizen</span>
      {imgs.map((n) => (
        <button key={n.src} type="button" onClick={() => setZoom(n.src)} className="press block w-full overflow-hidden rounded-xl border border-line bg-white" aria-label="Notiz vergrößern">
          <img src={asset(n.src)} width={n.w / 2} height={n.h / 2} /* cut at 2x */ alt={`Meine handschriftliche Notiz zu Frage ${q.num}`} className="mx-auto h-auto max-w-full" />
        </button>
      ))}
      <Sheet open={!!zoom} onClose={() => setZoom(null)} title="Meine Notizen">
        {zoom && (
          <div className="overflow-auto rounded-xl border border-line bg-white">
            <img src={asset(zoom)} alt={`Meine handschriftliche Notiz zu Frage ${q.num}, vergrößert`} className="w-[200%] max-w-none" />
          </div>
        )}
        <button type="button" className="btn-ghost mt-3 w-full" onClick={() => setZoom(null)}>Schließen</button>
      </Sheet>
    </div>
  )
}
