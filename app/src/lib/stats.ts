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

export const DAILY_GOAL = 20
const dayKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` }

/** Learning days (from the answer history), answers today and the current streak of days in a row. */
export function activity(prog: Map<string, Progress>, now = Date.now()) {
  const days = new Set<string>()
  let today = 0
  const tk = dayKey(now)
  for (const p of prog.values()) for (const h of p.history) { const k = dayKey(h.t); days.add(k); if (k === tk) today++ }
  let streak = 0
  const d = new Date(now)
  if (!days.has(tk)) d.setDate(d.getDate() - 1) // today not learned yet: the streak is still alive until midnight
  while (days.has(dayKey(d.getTime()))) { streak++; d.setDate(d.getDate() - 1) }
  /** Monday … Sunday of the current week: 'done' | 'missed' | 'today' | 'future' */
  const week = Array.from({ length: 7 }, (_, i) => {
    const x = new Date(now); x.setHours(12, 0, 0, 0)
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7) + i)
    const k = dayKey(x.getTime())
    const state = k === tk ? (days.has(k) ? 'done-today' : 'today') : x.getTime() > now ? 'future' : days.has(k) ? 'done' : 'missed'
    return { date: x, state }
  })
  return { today, streak, week, todayLeft: Math.max(0, DAILY_GOAL - today) }
}

/** When a set of questions was last practised (0 = never). */
export function lastUsed(qs: Question[], prog: Map<string, Progress>) {
  let t = 0
  for (const q of qs) t = Math.max(t, prog.get(q.id)?.lastAnswered ?? 0)
  return t
}
