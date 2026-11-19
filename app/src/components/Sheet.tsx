import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** Bottom sheet (mobile-first). Scrim tap or Escape closes it unless `modal` is false. */
export function Sheet({ open, onClose, title, children, dismissable = true }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; dismissable?: boolean }) {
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
      <div className="sheet relative max-h-[85dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-surface px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3 shadow-2xl md:rounded-3xl md:pb-5">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line md:hidden" aria-hidden />
        {title && <div className="mb-3 text-base font-bold">{title}</div>}
        {children}
      </div>
    </div>,
    document.body,
  )
}
