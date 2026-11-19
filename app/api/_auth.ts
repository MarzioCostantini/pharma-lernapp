// Shared auth helpers for the Vercel functions (files starting with "_" are not exposed as routes).
import { createHmac, randomBytes, scrypt as _scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { get, put } from '@vercel/blob'

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>
const TOKEN_DAYS = 180

export interface Account { username: string; salt: string; hash: string; createdAt: string }

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

function secret(): string {
  const s = process.env.AUTH_SECRET
  if (!s || s.length < 32) throw new Error('AUTH_SECRET fehlt')
  return s
}

export async function readBlob<T>(path: string): Promise<T | null> {
  // the blob service occasionally answers 5xx – retry briefly before giving up
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await get(path, { access: 'private', useCache: false })
      if (!r || !r.stream) return null
      return JSON.parse(await new Response(r.stream).text()) as T
    } catch (e) {
      if (attempt >= 2) throw e
      await new Promise((res) => setTimeout(res, 250 * (attempt + 1)))
    }
  }
}

export async function writeBlob(path: string, data: unknown) {
  await put(path, JSON.stringify(data), { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json' })
}

export async function hashPassword(password: string, salt = randomBytes(16)) {
  const hash = await scrypt(password.normalize('NFKC'), salt, 64)
  return { salt: salt.toString('base64'), hash: hash.toString('base64') }
}

export async function verifyPassword(password: string, acc: Account) {
  const { hash } = await hashPassword(password, Buffer.from(acc.salt, 'base64'))
  const a = Buffer.from(hash, 'base64'), b = Buffer.from(acc.hash, 'base64')
  return a.length === b.length && timingSafeEqual(a, b)
}

const sign = (payload: string) => createHmac('sha256', secret()).update(payload).digest('base64url')

export function issueToken(slug: string) {
  const exp = Date.now() + TOKEN_DAYS * 86400_000
  const payload = `${slug}.${exp}`
  return `${payload}.${sign(payload)}`
}

/** Returns the user slug from a valid "Authorization: Bearer <token>" header, otherwise null. */
export function userFromRequest(request: Request): string | null {
  const h = request.headers.get('authorization') ?? ''
  const token = h.startsWith('Bearer ') ? h.slice(7) : ''
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [slug, exp, sig] = parts
  const expected = sign(`${slug}.${exp}`)
  const a = Buffer.from(sig), b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  if (Number(exp) < Date.now()) return null
  return slug
}
