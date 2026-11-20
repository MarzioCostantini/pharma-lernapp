import type { Progress } from './types'

// Spaced repetition (SM-2 variant, as in Anki) plus a priority score for "Intelligentes Lernen".
// Goal: spend time on questions that are not yet mastered; show mastered ones rarely; bring back
// questions that have not been seen for a long time.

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

/** Apply one answer. Correct answers stretch the interval; a wrong answer resets it and lowers the ease. */
export function schedule(p: Progress, ok: boolean, now = Date.now()): Progress {
  const next: Progress = { ...p, history: [...p.history, { t: now, ok }].slice(-50) }
  next.seen += 1
  next.lastAnswered = now
  next.lastResult = ok ? 'correct' : 'wrong'
  if (ok) {
    next.correct += 1
    next.streak += 1
    if (next.streak === 1) next.interval = p.wrong > 0 ? 0.5 : 1 // first success after failure: check again soon
    else if (next.streak === 2) next.interval = 3
    else next.interval = Math.round(Math.max(p.interval, 1) * next.ease * 10) / 10
    next.ease = Math.min(3.0, next.ease + 0.1)
  } else {
    next.wrong += 1
    next.streak = 0
    next.interval = 0 // again in the same session / today
    next.ease = Math.max(1.3, next.ease - 0.25)
  }
  next.due = now + next.interval * DAY
  return next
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

/**
 * Priority for smart selection (higher = ask sooner).
 *  - wrong answers weigh heavily (error rate + recent failure)
 *  - overdue items rise the longer they are overdue (forgetting)
 *  - long streaks push an item down
 *  - unseen items get a solid base priority so new material keeps flowing in
 */
export function priority(p: Progress | undefined, now = Date.now()): number {
  if (!p || p.seen === 0) return 50
  const errRate = p.wrong / p.seen
  const overdueDays = (now - p.due) / DAY
  const since = p.lastAnswered ? (now - p.lastAnswered) / DAY : 999
  let s = 0
  s += errRate * 60
  if (p.lastResult === 'wrong') s += 35
  s += Math.max(-30, Math.min(40, overdueDays * 8))
  s -= Math.min(p.streak, 6) * 9
  if (since > 21) s += 15 // long not seen → back into the cycle
  return s
}

/** Pick `n` questions for an "Intelligentes Lernen" session. Due/weak first; a little randomness avoids fixed order. */
export function pickSmart(ids: string[], prog: Map<string, Progress>, n: number, now = Date.now()): string[] {
  // a question answered correctly within the learner's last 20 answers is held back (comes again only after 20 others)
  const recent = [...prog.values()].filter((p) => p.lastAnswered).sort((a, b) => (b.lastAnswered ?? 0) - (a.lastAnswered ?? 0)).slice(0, 20)
  const holdBack = new Set(recent.filter((p) => p.lastResult === 'correct').map((p) => p.qid))
  const eligible = ids.filter((id) => !holdBack.has(id))
  if (eligible.length >= n) ids = eligible
  const scored = ids.map((id) => {
    const p = prog.get(id)
    const due = !p || p.seen === 0 || p.due <= now
    return { id, s: priority(p, now) + (due ? 25 : -25) + Math.random() * 8 }
  })
  scored.sort((a, b) => b.s - a.s)
  return scored.slice(0, n).map((x) => x.id)
}

export function isError(p?: Progress | null): boolean {
  // "Fehlertraining": answered wrong at least once and not yet recovered (fewer than 2 correct in a row since)
  return !!p && p.wrong > 0 && (p.lastResult === 'wrong' || p.streak < 2)
}
