import { useEffect } from 'react'
import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import clsx from 'clsx'
import { useContent } from './lib/store'
import { useSync } from './lib/sync'
import Dashboard from './pages/Dashboard'
import TopicPage from './pages/TopicPage'
import SessionPage from './pages/SessionPage'
import ExamSetup from './pages/ExamSetup'
import SettingsPage from './pages/SettingsPage'
import LoginPage from './pages/LoginPage'
import LibraryPage from './pages/LibraryPage'
import { computeStats, lastUsed } from './lib/stats'
import { Icon } from './components/Icon'
import { UpdateBanner } from './components/UpdateBanner'

const NAV = [
  { to: '/', label: 'Start', icon: 'home' as const, end: true, tour: 'nav-lernen' },
  { to: '/themen', label: 'Themen', icon: 'book' as const, tour: 'nav-themen' },
  { to: '/pruefung', label: 'Prüfung', icon: 'exam' as const, tour: 'nav-pruefung' },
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

function Logo() {
  return (
    <NavLink to="/" className="flex shrink-0 items-center gap-2.5">
      <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="h-8 w-8" />
      <span className="font-display text-[19px] font-semibold tracking-tight">Pharma Lernen</span>
    </NavLink>
  )
}

function Avatar({ name, className }: { name: string; className?: string }) {
  return <span className={clsx('flex shrink-0 items-center justify-center rounded-full bg-accent font-bold text-white', className ?? 'h-9 w-9 text-sm')}>{name.trim()[0]?.toUpperCase()}</span>
}

/** Desktop sidebar: navigation, recently used topics, user card at the bottom (StudySmarter-like layout). */
function Sidebar({ user }: { user: string }) {
  const { learnable, progress, topics } = useContent()
  const due = computeStats(learnable, progress).due
  const recent = topics
    .map((t) => { const qs = learnable.filter((q) => q.topic === t.name); const s = computeStats(qs, progress); return { t, last: lastUsed(qs, progress), pct: qs.length ? Math.round((s.byMastery.sicher / qs.length) * 100) : 0 } })
    .filter((r) => r.last > 0)
    .sort((a, b) => b.last - a.last)
    .slice(0, 5)
  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-[264px] flex-col px-4 pb-4 pt-6 lg:flex">
      <div className="px-2"><Logo /></div>
      <nav className="mt-7 space-y-1">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} data-tour={n.tour}
            className={({ isActive }) => clsx('press flex min-h-[44px] items-center gap-3 rounded-xl border px-3 text-[15px] active:scale-[0.98]',
              isActive ? 'border-line bg-surface font-semibold text-ink shadow-[0_1px_2px_rgb(16_24_40/0.05)]' : 'border-transparent text-muted hover:bg-surface/70 hover:text-ink')}>
            <Icon name={n.icon} className="h-[22px] w-[22px]" />
            <span className="flex-1">{n.label}</span>
            {n.to === '/' && due > 0 && <span className="rounded-md bg-subtle px-1.5 py-0.5 text-xs font-semibold tabular-nums text-ink">{due}</span>}
          </NavLink>
        ))}
      </nav>
      {recent.length > 0 && (
        <div className="mt-8 min-h-0 flex-1 overflow-y-auto">
          <div className="px-3 pb-1 text-xs font-semibold text-muted">Zuletzt gelernt</div>
          {recent.map(({ t, pct }) => (
            <NavLink key={t.name} to={`/thema/${encodeURIComponent(t.name)}`}
              className={({ isActive }) => clsx('flex min-h-[38px] items-center gap-2.5 rounded-xl px-3 text-sm', isActive ? 'bg-surface font-semibold' : 'text-ink/85 hover:bg-surface/70')}>
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
              <span className="min-w-0 flex-1 truncate">{t.name}</span>
              <span className="shrink-0 text-xs tabular-nums text-muted">{pct} %</span>
            </NavLink>
          ))}
        </div>
      )}
      <NavLink to="/einstellungen" data-tour="user" className="press mt-auto flex items-center gap-3 rounded-xl border-t border-line px-2 pt-4 active:scale-[0.98]" aria-label={`Angemeldet als ${user}`}>
        <Avatar name={user} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{user}</span>
          <span className="flex items-center gap-1.5 text-xs text-muted"><SyncDot /> Cloud-Lernstand</span>
        </span>
        <Icon name="right" className="h-4 w-4 text-muted" />
      </NavLink>
    </aside>
  )
}

export default function App() {
  const { loading, error } = useContent()
  const { user } = useSync()
  const { pathname, search } = useLocation()
  useEffect(() => { window.scrollTo({ top: 0 }) }, [pathname, search])
  const inSession = pathname === '/lernen'

  if (!user) return <LoginPage />

  const routes = error ? (
    <div className="card p-6 text-bad">{error}</div>
  ) : loading ? (
    <div className="py-24 text-center text-muted">Inhalte werden geladen …</div>
  ) : (
    <Routes>
      <Route path="/" element={<Dashboard />} />
      <Route path="/themen" element={<LibraryPage />} />
      <Route path="/thema/:topic" element={<TopicPage />} />
      <Route path="/lernen" element={<SessionPage />} />
      <Route path="/pruefung" element={<ExamSetup />} />
      <Route path="/einstellungen" element={<SettingsPage />} />
    </Routes>
  )

  if (inSession)
    return (
      <div className="app-glow min-h-dvh">
        <UpdateBanner />
        <main className="mx-auto w-full max-w-5xl px-4 pb-6 lg:max-w-none">{routes}</main>
      </div>
    )

  return (
    <div className="app-glow min-h-dvh pb-24 lg:pb-0">
      <UpdateBanner />
      <Sidebar user={user} />
      {/* phone/tablet: slim top bar */}
      <header className="chrome chrome-top sticky top-0 z-20 lg:hidden">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-4 px-4">
          <Logo />
          <NavLink to="/einstellungen" data-tour="user" className="press ml-auto flex min-w-0 max-w-[55%] items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-3" aria-label={`Angemeldet als ${user}`}>
            <Avatar name={user} className="h-7 w-7 text-sm" />
            <span className="truncate text-sm font-semibold">{user}</span>
            <SyncDot />
          </NavLink>
        </div>
      </header>
      <div className="lg:py-4 lg:pl-[264px] lg:pr-4">
        <main className="mx-auto w-full max-w-5xl px-4 py-5 md:py-8 lg:min-h-[calc(100dvh-2rem)] lg:max-w-none lg:rounded-2xl lg:border lg:border-line lg:bg-surface/60 lg:px-8 lg:shadow-[0_1px_2px_rgb(16_24_40/0.04)]">
          <div className="mx-auto w-full max-w-[1180px]">{routes}</div>
        </main>
      </div>
      <nav className="chrome chrome-bottom fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 pb-[env(safe-area-inset-bottom)] lg:hidden">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} data-tour={n.tour}
            className={({ isActive }) => clsx('flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold', isActive ? 'text-accent' : 'text-muted')}>
            <Icon name={n.icon} className="h-6 w-6" />
            {n.label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
