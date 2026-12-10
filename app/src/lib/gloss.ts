import { useEffect, useState } from 'react'
import { asset } from './store'

/** Short plain-language explanations of technical terms, keyed by the exact word form in the question text. */
export type Glossary = Record<string, string>
export type GlossPart = { text: string; gloss?: string }

let cache: Promise<Glossary> | null = null
export function useGlossary(): Glossary {
  const [g, setG] = useState<Glossary>({})
  useEffect(() => {
    cache ??= fetch(asset('glossar.json')).then((r) => (r.ok ? r.json() : {})).catch(() => ({}))
    cache.then(setG)
  }, [])
  return g
}

const reCache = new WeakMap<Glossary, RegExp | null>()
function termRe(g: Glossary) {
  if (!reCache.has(g)) {
    const keys = Object.keys(g).sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    reCache.set(g, keys.length ? new RegExp(`(?<![\\p{L}\\d-])(${keys.join('|')})(?![\\p{L}\\d-])`, 'gu') : null)
  }
  return reCache.get(g)!
}

/** Splits text so each term gets its explanation once (`seen` is shared across the parts of one question). */
export function glossParts(text: string, g: Glossary, seen: Set<string>): GlossPart[] {
  const re = termRe(g)
  if (!re) return [{ text }]
  const out: GlossPart[] = []
  let last = 0
  for (const m of text.matchAll(re)) {
    const x = g[m[1]]
    if (seen.has(x)) continue
    seen.add(x)
    const end = m.index! + m[1].length
    out.push({ text: text.slice(last, end), gloss: x })
    last = end
  }
  out.push({ text: text.slice(last) })
  return out
}
