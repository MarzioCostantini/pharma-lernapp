// Vercel Function: load / save the learning data of the signed-in learner.
// Requires "Authorization: Bearer <token>" from /api/auth. Storage: private Vercel Blob store.
// Saves are merged with what is stored, so two devices never overwrite each other's answers.
import { emptyProfile, mergeProfiles, type ProfileData } from '../src/lib/merge.js'
import { json, readBlob, userFromRequest, writeBlob, type Account } from './_auth.js'

/** token must be valid AND the account must still exist (deleted accounts are signed out everywhere) */
async function authed(request: Request) {
  const slug = userFromRequest(request)
  if (!slug) return null
  return (await readBlob<Account>(`accounts/${slug}.json`)) ? slug : null
}

const MAX_BYTES = 8 * 1024 * 1024

export async function GET(request: Request) {
  const slug = await authed(request)
  if (!slug) return json({ error: 'Nicht angemeldet' }, 401)
  try {
    const p = await readBlob<ProfileData>(`profiles/${slug}.json`)
    return json({ exists: !!p, profile: p ?? emptyProfile(slug.toUpperCase()) })
  } catch (e) {
    return json({ error: String(e) }, 500)
  }
}

export async function PUT(request: Request) {
  const slug = await authed(request)
  if (!slug) return json({ error: 'Nicht angemeldet' }, 401)
  const body = await request.text()
  if (body.length > MAX_BYTES) return json({ error: 'Zu groß' }, 413)
  let incoming: ProfileData
  try { incoming = JSON.parse(body) } catch { return json({ error: 'Ungültige Daten' }, 400) }
  if (incoming?.app !== 'pharma-lernplattform') return json({ error: 'Ungültige Daten' }, 400)
  try {
    const path = `profiles/${slug}.json`
    const stored = await readBlob<ProfileData>(path)
    const merged = stored ? mergeProfiles(stored, incoming) : { ...incoming, updatedAt: new Date().toISOString() }
    await writeBlob(path, merged)
    return json({ ok: true, profile: merged })
  } catch (e) {
    return json({ error: String(e) }, 500)
  }
}
