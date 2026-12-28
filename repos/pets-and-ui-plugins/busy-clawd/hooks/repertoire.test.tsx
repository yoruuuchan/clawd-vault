import { expect } from 'claude-code/testing'

import { test } from './patient'
import { asItCame, chosenFrom, isTicked, pick, tick, tickedOf, tickNone, tickOnly } from './repertoire'
import type { Kind } from './repertoire'

const NAP: Kind = { id: 'spent', title: 'Out of usage', when: '', turns: [{ id: 'slump', name: 'Slump' }, { id: 'nightcap', name: 'Nightcap' }, { id: 'bar', name: 'Bar', isExtra: true }] }
const IDLE: Kind = { id: 'idle', title: 'Waiting', when: '', mayBeNone: true, turns: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B', share: 0.2 }] }
const [slump, nightcap, bar] = NAP.turns as [(typeof NAP.turns)[0], (typeof NAP.turns)[0], (typeof NAP.turns)[0]]

test('two that are ticked take turns, and an extra one waits to be ticked', () => {
  let last: string | undefined
  const seen = Array.from({ length: 20 }, () => (last = pick(NAP, {}, last)?.id))
  seen.forEach((id, i) => expect(id !== seen[i + 1]).toBe(true))
  expect(new Set(seen).has('bar')).toBe(false)
  expect(isTicked(NAP, bar, {})).toBe(false)
  expect(isTicked(NAP, bar, tick(NAP, bar, {}))).toBe(true)
})
test('only what differs is kept, and the last tick stays unless he may do nothing', () => {
  const one = tick(NAP, slump, {})
  expect(one).toEqual({ 'spent/slump': false })
  expect(tick(NAP, slump, one)).toEqual({})
  expect(tick(NAP, nightcap, one)).toEqual(one)
  const none = IDLE.turns.reduce((all, turn) => tick(IDLE, turn, all), {})
  expect(tickedOf(IDLE, none).length).toBe(0)
  expect(pick(IDLE, none)).toBe(undefined)
})
test('one can be all there is, every time', () => {
  const only = tickOnly(NAP, bar, {})
  expect(tickedOf(NAP, only).map(({ id }) => id)).toEqual(['bar'])
  expect(pick(NAP, only, 'bar')?.id).toBe('bar')
  expect(tickedOf(NAP, tickOnly(NAP, slump, only)).map(({ id }) => id)).toEqual(['slump'])
})
test('what he cannot do just now is left out, and shares count', () => {
  expect(pick(NAP, tickOnly(NAP, bar, {}), undefined, ({ id }) => id !== 'bar')?.id).toBe('slump')
  expect(pick(IDLE, {}, undefined, undefined, () => 0.5)?.id).toBe('a')
  expect(pick(IDLE, {}, undefined, undefined, () => 0.99)?.id).toBe('b')
})
test('rubbish that was kept is no choice', () => {
  expect(chosenFrom(null)).toEqual({})
  expect(chosenFrom([true])).toEqual({})
  expect(chosenFrom({ 'spent/bar': true, x: 'yes', 'later/thing': false })).toEqual({ 'spent/bar': true, 'later/thing': false })
})

/** The same kinds as a later version may have them, with one more. */
const later = (kind: Kind): Kind => ({ ...kind, turns: [...kind.turns, { id: 'new', name: 'New' }] })
test('something new is there for everyone, but not for whoever wanted only one of them, or none', () => {
  const ticked = (kind: Kind, chosen: Parameters<typeof tickedOf>[1]): string[] => tickedOf(later(kind), chosen).map(({ id }) => id)
  expect(ticked(NAP, {})).toEqual(['slump', 'nightcap', 'new'])
  expect(ticked(NAP, tick(NAP, slump, {}))).toEqual(['nightcap', 'new'])
  expect(ticked(NAP, tickOnly(NAP, slump, {}))).toEqual(['slump'])
  expect(ticked(IDLE, tickNone(IDLE, {}))).toEqual([])
  // More of them ticked by hand after that are still only those.
  expect(ticked(NAP, tick(NAP, nightcap, tickOnly(NAP, bar, {})))).toEqual(['nightcap', 'bar'])
})
test('a kind can be put back as it came, by itself or one tick after another, and the others stay as they are', () => {
  const both = tickOnly(IDLE, IDLE.turns[0] as Kind['turns'][0], tickOnly(NAP, bar, { 'later/thing': false }))
  expect(asItCame(NAP, both)).toEqual({ 'later/thing': false, 'idle/*': false, 'idle/a': true })
  const back = [slump, nightcap, bar].reduce((all, turn) => tick(NAP, turn, all), tickOnly(NAP, bar, {}))
  expect(back).toEqual({})
  // One of these has to stay, so there is no having none.
  expect(tickNone(NAP, {})).toEqual({})
})
test('if two sessions each unticked the other’s last, he does the first there is, and that is what is ticked', () => {
  const neither = { 'spent/slump': false, 'spent/nightcap': false }
  expect([tickedOf(NAP, neither).map(({ id }) => id), pick(NAP, neither)?.id]).toEqual([['slump'], 'slump'])
  expect(tickedOf(NAP, tick(NAP, slump, neither)).map(({ id }) => id)).toEqual(['slump'])
})
test('a rare one stays as rare whichever was the last', () => {
  const kind: Kind = { id: 'k', title: '', when: '', turns: [{ id: 'a', name: '' }, { id: 'b', name: '' }, { id: 'c', name: '' }, { id: 'x', name: '', share: 0.5 }, { id: 'y', name: '', share: 0.5 }] }
  const many = 4000
  for (const last of [undefined, 'a', 'x']) {
    const rare = Array.from({ length: many }, (_, i) => pick(kind, {}, last, undefined, () => (i + 0.5) / many)?.id ?? '').filter(id => id === 'x' || id === 'y')
    expect([last, rare.length]).toEqual([last, many / 4])
    expect([last, rare.includes('x')]).toEqual([last, last !== 'x'])
  }
})
