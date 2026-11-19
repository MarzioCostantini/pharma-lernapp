import { useEffect, useState } from 'react'
import clsx from 'clsx'
import { db, exportBackup, importBackup, type Backup } from '../lib/db'
import { useContent } from '../lib/store'

type Theme = 'system' | 'light' | 'dark'

function readTheme(): Theme {
  try { return (localStorage.getItem('theme') as Theme) || 'system' } catch { return 'system' }
}

export default function SettingsPage() {
  const [theme, setTheme] = useState<Theme>(readTheme)
  const [msg, setMsg] = useState<string | null>(null)
  const { generatedAt, catalogs, all } = useContent()

  useEffect(() => {
    const el = document.documentElement
    if (theme === 'system') delete el.dataset.theme
    else el.dataset.theme = theme
    try { theme === 'system' ? localStorage.removeItem('theme') : localStorage.setItem('theme', theme) } catch { /* ignore */ }
  }, [theme])

  const doExport = async () => {
    const b = await exportBackup()
    const blob = new Blob([JSON.stringify(b)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `lernstand-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const doImport = async (f: File) => {
    try {
      await importBackup(JSON.parse(await f.text()) as Backup)
      setMsg('Lernstand importiert und zusammengeführt.')
    } catch (e) {
      setMsg(`Import fehlgeschlagen: ${(e as Error).message}`)
    }
  }
  const reset = async () => {
    if (!confirm('Gesamten Lernfortschritt auf diesem Gerät löschen? Das kann nicht rückgängig gemacht werden.')) return
    await db.progress.clear(); await db.answers.clear()
    setMsg('Lernfortschritt zurückgesetzt.')
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Einstellungen</h1>

      <section className="card space-y-3 p-5">
        <div className="label">Darstellung</div>
        <div className="flex gap-2">
          {(['system', 'light', 'dark'] as Theme[]).map((t) => (
            <button key={t} onClick={() => setTheme(t)} className={clsx('press rounded-lg border px-3 py-1.5 text-sm', theme === t ? 'border-accent bg-accent-soft text-accent' : 'border-line')}>
              {t === 'system' ? 'Automatisch' : t === 'light' ? 'Hell' : 'Dunkel'}
            </button>
          ))}
        </div>
      </section>

      <section className="card space-y-3 p-5">
        <div className="label">Lernstand sichern & übertragen</div>
        <p className="text-sm text-muted">Dein Fortschritt wird dauerhaft in diesem Browser gespeichert (IndexedDB). Um ihn auf ein anderes Gerät zu übertragen, exportiere ihn hier und importiere die Datei dort – Stände werden zusammengeführt, der jeweils neuere gewinnt.</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" onClick={doExport}>Exportieren</button>
          <label className="btn-outline cursor-pointer">
            Importieren
            <input type="file" accept="application/json" className="hidden" onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
          </label>
          <button className="btn-ghost text-bad" onClick={reset}>Fortschritt zurücksetzen</button>
        </div>
        {msg && <p className="text-sm text-accent">{msg}</p>}
      </section>

      <section className="card space-y-2 p-5 text-sm">
        <div className="label">Inhalte</div>
        <p>{all.length} Fragen aus {catalogs.length} Katalogen{generatedAt ? ` · Stand ${new Date(generatedAt).toLocaleDateString('de-DE')}` : ''}.</p>
        <p className="text-muted">Alle Fragen, Antwortmöglichkeiten, Nummern und Lösungen stammen wörtlich aus den Original-Fragen- und Lösungskatalogen der Pharma Akademie. Die Original-PDFs sind als Referenz hinterlegt.</p>
        <ul className="list-inside list-disc text-muted">
          {catalogs.filter((c) => !c.imported).map((c) => (
            <li key={c.id}><a className="text-accent hover:underline" href={`${import.meta.env.BASE_URL}content/pdfs/${c.id}-fragen.pdf`} target="_blank" rel="noreferrer">{c.qFile}</a></li>
          ))}
        </ul>
      </section>
    </div>
  )
}
