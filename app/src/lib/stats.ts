import type { Progress, Question } from './types'
import { mastery, type Mastery } from './srs'

export interface Stats {
  total: number
  answered: number // distinct questions answered at least once
  attempts: number
  correct: number
  wrong: number
  rate: number | null // personal hit rate over all attempts
  byMastery: Record<Mastery, number>
  due: number
}

export function computeStats(qs: Question[], prog: Map<string, Progress>, now = Date.now()): Stats {
  const s: Stats = { total: qs.length, answered: 0, attempts: 0, correct: 0, wrong: 0, rate: null, byMastery: { neu: 0, unsicher: 0, lernend: 0, sicher: 0 }, due: 0 }
  for (const q of qs) {
    const p = prog.get(q.id)
    s.byMastery[mastery(p)]++
    if (p && p.seen > 0) {
      s.answered++
      s.attempts += p.seen
      s.correct += p.correct
      s.wrong += p.wrong
      if (p.due <= now) s.due++
    }
  }
  s.rate = s.attempts ? s.correct / s.attempts : null
  return s
}

export const pct = (x: number | null) => (x == null ? '–' : `${Math.round(x * 100)} %`)
