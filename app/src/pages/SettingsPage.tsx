import { useState } from 'react'
import { Link } from 'react-router-dom'
import { exportBackup, importBackup, type Backup } from '../lib/db'
import { useContent } from '../lib/store'
import { flush, logout, scheduleSync, useSync } from '../lib/sync'
import { startTour } from '../lib/tour'

export default function SettingsPage() {
  const [msg, setMsg] = useState<string | null>(null)
  const { generatedAt, catalogs, all } = useContent()
  const { user, status, lastSync } = useSync()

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
      scheduleSync(100)
      setMsg('Lernstand importiert und zusammengeführt.')
    } catch (e) {
      setMsg(`Import fehlgeschlagen: ${(e as Error).message}`)
    }
  }


  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Profil</h1>

      <section className="card space-y-4 p-5">
        <div className="label">Angemeldet</div>
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-lg font-bold text-white">{user?.[0]?.toUpperCase()}</span>
          <div className="min-w-0">
            <div className="truncate text-lg font-bold">{user}</div>
            <div className="text-sm text-muted">
              {status === 'synced' ? `In der Cloud gespeichert${lastSync ? ' · ' + new Date(lastSync).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : ''}` : status === 'syncing' ? 'Speichert …' : status === 'offline' ? 'Offline – wird gespeichert, sobald Internet da ist' : status === 'error' ? 'Speichern fehlgeschlagen – wird erneut versucht' : ''}
            </div>
          </div>
        </div>
        <p className="text-sm text-muted">Mit diesem Benutzernamen hast du auf jedem Gerät deinen Lernstand.</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn-outline" onClick={() => flush()}>Jetzt speichern</button>
          <button className="btn-ghost" onClick={() => logout()}>Abmelden</button>
        </div>
      </section>

      <section className="card space-y-2 p-5">
        <div className="label">Weitere Funktionen</div>
        <div className="flex flex-wrap gap-2">
          <Link to="/import" className="btn-outline">Neue PDFs importieren</Link>
          <Link to="/pruefliste" className="btn-outline">Prüfliste</Link>
          <Link to="/" className="btn-outline" onClick={() => setTimeout(startTour, 400)}>Einführungstour</Link>
        </div>
      </section>

      <section className="card space-y-3 p-5">
        <div className="label">Sicherungskopie</div>
        <p className="text-sm text-muted">Zusätzlich zur Cloud kannst du deinen Lernstand als Datei sichern und wieder einlesen.</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" onClick={doExport}>Exportieren</button>
          <label className="btn-outline cursor-pointer">
            Importieren
            <input type="file" accept="application/json" className="hidden" onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
          </label>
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
