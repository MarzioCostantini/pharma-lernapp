import { lazy, Suspense } from 'react'
import { useEffect } from 'react'
import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import clsx from 'clsx'
import { useContent } from './lib/store'
import Dashboard from './pages/Dashboard'
import TopicPage from './pages/TopicPage'
import SessionPage from './pages/SessionPage'
import ExamSetup from './pages/ExamSetup'
import ReviewPage from './pages/ReviewPage'
import SettingsPage from './pages/SettingsPage'
import { Icon } from './components/Icon'

const ImportPage = lazy(() => import('./pages/ImportPage'))

const NAV = [
  { to: '/', label: 'Übersicht', icon: 'home' as const, end: true },
  { to: '/pruefung', label: 'Prüfung', icon: 'exam' as const },
  { to: '/pruefliste', label: 'Prüfliste', icon: 'check' as const },
  { to: '/import', label: 'Import', icon: 'upload' as const },
  { to: '/einstellungen', label: 'Einstellungen', icon: 'settings' as const },
]

export default function App() {
  const { loading, error } = useContent()
  const { pathname, search } = useLocation()
  useEffect(() => { window.scrollTo({ top: 0 }) }, [pathname, search])
  return (
    <div className="min-h-dvh pb-20 md:pb-0">
      <header className="chrome chrome-top sticky top-0 z-20">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4">
          <NavLink to="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="h-7 w-7" />
            <span>Pharma&nbsp;Lernen</span>
          </NavLink>
          <nav className="ml-auto hidden gap-1 md:flex">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  clsx('press rounded-lg px-3 py-1.5 text-sm font-medium', isActive ? 'bg-accent-soft text-accent' : 'text-muted hover:text-ink')
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 md:py-10">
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

      <nav className="chrome chrome-bottom fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 pb-[env(safe-area-inset-bottom)] md:hidden">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) => clsx('flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium', isActive ? 'text-accent' : 'text-muted')}
          >
            <Icon name={n.icon} className="h-5 w-5" />
            {n.label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
