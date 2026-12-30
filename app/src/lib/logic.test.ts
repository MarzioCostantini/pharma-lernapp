import { dropFromQueue } from './boxes'
import { emptyProfile, mergeProfiles } from './merge'
import { shuffleOptions, usedElsewhere } from './scoring'
import { toBoxes } from './boxes'
import { glossParts } from './gloss'
import { learnStatus, pickErrors } from './srs'
import { describe, expect, it } from 'vitest'
import { scoreMC, scoreZuordnung, toGrade } from './scoring'
import { DAY, emptyProgress, isDue, isError, isLearned, mastery, pickSmart, repeatInRound, requeue, schedule, type Grade } from './srs'
import type { Progress, Question } from './types'

const mc = { id: 'x', type: 'mc', solution: ['a', 'e'], options: 'abcde'.split('').map((l) => ({ l, text: l })) } as unknown as Question
const z = { id: 'z', type: 'zuordnung', solution: ['1d', '2a', '3b'], liste1: [1, 2, 3].map((n) => ({ n, text: '' })) } as unknown as Question

describe('scoring', () => {
  it('MC needs exactly all correct answers', () => {
    expect(scoreMC(mc, ['a', 'e']).ok).toBe(true)
    expect(scoreMC(mc, ['a']).ok).toBe(false)
    expect(scoreMC(mc, ['a', 'e', 'b']).ok).toBe(false)
    expect(scoreMC(mc, ['a', 'b']).wrongPicks).toEqual(['b'])
  })
  it('Zuordnung needs every pair', () => {
    expect(scoreZuordnung(z, new Map([[1, 'd'], [2, 'a'], [3, 'b']])).ok).toBe(true)
    expect(scoreZuordnung(z, new Map([[1, 'd'], [2, 'b'], [3, 'b']])).wrongItems).toEqual([2])
  })
})

describe('spaced repetition (StudySmarter rules)', () => {
  const at = (day: number, h = 18) => new Date(2026, 11, day, h).getTime()
  const run = (grades: Grade[], t = at(28)) => grades.reduce((p, g) => schedule(p, g, t), emptyProgress('q'))
  const days = (p: Progress, day: number) => Math.round((p.due - at(day, 0)) / DAY)

  it('learned after two right answers, review the next day', () => {
    expect(isLearned(run(['good']))).toBe(false)
    expect(isLearned(run(['good', 'good']))).toBe(true)
    expect(days(run(['good', 'good']), 28)).toBe(1)
  })
  it('a wrong or partly right answer in between starts over', () => {
    expect(isLearned(run(['good', 'bad', 'good']))).toBe(false)
    expect(isLearned(run(['good', 'ok', 'good']))).toBe(false)
    expect(isLearned(run(['good', 'ok', 'good', 'good']))).toBe(true)
  })
  it('gives the observed intervals: learned Monday, reviewed Wednesday', () => {
    const p = run(['good', 'good'])
    expect(isDue(p, at(28, 23))).toBe(false)
    expect(isDue(p, at(29, 6))).toBe(true) // the whole day, not 24 hours later
    expect(schedule(p, 'ok', at(30)).interval).toBe(2)
    expect(schedule(p, 'good', at(30)).interval).toBe(3)
  })
  it('forgotten: learn again with two right answers, back to 1 day, slower growth', () => {
    const p = schedule(run(['good', 'good']), 'bad', at(30))
    expect(isLearned(p)).toBe(false)
    const q = schedule(schedule(p, 'good', at(30)), 'good', at(30))
    expect([q.interval, days(q, 30)]).toEqual([1, 1])
    expect(q.ease).toBeLessThan(2.5)
  })
  it('intervals keep growing, an early right answer does not move the review', () => {
    let p = run(['good', 'good']); const seen: number[] = []
    for (let k = 0; k < 4; k++) { p = schedule(p, 'good', p.due + 1000); seen.push(p.interval) }
    expect(seen).toEqual([...seen].sort((a, b) => a - b))
    expect(new Set(seen).size).toBe(4)
    expect(schedule(p, 'good', p.lastAnswered! + 1000).due).toBe(p.due)
  })
  it('keeps old records without a step: last answer right = learned', () => {
    const old = { ...emptyProgress('q'), seen: 3, correct: 3, streak: 3, lastResult: 'correct' as const, interval: 7.8, due: at(28), lastAnswered: at(20) }
    expect(isLearned(old)).toBe(true)
    expect(schedule(old, 'good', at(28)).interval).toBe(17)
    expect(isLearned({ ...old, lastResult: 'wrong' })).toBe(false)
  })
  it('puts questions back like StudySmarter: wrong → 4th from now, otherwise at the end', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f']
    expect(requeue(ids, 0, 'soon')).toEqual(['a', 'b', 'c', 'd', 'a', 'e', 'f'])
    expect(requeue(ids, 0, 'end').at(-1)).toBe('a')
    expect(requeue(['a', 'b'], 1, 'soon')).toEqual(['a', 'b', 'b'])
    expect(repeatInRound('good', run(['good']))).toBe('end')
    expect(repeatInRound('good', run(['good', 'good']))).toBe(null)
    expect(repeatInRound('bad', run(['bad']))).toBe('soon')
  })
  it('a round holds what is due (longest overdue first), else new questions', () => {
    const due1 = { ...run(['good', 'good'], at(20)), qid: 'd1' }, due2 = { ...run(['good', 'good'], at(25)), qid: 'd2' }, later = { ...run(['good', 'good'], at(30)), qid: 'l' }
    const prog = new Map([['d1', due1], ['d2', due2], ['l', later]])
    expect(pickSmart(['l', 'n', 'd2', 'd1'], prog, 15, at(30))).toEqual(['d1', 'd2'])
    expect(pickSmart(['l', 'n'], prog, 15, at(30))).toEqual(['n'])
    expect(pickSmart(['l'], prog, 15, at(30))).toEqual(['l'])
  })
  it('partly right = at least half', () => {
    expect([toGrade(true, 2, 2), toGrade(false, 1, 2), toGrade(false, 1, 3), toGrade(false, 0, 1)]).toEqual(['good', 'ok', 'bad', 'bad'])
  })
  it('three right answers in a row count as mastered, open errors stay errors', () => {
    expect(mastery(run(['good', 'good', 'good']))).toBe('sicher')
    expect(isError(run(['good', 'bad']))).toBe(true)
  })
})

describe('toBoxes', () => {
  it('keeps one box per question and shows the latest answer', () => {
    const ids = ['a', 'b', 'a']
    expect(toBoxes(ids, { 0: false })).toEqual([{ id: 'a', r: false }, { id: 'b', r: undefined }])
    expect(toBoxes(ids, { 0: false, 1: true, 2: true })).toEqual([{ id: 'a', r: true }, { id: 'b', r: true }])
  })
})

describe('usedElsewhere', () => {
  const q = (solution: string[]) => ({ solution }) as Question
  const given = new Map([[1, 'a'], [2, 'b']])
  it('locks answers taken by other items, not the own one', () => {
    expect([...usedElsewhere(q(['1a', '2b', '3c']), given, 1)]).toEqual(['b'])
    expect([...usedElsewhere(q(['1a', '2b', '3c']), given, 3)]).toEqual(['a', 'b'])
  })
  it('locks nothing when the solution reuses a letter', () => {
    expect(usedElsewhere(q(['1a', '2a', '3b']), given, 3).size).toBe(0)
  })
})

describe('heute ausblenden', () => {
  it('removes the question and its repeats, keeps an answered position', () => {
    const ids = ['a', 'b', 'c', 'b']
    expect(dropFromQueue(ids, 1, false)).toEqual(['a', 'c'])
    expect(dropFromQueue(ids, 1, true)).toEqual(['a', 'b', 'c'])
  })
  it('survives the merge with an older cloud record', () => {
    const cloud = { ...emptyProfile('A'), progress: [emptyProgress('q')] }
    const local = { ...emptyProfile('A'), progress: [{ ...emptyProgress('q'), hiddenUntil: 123 }] }
    expect(mergeProfiles(cloud, local).progress[0].hiddenUntil).toBe(123)
    expect(mergeProfiles(local, cloud).progress[0].hiddenUntil).toBe(123)
  })
})

describe('shuffleOptions', () => {
  const base = { id: 'x', type: 'mc', solution: ['a', 'e'], options: 'abcde'.split('').map((l) => ({ l, text: `T${l}` })) } as unknown as Question
  it('keeps texts, relabels by position and moves the solution with them', () => {
    let s = 7
    const r = shuffleOptions(base, () => ((s = (s * 9301 + 49297) % 233280) / 233280))
    expect(r.options!.map((o) => o.l)).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(r.options!.map((o) => o.text).sort()).toEqual(['Ta', 'Tb', 'Tc', 'Td', 'Te'])
    const solTexts = r.solution!.map((l) => r.options!.find((o) => o.l === l)!.text).sort()
    expect(solTexts).toEqual(['Ta', 'Te'])
  })
  it('keeps "alle sind richtig" last and leaves letter-referencing explanations alone', () => {
    const q = { ...base, options: [...base.options!.slice(0, 4), { l: 'e', text: 'alle sind richtig' }] }
    expect(shuffleOptions(q, () => 0).options!.at(-1)!.text).toBe('alle sind richtig')
    const e = { ...base, explanation: 'Falsch sind b und d.' }
    expect(shuffleOptions(e)).toBe(e)
  })
})

describe('glossParts', () => {
  const g = { Dermatosen: 'Hauterkrankungen', 'Cushing-Syndroms': 'zu viel Cortisol', Cushing: 'X' }
  it('adds the explanation right after the term, once, and leaves the text unchanged', () => {
    const parts = glossParts('Welche Aussagen zu Dermatosen sind richtig? Dermatosen …', g, new Set())
    expect(parts.map((p) => p.text).join('')).toBe('Welche Aussagen zu Dermatosen sind richtig? Dermatosen …')
    expect(parts.filter((p) => p.gloss)).toEqual([{ text: 'Welche Aussagen zu Dermatosen', gloss: 'Hauterkrankungen' }])
  })
  it('prefers the longest form and ignores parts of other words', () => {
    expect(glossParts('Ursachen des Cushing-Syndroms', g, new Set())[0].gloss).toBe('zu viel Cortisol')
    expect(glossParts('Mikrodermatosen', g, new Set()).length).toBe(1)
  })
})

describe('learnStatus / pickErrors', () => {
  const run = (...oks: boolean[]) => oks.reduce((p, ok, i) => schedule(p, ok ? 'good' : 'bad', 1000 + i), emptyProgress('q'))
  it('gives exactly one status', () => {
    expect(learnStatus(undefined)).toBe('neu')
    expect(learnStatus(run(false))).toBe('falsch')
    expect(learnStatus(run(false, true))).toBe('falsch') // one right answer is not enough yet
    expect(learnStatus(run(false, true, true))).toBe('gelernt')
    expect(learnStatus(run(true))).toBe('gelernt')
    expect(learnStatus(run(true, false))).toBe('wiederholung')
  })
  it('takes only open errors, the most often wrong first, never new questions', () => {
    const prog = new Map([['a', { ...run(false), qid: 'a' }], ['b', { ...run(false, false, false), qid: 'b' }], ['c', { ...run(true), qid: 'c' }]])
    expect(pickErrors(['a', 'b', 'c', 'neu'], prog, 10)).toEqual(['b', 'a'])
  })
})
