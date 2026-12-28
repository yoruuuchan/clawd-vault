import { expect } from 'claude-code/testing'

import type { Look } from '../types'
import { ACCESSORIES, CLOTHES, HATS } from './costumes'
import { CREWS } from './crews'
import { fliesFor, landsAt, thrownFrom } from './mail'
import type { Show } from './mail'
import { test } from './patient'
import { CLAY, fitting, GOLD, GRAY, INK, INSET, MOST_PARTS } from './pixels'
import { computerAt, COMPUTERS, frame, HEIGHT, HELPER_WIDTH, MOST_HELPERS, WIDTH } from './scenes'
import type { Helper, Part } from './scenes'

const SLOTS = { hat: [...Object.keys(HATS), 'santa'], clothes: [...Object.keys(CLOTHES), 'suit'], accessory: Object.keys(ACCESSORIES) }
const ITEMS: readonly (readonly [string, Look])[] = Object.entries(SLOTS).flatMap(([slot, keys]) => keys.map(key => [`${slot} ${key}`, { [slot]: key }] as const))
const CREW_LOOKS = Object.entries(CREWS).flatMap(([key, { minis }]) => minis.map((look, i) => [`${key} ${i + 1}`, look] as const))
const ALL = [...ITEMS, ...CREW_LOOKS]
const FIVE = [0, 1, 2, 3, 4]

/** Everything a mini does: it types, hops, gives up, reads a message, sees him, blinks, walks, and comes up or goes down. */
const UP: readonly Partial<Helper>[] = [
  ...[0, 1, 2, 3, 20].map(age => ({ age })),
  ...Array.from({ length: 14 }, (_, leaving) => ({ leaving })),
  ...[0, 1, 4, 6, 9, 12, 15, 17, 20, 25].map(leaving => ({ leaving, cut: 'failed' as const })),
  ...[0, 1, 3, 7.5, 10, 12].map(t => ({ reads: { how: 'page' as const, age: t, t } })),
  ...[1, 7, 13].map(t => ({ reads: { how: 'face' as const, age: t, t } })),
  { stride: 1, isBlinking: true },
]
const DOES = [...UP, ...[0.5, 3, 7.5, 12, 15.5].map(drop => ({ drop }))]
/** All that one mini is drawn with, without him. */
const HIS = frame('idle', 0, 0).length
const mini = (look: Look | undefined, does: Partial<Helper>): Part[] =>
  frame('idle', 0, 0, undefined, { helpers: [{ id: 0, age: 0, place: 0, ...(look !== undefined && { wears: look }), ...does }], room: 1 }).slice(0, -HIS)
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
const isSharp = (parts: readonly Part[]): boolean => parts.every(([x, y, w, h]) => [x, y, w, h].every(n => Number.isInteger(n * 2)) && w > 0 && h > 0)
const isIn = (parts: readonly Part[], right: number): boolean => parts.every(([x, y, w, h]) => x >= 0 && x + w <= right && y >= 0 && y + h <= HEIGHT)
const isBody = ([, , w, , color]: Part): boolean => w === 12 && color === CLAY
const lidOf = (parts: readonly Part[]): string | undefined => parts.find(([, , w, h]) => w === 16 && h === 13)?.[4]
/** The first number has the first of the colors, which only the hat of one with nothing on has of its own. */
const isOwnHat = ([x, , w, h, color]: Part): boolean => color === GOLD && h <= 2 && ((w === 4 && [5, 6].includes(x - INSET)) || (w === 8 && [3, 4].includes(x - INSET)))
/** What `parts` has that a mini with nothing on hasn't, or nothing at all if anything of that is missing. */
const added = (parts: readonly Part[], does: Partial<Helper>): Part[] | undefined => {
  const bare = mini(undefined, does).filter(part => !isOwnHat(part))
  let next = 0
  const rest = parts.filter(part => {
    const wanted = bare[next]
    const isIt = wanted !== undefined && (same(part, wanted) || (part[4] === GOLD && wanted[4] === GRAY && same(part.slice(0, 4), wanted.slice(0, 4))))
    if (isIt) next += 1
    return !isIt
  })

  return next === bare.length ? rest : undefined
}

test('crews only wear what there is, and no two of a crew are the same', () => {
  const keys = (look: Look): string[] => Object.entries(look).map(([slot, key]) => `${slot} ${key}`)
  const there = new Set(ITEMS.map(([name]) => name))
  for (const [key, { name, him, minis }] of Object.entries(CREWS)) {
    const everyone = [him, ...minis].map(keys)
    expect([key, name.length > 0, everyone.flat().filter(one => !there.has(one))]).toEqual([key, true, []])
    expect([key, new Set(everyone.map(look => look.sort().join())).size, everyone.every(look => look.length > 0)]).toEqual([key, 6, true])
  }
})

test('whatever a mini wears stays in its own space and sharp, whatever it does', () => {
  const wrong = ALL.flatMap(([name, look]) => DOES.filter(does => (parts => !isIn(parts, HELPER_WIDTH) || !isSharp(parts))(mini(look, does))).map(does => [name, does]))
  expect(wrong).toEqual([])
})

test('clothes are only added to a mini, which does everything as it did', () => {
  const wrong = ALL.flatMap(([name, look]) => DOES.filter(does => added(mini(look, does), does) === undefined).map(does => [name, does]))
  expect(wrong).toEqual([])
  expect(ALL.filter(([, look]) => added(mini(look, {}), {})?.length === 0)).toEqual([])
})

test('with nothing on it has its own hat, and dressed its laptop has the color of its bar instead', () => {
  for (const does of DOES) expect(same(mini({}, does), mini(undefined, does))).toBe(true)
  // Nor does a thing count that isn't there, or no longer.
  expect(same(mini({ hat: 'gone', clothes: 'toString' }, {}), mini(undefined, {}))).toBe(true)
  expect(mini(undefined, {}).filter(isOwnHat).length).toBe(2)
  expect([undefined, {}, { hat: 'top' }, { accessory: 'scarf' }].map(look => lidOf(mini(look, {})))).toEqual([GRAY, GRAY, GOLD, GOLD])
  for (const { minis } of Object.values(CREWS)) {
    const parts = frame('team', 30, 2, undefined, { helpers: FIVE.map(id => ({ id, age: 400, place: id, wears: minis[id] ?? {} })), room: MOST_HELPERS })
    const lids = parts.filter(([, , w, h]) => w === 16 && h === 13).map(([, , , , color]) => color)
    const bars = parts.filter(([x, , w, h]) => x > MOST_HELPERS * HELPER_WIDTH + 48 && w === 3 && h === 2).map(([, , , , color]) => color)
    expect([new Set(lids).size, lids]).toEqual([MOST_HELPERS, bars])
  }
})

test('what is on its head, its face and its body goes with it, and never jumps against it', () => {
  const wrong: unknown[] = []
  for (const [name, look] of ITEMS) {
    /** What it wears, dot by dot and by where that is on its body. Clothes are longer the higher it is, and sleeves go with its arms. */
    const [from, to, low] = look.clothes === undefined ? [-20, 40, 40] : [1, 11, 7]
    const worn = (does: Partial<Helper>): string[] => {
      const parts = mini(look, does)
      const [left = 0, top = 0] = parts.find(isBody) ?? []
      const dots = new Map<string, string>()
      for (const [x, y, w, h, color] of added(parts, does) ?? []) {
        for (let i = Math.max(from, x - left); i < Math.min(to, x - left + w); i += 0.5) for (let j = y - top; j < Math.min(low, y - top + h); j += 0.5) dots.set(`${i} ${j}`, color)
      }
      return [...dots].map(([at, color]) => `${at} ${color}`).sort()
    }
    // Its eyes, and with them what is on its face, look at its laptop or straight out.
    const [away, out] = [worn({}), worn({ leaving: 20, cut: 'failed' })]
    if (away.length === 0) wrong.push([name, 'nothing'])
    for (const does of UP) if (!('reads' in does) && ![away, out].some(one => same(one, worn(does)))) wrong.push([name, does])
  }
  expect(wrong).toEqual([])
})

test('its clothes go all the way down, and a sleeve up its raised arm, whatever it does', () => {
  const wrong: unknown[] = []
  const at = (parts: readonly Part[], x: number, y: number): string | undefined => parts.findLast(([a, b, w, h]) => x >= a && x < a + w && y >= b && y < b + h)?.[4]
  // Not everything has sleeves, a ring is only around its middle, and an apron is open at the sides.
  for (const key of SLOTS.clothes.filter(one => one !== 'ring' && one !== 'apron')) {
    const isSleeved = at(mini({ clothes: key }, {}), INSET + 0.75, 41.5) !== CLAY
    for (const does of UP) {
      const parts = mini({ clothes: key }, does)
      const [left = 0, top = 0, wide = 0, high = 0] = parts.find(isBody) ?? []
      if ([0.5, 5.5, 11.5].some(x => at(parts, left + x, top + high - 1) === CLAY)) wrong.push([key, does, 'too short'])
      const hop = does.leaving !== undefined && does.cut === undefined
      if (isSleeved && (hop || (does.cut !== undefined && does.leaving === 15))) for (const x of [left - 0.5, left + wide]) for (let y = top + 4; y < top + 5; y += 0.5) if ([undefined, CLAY].includes(at(parts, x, y))) wrong.push([key, does, 'its arm comes off'])
    }
  }
  expect(wrong).toEqual([])
})

test('a crew stays inside its space on his screen as well, in a call and in a narrow window', () => {
  const wrong: unknown[] = []
  for (const [key, { minis: looks }] of Object.entries(CREWS)) {
    for (let computer = 0; computer < COMPUTERS; computer++) {
      for (const id of FIVE) {
        for (const t of [0.5, 2, 7, 11, 14]) {
          const show: Show = { way: 'call', isGetting: false, age: t, t, over: 1, to: id, isSeen: false, ...(t < 7 && { was: (id + 1) % 5 }) }
          const parts = frame('reply', 30, computer, { act: 'reply', t: 30 }, { helpers: FIVE.map(one => ({ id: one, age: 40, place: one, wears: looks[one] ?? {} })), room: 0 }, 0, undefined, false, { show })
          if (!isIn(parts, WIDTH) || !isSharp(parts)) wrong.push([key, computer, id, t])
        }
        const helpers = [id, id + 1].map((one, place) => ({ id: one, age: 40 + id * 7, place, wears: looks[one % 5] ?? {} }))
        if (!isIn(frame('team', 30, computer, undefined, { helpers, room: 0 }), WIDTH)) wrong.push([key, computer, id])
      }
    }
  }
  expect(wrong).toEqual([])
})

test('a crew at work is little enough to draw, and stays inside its space', () => {
  for (const [key, { minis: looks }] of Object.entries(CREWS)) {
    const helpers = FIVE.map(id => ({ id, age: 40, place: id, wears: looks[id] ?? {} }))
    const parts = frame('team', 30, 2, undefined, { helpers, room: MOST_HELPERS })
    expect([key, isIn(parts, MOST_HELPERS * HELPER_WIDTH + WIDTH), parts.length < 500, JSON.stringify(parts).length < 20000]).toEqual([key, true, true, true])
  }
})

test('a paper plane flies over whatever they wear', () => {
  /** How high up anything of any mini comes, in each half of a pixel across it. Its laptop is where the plane lands. */
  const heights = Array<number>(HELPER_WIDTH * 2).fill(HEIGHT)
  for (const [, look] of ALL) {
    for (const [x, y, w] of added(mini(look, {}), {}) ?? []) for (let i = x * 2; i < (x + w) * 2; i++) heights[i] = Math.min(heights[i] ?? HEIGHT, y)
  }
  expect(Math.min(...heights) > 30).toBe(true)
  const crew = { helpers: FIVE.map(id => ({ id, age: 40, place: id })), room: MOST_HELPERS }
  const wrong: unknown[] = []
  for (let computer = 0; computer < COMPUTERS; computer++) {
    const bare = frame('idle', 0, computer, undefined, crew).length
    for (const to of FIVE) {
      const one = { to, flies: fliesFor(to), from: thrownFrom(computerAt(computer).place, false), isDiving: false }
      for (let t = 0; t <= landsAt({ ...one, t }); t += 0.5) {
        for (const [x, y, w, h] of frame('idle', 0, computer, undefined, crew, 0, undefined, false, { planes: [{ ...one, t }] }).slice(bare)) {
          for (let i = x * 2; i < Math.min(x + w, MOST_HELPERS * HELPER_WIDTH) * 2; i++) if (y + h > (heights[i % heights.length] ?? 0)) wrong.push([computer, to, t])
        }
      }
    }
  }
  expect(wrong).toEqual([])
})

test('of a picture there is too much of, first what is hidden goes, then the smallest pieces, and the rest stays in order', () => {
  const small = Array.from({ length: MOST_PARTS }, (_, i): Part => [i % 90, Math.floor(i / 90), 1, 1, `#${String(i).padStart(6, '0')}`])
  expect(fitting(small)).toBe(small)
  // One is under another, a second only half, and neither is told apart by its size.
  const [under, half]: [Part, Part] = [[0, 20, 1, 1, CLAY], [1.5, 20, 1, 1, CLAY]]
  const over: Part = [0, 20, 2, 1, GRAY]
  expect(fitting([under, half, over, ...small.slice(2)])).toEqual([half, over, ...small.slice(2)])
  const dots = [0, 1, 2].map((i): Part => [i, 30, 0.5, 0.5, GOLD])
  expect(fitting([...small.slice(0, 5), ...dots, ...small.slice(5)])).toEqual(small)

  // In the finest of clothes, with tiny ones and a plane about, it still is one the app takes, and nobody's face is gone.
  const wears = { hat: 'ball', clothes: 'lab', accessory: 'glasses' }
  const crew = { helpers: FIVE.map(id => ({ id, age: 40, place: id, wears })), room: MOST_HELPERS, tiny: FIVE.flatMap(of => [0, 1].map(seat => ({ id: 10 + of * 2 + seat, of, age: 40, seat }))) }
  for (let computer = 0; computer < COMPUTERS; computer++) {
    const all = frame('think', 30, computer, { act: 'command', t: 60 }, crew, 0, undefined, false, { outfit: wears })
    const kept = fitting(all)
    const eyes = (parts: readonly Part[]): number => parts.filter(([, , w, h, color]) => color === INK && w * h >= 1.5).length
    expect([all.length > MOST_PARTS, kept.length <= MOST_PARTS, eyes(kept)]).toEqual([true, true, eyes(all)])
  }
})
