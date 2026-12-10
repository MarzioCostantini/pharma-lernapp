import { dropFromQueue } from './boxes'
import { emptyProfile, mergeProfiles } from './merge'
import { shuffleOptions, usedElsewhere } from './scoring'
import { toBoxes } from './boxes'
import { glossParts } from './gloss'
import { learnStatus, pickErrors } from './srs'
import { describe, expect, it } from 'vitest'
import { scoreMC, scoreZuordnung } from './scoring'
import { emptyProgress, isError, mastery, pickSmart, schedule, DAY } from './srs'
import type { Question } from './types'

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

describe('spaced repetition', () => {
  it('five correct in a row → long interval, mastered', () => {
    let p = emptyProgress('q')
    for (let i = 0; i < 5; i++) p = schedule(p, true, 0)
    expect(p.interval).toBeGreaterThan(10)
    expect(mastery(p)).toBe('sicher')
  })
  it('1 correct + 2 wrong keeps high priority and counts as error', () => {
    let p = emptyProgress('q')
    p = schedule(p, true, 0); p = schedule(p, false, 0); p = schedule(p, false, 0)
    expect(isError(p)).toBe(true)
    expect(mastery(p)).toBe('unsicher')
    const good = [true, true, true, true, true].reduce((acc, ok) => schedule(acc, ok, 0), emptyProgress('g'))
    const order = pickSmart(['g', 'q'], new Map([['g', good], ['q', p]]), 2, 1 * DAY)
    expect(order[0]).toBe('q')
  })
})

describe('session order rules', () => {
  it('holds back questions answered correctly within the last 20 answers', () => {
    const prog = new Map<string, import('./types').Progress>()
    const ids = Array.from({ length: 30 }, (_, k) => `q${k}`)
    // q0 just answered correctly, q1 just answered wrong
    prog.set('q0', schedule(emptyProgress('q0'), true, 1000))
    prog.set('q1', schedule(emptyProgress('q1'), false, 1000))
    const picked = pickSmart(ids, prog, 20, 2000)
    expect(picked).not.toContain('q0')
    expect(picked[0]).toBe('q1')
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
  const run = (...oks: boolean[]) => oks.reduce((p, ok, i) => schedule(p, ok, 1000 + i), emptyProgress('q'))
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
