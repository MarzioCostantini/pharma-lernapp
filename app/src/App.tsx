import { lazy, Suspense, useEffect } from 'react'
import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import clsx from 'clsx'
import { useContent } from './lib/store'
import { useSync } from './lib/sync'
import Dashboard from './pages/Dashboard'
import TopicPage from './pages/TopicPage'
import SessionPage from './pages/SessionPage'
import ExamSetup from './pages/ExamSetup'
import ReviewPage from './pages/ReviewPage'
import SettingsPage from './pages/SettingsPage'
import LoginPage from './pages/LoginPage'
import { Icon } from './components/Icon'

const ImportPage = lazy(() => import('./pages/ImportPage'))

const NAV = [
  { to: '/', label: 'Lernen', icon: 'home' as const, end: true, tour: 'nav-lernen' },
  { to: '/pruefung', label: 'Prüfung', icon: 'exam' as const, tour: 'nav-pruefung' },
  { to: '/pruefliste', label: 'Prüfliste', icon: 'check' as const, tour: 'nav-pruefliste' },
  { to: '/einstellungen', label: 'Profil', icon: 'settings' as const, tour: 'nav-profil' },
]

function SyncDot() {
  const { status } = useSync()
  const map = {
    idle: ['bg-line', 'Nicht verbunden'],
    syncing: ['bg-warn animate-pulse', 'Speichert …'],
    synced: ['bg-good', 'Gespeichert'],
    offline: ['bg-warn', 'Offline – wird später gespeichert'],
    error: ['bg-bad', 'Speichern fehlgeschlagen'],
  } as const
  const [cls, label] = map[status]
  return <span className={clsx('inline-block h-2 w-2 shrink-0 rounded-full', cls)} title={label} aria-label={label} />
}

export default function App() {
  const { loading, error } = useContent()
  const { user } = useSync()
  const { pathname, search } = useLocation()
  useEffect(() => { window.scrollTo({ top: 0 }) }, [pathname, search])
  const inSession = pathname === '/lernen'

  if (!user) return <LoginPage />

  return (
    <div className={clsx('min-h-dvh', !inSession && 'pb-24 md:pb-0')}>
      <header className="chrome chrome-top sticky top-0 z-20">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-4 px-4">
          <NavLink to="/" className="flex shrink-0 items-center gap-2 font-bold">
            <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="h-7 w-7" />
            <span className="hidden sm:inline">Pharma Lernen</span>
          </NavLink>
          <nav className="hidden gap-1 md:flex">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} data-tour={n.tour}
                className={({ isActive }) => clsx('press rounded-lg px-3 py-2 text-sm font-semibold', isActive ? 'bg-accent-soft text-accent' : 'text-muted hover:text-ink')}>
                {n.label}
              </NavLink>
            ))}
          </nav>
          <NavLink to="/einstellungen" data-tour="user" className="press ml-auto flex min-w-0 max-w-[60%] items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-3" aria-label={`Angemeldet als ${user}`}>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-white">{user.trim()[0]?.toUpperCase()}</span>
            <span className="truncate text-sm font-semibold">{user}</span>
            <SyncDot />
          </NavLink>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-4 py-5 md:py-8">
        {error ? (
          <div className="card p-6 text-bad">{error}</div>
        ) : loading ? (
          <div className="py-24 text-center text-muted">Inhalte werden geladen …</div>
        ) : (
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/thema/:topic" element={<TopicPage />} />
            <Route path="/lernen" element={<SessionPage />} />
            <Route path="/pruefung" element={<ExamSetup />} />
            <Route path="/pruefliste" element={<ReviewPage />} />
            <Route path="/import" element={<Suspense fallback={<div className="text-muted">Lädt …</div>}><ImportPage /></Suspense>} />
            <Route path="/einstellungen" element={<SettingsPage />} />
          </Routes>
        )}
      </main>

      {!inSession && (
        <nav className="chrome chrome-bottom fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 pb-[env(safe-area-inset-bottom)] md:hidden">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} data-tour={n.tour}
              className={({ isActive }) => clsx('flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold', isActive ? 'text-accent' : 'text-muted')}>
              <Icon name={n.icon} className="h-6 w-6" />
              {n.label}
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  )
}
