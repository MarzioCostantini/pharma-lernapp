// Vercel Function: load / save the learning data of one learner, identified by name.
// Storage: private Vercel Blob store (not publicly readable). Saves are merged with what is stored,
// so two devices never overwrite each other's answers.
import { get, put } from '@vercel/blob'
import { emptyProfile, mergeProfiles, slugName, type ProfileData } from '../src/lib/merge.js'

const MAX_BYTES = 8 * 1024 * 1024
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

async function load(slug: string): Promise<ProfileData | null> {
  const r = await get(`profiles/${slug}.json`, { access: 'private', useCache: false })
  if (!r || !r.stream) return null
  const text = await new Response(r.stream).text()
  return JSON.parse(text) as ProfileData
}

export async function GET(request: Request) {
  const name = new URL(request.url).searchParams.get('name') ?? ''
  const slug = slugName(name)
  if (!slug) return json({ error: 'Name fehlt' }, 400)
  try {
    const p = await load(slug)
    return json({ exists: !!p, profile: p ?? emptyProfile(name.trim()) })
  } catch (e) {
    return json({ error: String(e) }, 500)
  }
}

export async function PUT(request: Request) {
  const body = await request.text()
  if (body.length > MAX_BYTES) return json({ error: 'Zu groß' }, 413)
  let incoming: ProfileData
  try {
    incoming = JSON.parse(body)
  } catch {
    return json({ error: 'Ungültige Daten' }, 400)
  }
  if (incoming?.app !== 'pharma-lernplattform') return json({ error: 'Ungültige Daten' }, 400)
  const slug = slugName(incoming.name ?? '')
  if (!slug) return json({ error: 'Name fehlt' }, 400)
  try {
    const stored = await load(slug)
    const merged = stored ? mergeProfiles(stored, incoming) : { ...incoming, updatedAt: new Date().toISOString() }
    await put(`profiles/${slug}.json`, JSON.stringify(merged), {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
    })
    return json({ ok: true, profile: merged })
  } catch (e) {
    return json({ error: String(e) }, 500)
  }
}
