import { useSyncExternalStore } from 'react'
import { db } from './db'
import { emptyProfile, mergeProfiles, slugName, type ProfileData } from './merge'

// Learner identity = the name typed at the start. The learning data lives in the cloud
// (/api/profile) and is mirrored into IndexedDB for fast, offline-capable use.

type Status = 'idle' | 'syncing' | 'synced' | 'offline' | 'error'
const LS_USER = 'lern-user'
const LS_OWNER = 'lern-db-owner'

const safeGet = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const safeSet = (k: string, v: string | null) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch { /* ignore */ } }

let state: { user: string | null; status: Status; lastSync: number | null; error: string | null } = {
  user: safeGet(LS_USER)?.toLocaleUpperCase('de-DE') ?? null,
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

async function api(method: 'GET' | 'PUT', name: string, body?: ProfileData): Promise<ProfileData> {
  const r = await fetch(method === 'GET' ? `/api/profile?name=${encodeURIComponent(name)}` : '/api/profile', {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!r.ok) throw new Error(`Server ${r.status}`)
  const d = await r.json()
  return d.profile as ProfileData
}

/** Sign in with a name: load that learner's data from the cloud (merging what this device has for the same name). */
export async function login(rawName: string) {
  const name = rawName.trim().replace(/\s+/g, '').toLocaleUpperCase('de-DE')
  if (!slugName(name)) throw new Error('Bitte einen Namen eingeben.')
  set({ status: 'syncing', error: null })
  const owner = safeGet(LS_OWNER)
  const sameOwner = owner === slugName(name)
  const remote = await api('GET', name)
  const local = sameOwner ? await localProfile(name) : emptyProfile(name)
  const merged = mergeProfiles({ ...remote, name }, local)
  await writeLocal(merged)
  safeSet(LS_OWNER, slugName(name))
  safeSet(LS_USER, name)
  set({ user: name, status: 'synced', lastSync: Date.now() })
  if (local.progress.length) void pushNow()
}

export async function logout() {
  await flush()
  await writeLocal(emptyProfile(''))
  safeSet(LS_OWNER, null)
  safeSet(LS_USER, null)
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
    const merged = await api('PUT', name, await localProfile(name))
    // pick up answers made on other devices meanwhile
    const local = await localProfile(name)
    if (merged.progress.length > local.progress.length || merged.answers.length > local.answers.length) await writeLocal(mergeProfiles(merged, local))
    set({ status: 'synced', lastSync: Date.now(), error: null })
  } catch (e) {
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
    const remote = await api('GET', name)
    const local = await localProfile(name)
    await writeLocal(mergeProfiles(remote, local))
    set({ status: 'synced', lastSync: Date.now() })
  } catch { /* keep local */ }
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
