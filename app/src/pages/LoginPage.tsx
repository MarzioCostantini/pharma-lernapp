import { useState } from 'react'
import { login } from '../lib/sync'

// Usernames: always UPPERCASE, no spaces, only letters, digits, dot, dash, underscore – so the same name is typed the same way everywhere.
const clean = (v: string) => v.replace(/\s+/g, '').replace(/[^\p{L}\p{N}._-]/gu, '').slice(0, 40).toLocaleUpperCase('de-DE')

export default function LoginPage() {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setErr(null)
    try { await login(name) } catch (x) { setErr(String((x as Error).message ?? x)); setBusy(false) }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center px-5 py-10">
      <form onSubmit={submit} className="w-full max-w-sm space-y-6">
        <div className="space-y-3 text-center">
          <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="mx-auto h-14 w-14" />
          <h1 className="text-2xl font-bold">Pharma Lernen</h1>
          <p className="text-muted">Melde dich mit deinem Benutzernamen an.</p>
        </div>
        <label className="block space-y-2">
          <span className="text-sm font-semibold">Benutzername</span>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(clean(e.target.value))}
            autoComplete="username"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            placeholder="z. B. MARZIO"
            className="w-full rounded-xl border border-line bg-surface px-4 py-3.5 text-lg outline-none focus:border-accent focus:ring-4 focus:ring-accent/15"
          />
        </label>
        <button type="submit" className="btn-primary w-full py-3.5 text-base" disabled={!name || busy}>
          {busy ? 'Wird geladen …' : 'Anmelden'}
        </button>
        {err && <p className="rounded-xl bg-bad-soft p-3 text-sm text-bad-ink">{err} – bitte Internetverbindung prüfen.</p>}
      </form>
    </div>
  )
}
