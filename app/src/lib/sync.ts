import { useSyncExternalStore } from 'react'
import { db } from './db'
import { emptyProfile, mergeProfiles, slugName, type ProfileData } from './merge'

// Learner identity = the name typed at the start. The learning data lives in the cloud
// (/api/profile) and is mirrored into IndexedDB for fast, offline-capable use.

type Status = 'idle' | 'syncing' | 'synced' | 'offline' | 'error'
const LS_USER = 'lern-user'
const LS_OWNER = 'lern-db-owner'
const LS_TOKEN = 'lern-token'

const safeGet = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const safeSet = (k: string, v: string | null) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch { /* ignore */ } }

let state: { user: string | null; status: Status; lastSync: number | null; error: string | null } = {
  // a stored user without a token (old name-only login) must sign in again
  user: safeGet(LS_TOKEN) ? (safeGet(LS_USER)?.toLocaleUpperCase('de-DE') ?? null) : null,
  status: 'idle',
  lastSync: null,
  error: null,
}
const listeners = new Set<() => void>()
const set = (p: Partial<typeof state>) => { state = { ...state, ...p }; listeners.forEach((l) => l()) }

export function useSync() {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => state)
}

async function localProfile(name: string): Promise<ProfileData> {
  return {
    ...emptyProfile(name),
    updatedAt: new Date().toISOString(),
    progress: await db.progress.toArray(),
    answers: await db.answers.toArray(),
    reviews: await db.reviews.toArray(),
    importedCatalogs: await db.importedCatalogs.toArray(),
    importedQuestions: await db.importedQuestions.toArray(),
  }
}

async function writeLocal(p: ProfileData) {
  await db.transaction('rw', [db.progress, db.answers, db.reviews, db.importedCatalogs, db.importedQuestions], async () => {
    await Promise.all([db.progress.clear(), db.answers.clear(), db.reviews.clear(), db.importedCatalogs.clear(), db.importedQuestions.clear()])
    await db.progress.bulkPut(p.progress)
    await db.answers.bulkAdd(p.answers.map(({ id: _i, ...a }) => (void _i, a)))
    await db.reviews.bulkPut(p.reviews)
    await db.importedCatalogs.bulkPut(p.importedCatalogs)
    await db.importedQuestions.bulkPut(p.importedQuestions)
  })
}

class AuthError extends Error {}

async function api(method: 'GET' | 'PUT', body?: ProfileData): Promise<ProfileData> {
  const token = safeGet(LS_TOKEN)
  const r = await fetch('/api/profile', {
    method,
    headers: { authorization: `Bearer ${token ?? ''}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (r.status === 401) throw new AuthError('Bitte erneut anmelden.')
  if (!r.ok) throw new Error(`Server ${r.status}`)
  const d = await r.json()
  return d.profile as ProfileData
}

async function authRequest(action: 'login' | 'register', username: string, password: string) {
  const r = await fetch('/api/auth', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, username, password }) })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error ?? `Server ${r.status}`)
  return d as { token: string; username: string }
}

/** Sign in (or register) and load that learner's data from the cloud, merged with what this device has for the same user. */
export async function login(rawName: string, password: string, mode: 'login' | 'register' = 'login') {
  const name = rawName.trim().replace(/\s+/g, '').toLocaleUpperCase('de-DE')
  if (!slugName(name)) throw new Error('Bitte einen Benutzernamen eingeben.')
  set({ status: 'syncing', error: null })
  try {
    const { token, username } = await authRequest(mode, name, password)
    safeSet(LS_TOKEN, token)
    const owner = safeGet(LS_OWNER)
    const sameOwner = owner === slugName(username)
    const remote = await api('GET')
    const local = sameOwner ? await localProfile(username) : emptyProfile(username)
    const merged = mergeProfiles({ ...remote, name: username }, local)
    await writeLocal(merged)
    safeSet(LS_OWNER, slugName(username))
    safeSet(LS_USER, username)
    if (mode === 'register') safeSet('lern-tour-pending', '1')
    // always land on the "Lernen" start page after signing in
    if (typeof window !== 'undefined') window.location.hash = '#/'
    set({ user: username, status: 'synced', lastSync: Date.now() })
    if (local.progress.length) void pushNow()
  } catch (e) {
    set({ status: 'idle' })
    throw e
  }
}

async function expire() {
  // account gone or token invalid: drop this device's copy too, so it can't resurrect deleted data
  try { await writeLocal(emptyProfile('')) } catch { /* ignore */ }
  safeSet(LS_OWNER, null)
  safeSet(LS_USER, null)
  safeSet(LS_TOKEN, null)
  set({ user: null, status: 'idle', error: 'Sitzung abgelaufen – bitte erneut anmelden.' })
}

export async function logout() {
  await flush()
  await writeLocal(emptyProfile(''))
  safeSet(LS_OWNER, null)
  safeSet(LS_USER, null)
  safeSet(LS_TOKEN, null)
  set({ user: null, status: 'idle', lastSync: null })
}

let timer: ReturnType<typeof setTimeout> | null = null
let inflight: Promise<void> | null = null

async function pushNow() {
  const name = state.user
  if (!name) return
  if (!navigator.onLine) { set({ status: 'offline' }); return }
  set({ status: 'syncing' })
  try {
    const merged = await api('PUT', await localProfile(name))
    // pick up answers made on other devices meanwhile
    const local = await localProfile(name)
    if (merged.progress.length > local.progress.length || merged.answers.length > local.answers.length) await writeLocal(mergeProfiles(merged, local))
    set({ status: 'synced', lastSync: Date.now(), error: null })
  } catch (e) {
    if (e instanceof AuthError) { await expire(); return }
    set({ status: navigator.onLine ? 'error' : 'offline', error: String((e as Error).message ?? e) })
  }
}

/** Call after every change; saves to the cloud shortly after (debounced). */
export function scheduleSync(delay = 1500) {
  if (!state.user) return
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => { timer = null; inflight = pushNow().finally(() => { inflight = null }) }, delay)
}

export async function flush() {
  if (timer) { clearTimeout(timer); timer = null; await pushNow() }
  if (inflight) await inflight
}

/** Re-load from the cloud (e.g. when the app comes back to the foreground on another device). */
export async function refresh() {
  const name = state.user
  if (!name || !navigator.onLine) return
  try {
    const remote = await api('GET')
    const local = await localProfile(name)
    await writeLocal(mergeProfiles(remote, local))
    set({ status: 'synced', lastSync: Date.now() })
  } catch (e) { if (e instanceof AuthError) await expire() /* otherwise keep local */ }
}

if (typeof window !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flush()
    else void refresh()
  })
  window.addEventListener('online', () => scheduleSync(100))
  // returning visitor: pull the latest state from the cloud right away
  if (state.user) { set({ status: 'syncing' }); void refresh().then(() => { if (state.status === 'syncing') set({ status: navigator.onLine ? 'error' : 'offline' }) }) }
}
