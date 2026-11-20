import { useEffect, useState } from 'react'

const current = () => [...document.scripts].map((s) => s.src).find((s) => /\/assets\/index-.*\.js/.test(s))?.split('/assets/')[1]

/** Shows a bar when a newer version of the app is online (checked on focus and every 5 minutes). */
export function UpdateBanner() {
  const [stale, setStale] = useState(false)
  useEffect(() => {
    const mine = current()
    if (!mine) return // dev server
    const check = async () => {
      try {
        const html = await (await fetch(`${import.meta.env.BASE_URL}?v=${Date.now()}`, { cache: 'no-store' })).text()
        const live = /assets\/(index-[^"']+\.js)/.exec(html)?.[1]
        if (live && live !== mine) setStale(true)
      } catch { /* offline */ }
    }
    const onVis = () => document.visibilityState === 'visible' && check()
    document.addEventListener('visibilitychange', onVis)
    const t = setInterval(check, 5 * 60 * 1000)
    check()
    return () => { document.removeEventListener('visibilitychange', onVis); clearInterval(t) }
  }, [])
  if (!stale) return null
  return (
    <div className="fixed inset-x-0 top-0 z-50 flex items-center justify-center gap-3 bg-accent px-4 py-2 text-sm font-semibold text-white">
      Neue Version verfügbar
      <button className="rounded-lg bg-white px-3 py-1 text-accent" onClick={() => location.reload()}>Aktualisieren</button>
    </div>
  )
}
