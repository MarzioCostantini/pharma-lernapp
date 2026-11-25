import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'

/** Bottom sheet (mobile-first). Scrim tap or Escape closes it unless `modal` is false. */
export function Sheet({ open, onClose, title, children, media, dismissable = true }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; media?: ReactNode; dismissable?: boolean }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && dismissable) onClose() }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [open, onClose, dismissable])
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center" role="dialog" aria-modal="true">
      <div className="scrim absolute inset-0 bg-ink/35" onClick={() => dismissable && onClose()} />
      {/* with media (a figure): picture stays in view, only the answers scroll – stacked on the phone, side by side from md */}
      <div className={clsx('sheet relative w-full rounded-t-3xl bg-surface px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3 shadow-2xl md:rounded-3xl md:pb-5',
        media ? 'flex max-h-[95dvh] max-w-xl flex-col md:mx-4 md:max-w-[1200px] md:pt-5' : 'max-h-[85dvh] max-w-xl overflow-y-auto')}>
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line md:hidden" aria-hidden />
        <div className={media ? 'flex min-h-0 flex-col gap-3 md:flex-row md:gap-5' : 'contents'}>
          {media && <div className="shrink-0 md:min-w-0 md:flex-[3] md:self-center">{media}</div>}
          <div className={media ? 'min-h-0 overflow-y-auto md:flex-[2]' : 'contents'}>
            {title && <div className="mb-3 text-base font-bold">{title}</div>}
            {children}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
