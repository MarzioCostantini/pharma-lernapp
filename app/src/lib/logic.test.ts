import { dropFromQueue } from './boxes'
import { emptyProfile, mergeProfiles } from './merge'
import { usedElsewhere } from './scoring'
import { toBoxes } from './boxes'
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
