import { useState } from 'react'
import { asset, useContent } from '../lib/store'
import type { Question } from '../lib/types'
import { Sheet } from './Sheet'

/**
 * The user's own handwritten notes (Goodnotes) for one question. From md up they sit beside the answers;
 * the space is reserved before answering, so the answers do not move when the notes appear.
 */
export function HandNotes({ q, submitted }: { q: Question; submitted: boolean }) {
  const { notes } = useContent()
  const [zoom, setZoom] = useState<string | null>(null)
  const imgs = notes[q.id]
  if (!imgs?.length) return null
  if (!submitted)
    return (
      <div className="hidden rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted md:block">
        Deine Notizen erscheinen hier, sobald du geantwortet hast.
      </div>
    )
  return (
    <div className="fade-in card space-y-2 p-4 md:max-h-[calc(100dvh-13rem)] md:overflow-y-auto">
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
