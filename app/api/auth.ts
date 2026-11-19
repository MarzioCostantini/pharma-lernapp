// POST /api/auth  { action: 'register' | 'login', username, password }  →  { token, username }
import { slugName } from '../src/lib/merge.js'
import { hashPassword, issueToken, json, readBlob, verifyPassword, writeBlob, type Account } from './_auth.js'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function POST(request: Request) {
  let body: { action?: string; username?: string; password?: string }
  try { body = await request.json() } catch { return json({ error: 'Ungültige Anfrage' }, 400) }
  const username = (body.username ?? '').trim().replace(/\s+/g, '').toLocaleUpperCase('de-DE')
  const password = body.password ?? ''
  const slug = slugName(username)
  if (!slug) return json({ error: 'Bitte einen Benutzernamen eingeben.' }, 400)
  if (password.length < 6) return json({ error: 'Das Passwort muss mindestens 6 Zeichen haben.' }, 400)
  if (password.length > 200) return json({ error: 'Passwort zu lang.' }, 400)

  try {
    const acc = await readBlob<Account>(`accounts/${slug}.json`)
    if (body.action === 'register') {
      if (acc) return json({ error: 'Diesen Benutzernamen gibt es schon. Bitte anmelden.' }, 409)
      const { salt, hash } = await hashPassword(password)
      await writeBlob(`accounts/${slug}.json`, { username, salt, hash, createdAt: new Date().toISOString() } satisfies Account)
      return json({ token: issueToken(slug), username })
    }
    if (body.action === 'login') {
      if (!acc || !(await verifyPassword(password, acc))) {
        await wait(600) // slow down guessing
        return json({ error: 'Benutzername oder Passwort ist falsch.' }, 401)
      }
      return json({ token: issueToken(slug), username: acc.username })
    }
    return json({ error: 'Unbekannte Aktion' }, 400)
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500)
  }
}
