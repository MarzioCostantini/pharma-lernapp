import { useState } from 'react'
import clsx from 'clsx'
import { login, useSync } from '../lib/sync'

// Usernames: always UPPERCASE, no spaces, only letters, digits, dot, dash, underscore – so the same name is typed the same way everywhere.
const clean = (v: string) => v.replace(/\s+/g, '').replace(/[^\p{L}\p{N}._-]/gu, '').slice(0, 40).toLocaleUpperCase('de-DE')

export default function LoginPage() {
  const { error: syncError } = useSync()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const reg = mode === 'register'
  const mismatch = reg && pw2.length > 0 && pw !== pw2
  const canSubmit = !!name && pw.length >= 6 && (!reg || pw === pw2) && !busy

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return
    setBusy(true); setErr(null)
    try { await login(name, pw, mode) } catch (x) { setErr(String((x as Error).message ?? x)); setBusy(false) }
  }

  const input = 'w-full rounded-xl border border-line bg-surface px-4 py-3.5 text-lg outline-none focus:border-accent focus:ring-4 focus:ring-accent/15'

  return (
    <div className="flex min-h-dvh items-center justify-center px-5 py-10">
      <form onSubmit={submit} className="w-full max-w-sm space-y-5">
        <div className="space-y-3 text-center">
          <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="mx-auto h-14 w-14" />
          <h1 className="text-2xl font-bold">Pharma Lernen</h1>
          <p className="text-muted">{reg ? 'Lege einen Benutzernamen und ein Passwort fest.' : 'Melde dich mit Benutzername und Passwort an.'}</p>
        </div>

        <div className="grid grid-cols-2 rounded-xl bg-subtle p-1" role="tablist">
          {(['login', 'register'] as const).map((m) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setErr(null) }}
              className={clsx('press min-h-[44px] rounded-lg text-sm font-semibold', mode === m ? 'bg-surface text-ink shadow-sm' : 'text-muted')}>
              {m === 'login' ? 'Anmelden' : 'Registrieren'}
            </button>
          ))}
        </div>

        <label className="block space-y-2">
          <span className="text-sm font-semibold">Benutzername</span>
          <input autoFocus value={name} onChange={(e) => setName(clean(e.target.value))} autoComplete="username" autoCapitalize="characters"
            autoCorrect="off" spellCheck={false} placeholder="z. B. MARZIO" className={input} />
        </label>

        <label className="block space-y-2">
          <span className="flex items-center justify-between text-sm font-semibold">
            Passwort
            <button type="button" onClick={() => setShow((s) => !s)} className="text-xs font-semibold text-accent">{show ? 'verbergen' : 'anzeigen'}</button>
          </span>
          <input type={show ? 'text' : 'password'} value={pw} onChange={(e) => setPw(e.target.value)}
            autoComplete={reg ? 'new-password' : 'current-password'} placeholder="mindestens 6 Zeichen" className={input} />
        </label>

        {reg && (
          <label className="block space-y-2">
            <span className="text-sm font-semibold">Passwort wiederholen</span>
            <input type={show ? 'text' : 'password'} value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password"
              className={clsx(input, mismatch && 'border-bad')} />
            {mismatch && <span className="text-sm text-bad-ink">Die Passwörter stimmen nicht überein.</span>}
          </label>
        )}

        <button type="submit" className="btn-primary w-full py-3.5 text-base" disabled={!canSubmit}>
          {busy ? 'Bitte warten …' : reg ? 'Konto erstellen' : 'Anmelden'}
        </button>
        {(err || syncError) && <p className="rounded-xl bg-bad-soft p-3 text-sm text-bad-ink" role="alert">{err ?? syncError}</p>}
      </form>
    </div>
  )
}
