import type { Progress } from './types'

// Spaced repetition with the rules of StudySmarter's "Lernen" mode, observed on 30.12.2026 (see STATUS.md):
//  learning: wrong → again as the 4th card from now · partly right or first "right" → again at the end of the round
//            right twice (a wrong or partly right answer in between starts over) → learned, next review in 1 day
//  review:   right → 1, 3, … days, growing · partly right → grows only a little · wrong → learn it again
// The growth formula is the SM-2 variant of Anki. It reproduces every interval that was observed (2 / 3 days after
// a 1-day interval answered one day late); intervals beyond that could not be observed.

export const DAY = 24 * 60 * 60 * 1000

export function emptyProgress(qid: string): Progress {
  return {
    qid,
    seen: 0,
    correct: 0,
    wrong: 0,
    streak: 0,
    lastAnswered: null,
    lastResult: null,
    ease: 2.5,
    interval: 0,
    due: 0,
    history: [],
  }
}

/** bad = wrong, ok = partly right, good = fully right (StudySmarter: Schlecht / OK / Gut) */
export type Grade = 'bad' | 'ok' | 'good'

export const ROUND = 15 // questions per round
const LEARNED = 2 // right answers needed until a question counts as learned

const dayStart = (t: number, plusDays = 0) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + plusDays); return d.getTime() }

/** 0/1 = still learning, 2 = learned. Records from before this rule set have no step: the last answer decides. */
export const learnStep = (p: Progress) => p.step ?? (p.lastResult === 'correct' ? LEARNED : 0)
export const isLearned = (p?: Progress | null) => !!p && p.seen > 0 && learnStep(p) >= LEARNED

/** Apply one answer. Reviews are due from the start of the day. */
export function schedule(p: Progress, grade: Grade, now = Date.now()): Progress {
  const ok = grade === 'good'
  const step = learnStep(p)
  const next: Progress = { ...p, history: [...p.history, { t: now, ok }].slice(-50) }
  next.seen += 1
  next.lastAnswered = now
  next.lastResult = ok ? 'correct' : 'wrong'
  if (ok) { next.correct += 1; next.streak += 1 } else { next.wrong += 1; next.streak = 0 }

  if (step < LEARNED || grade === 'bad') {
    next.step = ok ? step + 1 : 0
    next.interval = next.step >= LEARNED ? 1 : 0
    if (step >= LEARNED) next.ease = Math.max(1.3, p.ease - 0.2) // forgotten: later intervals grow more slowly
    next.due = next.interval ? dayStart(now, next.interval) : now
    return next
  }
  next.step = LEARNED
  if (p.due > now) return next // answered before it is due: the planned review stays
  const ivl = Math.max(1, Math.floor(p.interval))
  const late = Math.max(0, Math.round((dayStart(now) - dayStart(p.due)) / DAY))
  const small = Math.max(ivl + 1, Math.floor(ivl * 1.2))
  if (ok) next.interval = Math.max(small, Math.floor((ivl + late / 2) * p.ease))
  else { next.interval = small; next.ease = Math.max(1.3, p.ease - 0.15) }
  next.due = dayStart(now, next.interval)
  return next
}

/** Where an answered question comes up again in the running round. */
export type Repeat = 'soon' | 'end' | null
export function repeatInRound(grade: Grade, after: Progress): Repeat {
  if (grade === 'bad') return 'soon'
  return grade === 'ok' || !isLearned(after) ? 'end' : null
}

/** Put the question at `i` back into the queue: as the 4th question from now, or at the end of the round. */
export function requeue(ids: string[], i: number, where: Repeat): string[] {
  if (!where) return ids
  const c = [...ids]
  c.splice(where === 'soon' ? Math.min(i + 4, c.length) : c.length, 0, ids[i])
  return c
}

export type Mastery = 'neu' | 'unsicher' | 'lernend' | 'sicher'

export function mastery(p?: Progress | null): Mastery {
  if (!p || p.seen === 0) return 'neu'
  const acc = p.correct / p.seen
  if (p.streak >= 3 && acc >= 0.75) return 'sicher'
  if (p.lastResult === 'wrong' || acc < 0.6) return 'unsicher'
  return 'lernend'
}

export const masteryLabel: Record<Mastery, string> = {
  neu: 'Neu',
  unsicher: 'Unsicher',
  lernend: 'Im Aufbau',
  sicher: 'Sicher',
}

export const isDue = (p?: Progress | null, now = Date.now()) => !!p && p.seen > 0 && p.due <= now

/** One round of "Intelligentes Lernen": first everything that is due (longest overdue first), otherwise new questions. */
export function pickSmart(ids: string[], prog: Map<string, Progress>, n: number, now = Date.now()): string[] {
  const mixed = ids.map((id) => ({ id, p: prog.get(id), r: Math.random() })).sort((a, b) => a.r - b.r)
  const byDue = (list: typeof mixed) => list.sort((a, b) => (a.p?.due ?? 0) - (b.p?.due ?? 0))
  let list = byDue(mixed.filter((x) => isDue(x.p, now)))
  if (!list.length) list = mixed.filter((x) => !x.p?.seen)
  if (!list.length) list = byDue(mixed) // everything learned, nothing due: practise what is due next
  return list.slice(0, n).map((x) => x.id)
}

export function isError(p?: Progress | null): boolean {
  // "Fehlertraining": answered wrong at least once and not yet recovered (fewer than 2 correct in a row since)
  return !!p && p.wrong > 0 && (p.lastResult === 'wrong' || p.streak < 2)
}

export type LearnStatus = 'neu' | 'falsch' | 'gelernt' | 'wiederholung'

/**
 * Exactly one status per question:
 *  neu – never answered · falsch – wrong, never right before that error
 *  wiederholung – was right once, then wrong again · gelernt – answered, no open error
 */
export function learnStatus(p?: Progress | null): LearnStatus {
  if (!p || p.seen === 0) return 'neu'
  if (!isError(p)) return 'gelernt'
  const lastWrong = p.history.map((h) => h.ok).lastIndexOf(false)
  const rightBefore = lastWrong > 0 ? p.history.slice(0, lastWrong).some((h) => h.ok) : p.correct > p.history.filter((h) => h.ok).length
  return rightBefore ? 'wiederholung' : 'falsch'
}

/** Error training order: often wrong, wrong several times in a row, wrong recently → earlier. */
export function errorPriority(p: Progress, now = Date.now()): number {
  let run = 0
  for (let i = p.history.length - 1; i >= 0 && !p.history[i].ok; i--) run++
  const recent = p.history.filter((h) => !h.ok && now - h.t < 28 * DAY).length
  return p.wrong * 10 + run * 15 + recent * 5 - p.streak * 10
}

export function pickErrors(ids: string[], prog: Map<string, Progress>, n: number, now = Date.now()): string[] {
  return ids
    .filter((id) => isError(prog.get(id)))
    .map((id) => ({ id, s: errorPriority(prog.get(id)!, now) + Math.random() * 6 }))
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .map((x) => x.id)
}
