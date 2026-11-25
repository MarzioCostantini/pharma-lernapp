import type { Question } from './types'

/** MC: fully correct only if exactly the set of correct letters is chosen. */
export function scoreMC(q: Question, chosen: string[]): { ok: boolean; wrongPicks: string[]; missed: string[] } {
  const sol = new Set(q.solution ?? [])
  const ch = new Set(chosen)
  const wrongPicks = [...ch].filter((l) => !sol.has(l))
  const missed = [...sol].filter((l) => !ch.has(l))
  return { ok: wrongPicks.length === 0 && missed.length === 0 && sol.size > 0, wrongPicks, missed }
}

/** Zuordnung: answer is a map n -> letter; correct only if every pair matches the Lösungsbogen. */
export function parsePairs(sol: string[] | null): Map<number, string> {
  const m = new Map<number, string>()
  for (const s of sol ?? []) {
    const mm = /^(\d+)([a-z])$/.exec(s)
    if (mm) m.set(Number(mm[1]), mm[2])
  }
  return m
}

export function scoreZuordnung(q: Question, given: Map<number, string>): { ok: boolean; wrongItems: number[] } {
  const sol = parsePairs(q.solution)
  const wrongItems: number[] = []
  for (const [n, l] of sol) if (given.get(n) !== l) wrongItems.push(n)
  return { ok: sol.size > 0 && wrongItems.length === 0, wrongItems }
}

export function pairsToStrings(m: Map<number, string>): string[] {
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([n, l]) => `${n}${l}`)
}

/** The items to match for a Zuordnung: the numbers that appear in liste1 or (figure tasks) in the solution. */
export function zuordnungSlots(q: Question): number[] {
  const fromList = (q.liste1 ?? []).map((x) => x.n)
  const fromSol = [...parsePairs(q.solution).keys()]
  return [...new Set([...fromList, ...fromSol])].sort((a, b) => a - b)
}

/** Answers already assigned to another item. Empty when the Lösungsbogen itself uses a letter more than once. */
export function usedElsewhere(q: Question, given: Map<number, string>, slot: number | null): Set<string> {
  const letters = [...parsePairs(q.solution).values()]
  if (new Set(letters).size < letters.length) return new Set()
  return new Set([...given].filter(([n]) => n !== slot).map(([, l]) => l))
}
