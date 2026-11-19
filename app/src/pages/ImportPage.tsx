import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useContent } from '../lib/store'
import { db } from '../lib/db'
import { scheduleSync } from '../lib/sync'
import { parseQuestions, parseSolutions, pdfLines, toQuestions } from '../lib/importParser'
import type { Question } from '../lib/types'

const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '')

export default function ImportPage() {
  const { topics, catalogs, all } = useContent()
  const [qf, setQf] = useState<File | null>(null)
  const [lf, setLf] = useState<File | null>(null)
  const [topic, setTopic] = useState('')
  const [newTopic, setNewTopic] = useState('')
  const [subtopic, setSubtopic] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [preview, setPreview] = useState<{ qs: Question[]; catalogId: string; dupes: number } | null>(null)
  const [saved, setSaved] = useState(false)

  const topicName = topic === '__new' ? newTopic.trim() : topic

  const analyse = async () => {
    if (!qf || !lf || !topicName || !subtopic.trim()) return
    setBusy(true); setErr(null); setPreview(null); setSaved(false)
    try {
      const [ql, ll] = await Promise.all([pdfLines(qf), pdfLines(lf)])
      if (ql.chars < 200) throw new Error('Der Fragenkatalog hat keine (ausreichende) Textebene – er ist vermutlich eingescannt. Eine Texterkennung im Browser würde den Wortlaut nicht zuverlässig erhalten. Bitte eine digitale PDF verwenden oder die Datei über die Mac-Pipeline (tools/extract) einlesen lassen.')
      const drafts = parseQuestions(ql.lines)
      const sols = parseSolutions(ll.lines)
      if (!drafts.length) throw new Error('Es wurden keine nummerierten Fragen erkannt.')
      // new catalog id – never overwrites existing content
      let catalogId = `import-${slug(topicName)}-${slug(subtopic)}`
      let k = 2
      while (catalogs.some((c) => c.id === catalogId)) catalogId = `import-${slug(topicName)}-${slug(subtopic)}-${k++}`
      const qs = toQuestions(drafts, sols, { catalogId, topic: topicName, subtopic: subtopic.trim(), qFile: qf.name, lFile: lf.name })
      const existing = new Set(all.map((q) => q.text.trim().toLowerCase()))
      let dupes = 0
      for (const q of qs) if (existing.has(q.text.trim().toLowerCase())) { q.reasons.push('Mögliche Dublette einer vorhandenen Frage'); dupes++ }
      setPreview({ qs, catalogId, dupes })
    } catch (e) {
      setErr(String((e as Error).message ?? e))
    } finally {
      setBusy(false)
    }
  }

  const save = async () => {
    if (!preview || !qf || !lf) return
    await db.transaction('rw', [db.importedCatalogs, db.importedQuestions, db.files], async () => {
      await db.importedCatalogs.add({ id: preview.catalogId, topic: topicName, subtopic: subtopic.trim(), qFile: qf.name, lFile: lf.name, imported: true, importedAt: Date.now() })
      await db.importedQuestions.bulkAdd(preview.qs)
      await db.files.put({ id: `${preview.catalogId}-q`, name: qf.name, blob: qf, t: Date.now() })
      await db.files.put({ id: `${preview.catalogId}-l`, name: lf.name, blob: lf, t: Date.now() })
    })
    scheduleSync(300)
    setSaved(true)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Neue Fragen importieren</h1>
        <p className="mt-1 text-muted">Fragenkatalog und Lösungsbogen hochladen, Thema zuordnen, Ergebnis prüfen. Vorhandene Fragen werden nie überschrieben.</p>
      </div>

      <div className="card space-y-4 p-5">
        <FileField label="1. Fragenkatalog (PDF)" file={qf} onFile={setQf} />
        <FileField label="2. Lösungskatalog (PDF)" file={lf} onFile={setLf} />
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span className="label">3. Hauptthema</span>
            <select value={topic} onChange={(e) => setTopic(e.target.value)} className="w-full rounded-lg border border-line bg-surface px-3 py-2">
              <option value="">Bitte wählen …</option>
              {topics.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
              <option value="__new">+ Neues Thema</option>
            </select>
            {topic === '__new' && <input value={newTopic} onChange={(e) => setNewTopic(e.target.value)} placeholder="Name des Themas" className="mt-2 w-full rounded-lg border border-line bg-surface px-3 py-2" />}
          </label>
          <label className="space-y-1 text-sm">
            <span className="label">Unterthema</span>
            <input value={subtopic} onChange={(e) => setSubtopic(e.target.value)} placeholder="z. B. Krankheitslehre (PPK)" className="w-full rounded-lg border border-line bg-surface px-3 py-2" />
          </label>
        </div>
        <button className="btn-primary" disabled={!qf || !lf || !topicName || !subtopic.trim() || busy} onClick={analyse}>
          {busy ? 'Wird analysiert …' : 'Erkennen und prüfen'}
        </button>
        {err && <p className="rounded-lg bg-bad-soft p-3 text-sm text-bad">{err}</p>}
      </div>

      {preview && (
        <div className="space-y-4">
          <div className="card flex flex-wrap items-center gap-3 p-4 text-sm">
            <span><b>{preview.qs.length}</b> Fragen erkannt</span>
            <span className="text-muted">·</span>
            <span><b>{preview.qs.filter((q) => q.solution).length}</b> mit Lösung</span>
            <span className="text-muted">·</span>
            <span><b>{preview.qs.filter((q) => q.reasons.length > 1).length}</b> mit Auffälligkeiten</span>
            {preview.dupes > 0 && <><span className="text-muted">·</span><span className="text-warn"><b>{preview.dupes}</b> mögliche Dubletten</span></>}
          </div>
          <div className="max-h-[60vh] space-y-2 overflow-auto pr-1">
            {preview.qs.map((q) => (
              <div key={q.id} className="card space-y-1 p-3 text-sm">
                <div className="text-xs text-muted">{q.section} · Nr. {q.num} · {q.type === 'mc' ? 'Multiple Choice' : 'Zuordnung'}</div>
                <div className="font-medium">{q.num}. {q.text}</div>
                {q.options?.map((o) => <div key={o.l} className="text-muted">{o.l}) {o.text}</div>)}
                {q.liste1?.map((x) => <div key={x.n} className="text-muted">{x.n}. {x.text}</div>)}
                {q.liste2?.map((x) => <div key={x.l} className="text-muted">{x.l}) {x.text}</div>)}
                <div>Lösung: <b>{q.solution?.join(', ') ?? '—'}</b></div>
                {q.reasons.filter((r) => !r.startsWith('Importiert')).map((r, i) => <div key={i} className="text-warn">{r}</div>)}
              </div>
            ))}
          </div>
          {saved ? (
            <div className="rounded-xl bg-good-soft p-4 text-sm text-good">
              Gespeichert. Die Fragen stehen in der <Link to="/pruefliste" className="font-semibold underline">Prüfliste</Link> und werden nach deiner Bestätigung in den Lernbereich übernommen.
            </div>
          ) : (
            <button className="btn-primary w-full py-3" onClick={save}>Übernehmen (zur Prüfliste)</button>
          )}
        </div>
      )}
    </div>
  )
}

function FileField({ label, file, onFile }: { label: string; file: File | null; onFile: (f: File | null) => void }) {
  return (
    <label className="block space-y-1 text-sm">
      <span className="label">{label}</span>
      <input type="file" accept="application/pdf" onChange={(e) => onFile(e.target.files?.[0] ?? null)}
        className="block w-full rounded-lg border border-dashed border-line bg-subtle px-3 py-3 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-accent file:px-3 file:py-1.5 file:text-white" />
      {file && <span className="text-xs text-muted">{file.name}</span>}
    </label>
  )
}
