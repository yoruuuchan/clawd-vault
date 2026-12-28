import { expect } from 'claude-code/testing'

import type { Doing, Look as Outfit } from '../types'
import { greet, press, step, typing } from './clicks'
import { smallYearBand, yearBand, yearFor } from './costumes'
import { CREWS } from './crews'
import { IDLES } from './idles'
import { begin, betweenOf, dropOf, hear, idleOf, move, tick, timeOf } from './motion'
import type { Live } from './motion'
import { test } from './patient'
import { deliver } from './post'
import { frame, HEIGHT, HELPER_WIDTH, PER_COLUMN, PER_ROW, WIDTH } from './scenes'
import type { Part, Scene } from './scenes'
import { SILLIES } from './thoughts'
import { everyoneFrom, THERE_IS } from './wardrobe'

const [CLAY, INK, PALE, PAPER, LINE, RED, GOLD] = ['#d97757', '#1f1e1d', '#c9d6ce', '#f4f1ea', '#9aa8a0', '#c8323c', '#f2bd4b'] as const
const COLLAR = 10

// Whatever there is to wear is right on him wherever he is, and whatever he is doing. Each of these runs over all of it.

const outfitFrom = (him: object): Outfit => everyoneFrom({ him }).him
const only = (slot: string, name: string): Outfit => outfitFrom({ [slot]: name })
type Wears = readonly [name: string, outfit: Outfit]
const SLOTS: [string, readonly string[]][] = Object.entries(THERE_IS)
const [HATS, CLOTHES, ACCESSORIES] = (['hat', 'clothes', 'accessory'] as const).map(slot => THERE_IS[slot].map((name): Wears => [name, only(slot, name)])) as [Wears[], Wears[], Wears[]]
/** Every single thing, then as many as it takes to have had everything on with something in every slot, and him in every crew. */
const ONES = SLOTS.flatMap(([slot, names]) => names.map((name): Wears => [`${slot} ${name}`, only(slot, name)]))
const MIXED = Array.from({ length: Math.max(...SLOTS.map(([, names]) => names.length)) }, (_, i): Wears => {
  const picked = SLOTS.map(([slot, names]) => [slot, names[i % names.length]] as const)
  return [picked.map(([, name]) => name).join(' and '), outfitFrom(Object.fromEntries(picked))]
})
const ALL: readonly Wears[] = [...ONES, ...MIXED, ...Object.entries(CREWS).map(([name, { him }]): Wears => [`crew ${name}`, him])]
/**
 * There is too much to wear to have it all on in every story, so each story gets one in so many, and the next story the
 * next: everything is worn, and every story has something of everything. With each `TURN` from 0 up to `SHARE` in its place
 * it has all been on in all of them, which takes some minutes.
 */
const SHARE = 32
const TURN = 0
const shared = <T,>(all: readonly T[], story: number, share = SHARE): T[] => all.filter((_, i) => (i + story + TURN) % share === 0)

// ---- Played by hand, the way `clawd.tsx` does it ----

/** A story: how it starts, what comes when, and when he is clicked. */
type Story = { from?: Partial<Doing>; news?: [number, Partial<Doing>][]; click?: number; room?: number; frames: number; idle?: number; free?: number; set?: Partial<Live>; wears?: Outfit }
/** The same moment of a story in anything, or with nothing on. */
type Moment = (outfit?: Outfit) => Part[]
const play = ({ from = {}, news = [], click, room = 0, frames, idle, free = 0, set = {}, wears }: Story, see: (at: Moment, live: Live, i: number) => void): void => {
  let doing: Doing = { act: 'idle', task: 'code', computer: 0, helpers: [], born: 9, ...from }
  const live = Object.assign(begin(doing), set)
  live.untilIdle = Number.POSITIVE_INFINITY
  if (idle !== undefined) live.idle = { which: idle, t: 0, free }
  const at: Moment = outfit => {
    const helpers = typing(live)
    greet(live, false)
    return frame(live.scene, timeOf(live), live.computer, live.shown, { helpers, room }, dropOf(live), idleOf(live), false, { ...betweenOf(live), outfit })
  }
  for (let i = 0; i < frames; i++) {
    news.filter(([when]) => when === i).forEach(([, what]) => hear(live, (doing = { ...doing, ...what })))
    if (i % 3 === 0) tick(live, false)
    deliver(live, room, false)
    move(live, room, false)
    step(live, false)
    if (i === click) press(live, room, { type: 'down', button: 'left', x: 0, y: 0, fine: { x: (room * HELPER_WIDTH + 28) / PER_COLUMN, y: 38 / PER_ROW } } as never, () => at(wears))
    see(at, live, i)
  }
}
const COMPUTERS = [0, 1, 2, 3, 4]
/** Every scene and everything that can come up in one, at every computer. */
const STORIES: [string, Story][] = [
  ...COMPUTERS.flatMap(computer => [
    ...(['command', 'stuck', 'think'] as const).map((act): [string, Story] => [`${act} at ${computer}`, { from: { act, computer }, frames: act === 'stuck' ? 220 : 70 }]),
    ...[0, 1].flatMap(turn => [
      ...(['in', 'out'] as const).map((way): [string, Story] => [`a letter ${way} at ${computer}`, { from: { act: 'code', computer, mail: [{ id: 2 + turn, way: 'out' }] }, news: [[20, { mail: [{ id: 9, way }] }]], frames: 130 }]),
      [`a ${turn === 0 ? 'plane' : 'call'} at ${computer}`, { from: { act: 'code', computer, helpers: [0], mail: [{ id: 2 + turn, way: 'out' }] }, news: [[20, { mail: [{ id: 9, way: 'out', to: 0 }] }]], room: 1, frames: 90 }] as [string, Story],
    ]),
  ]),
  ['a message comes in, and it is done', { news: [[3, { act: 'ponder' }], [50, { act: 'reply', computer: 3 }], [120, { act: 'done' }], [260, { act: 'idle' }]], frames: 300 }],
  ['he goes to another computer', { from: { act: 'read', computer: 1 }, news: [[4, { act: 'web', computer: 4 }], [70, { act: 'reply', computer: 2 }]], frames: 130 }],
  ['an agent fails', { from: { act: 'reply', computer: 2, helpers: [0, 1] }, news: [[10, { helpers: [0], cut: [{ id: 1, how: 'failed' }] }]], room: 2, frames: 100 }],
  ['he is clicked', { click: 3, frames: 70 }],
  ['he is clicked at work', { from: { act: 'reply', computer: 4 }, click: 20, frames: 70 }],
  ['asleep', { set: { scene: 'sleep', wanted: 'sleep', since: 60, aloft: 6 }, frames: 100 }],
  ['compacting', { from: { act: 'compact' }, frames: 280 }],
  ['a laptop comes up under him, and goes', { news: [[5, { act: 'compact' }], [150, { act: 'idle', isCompacted: true }]], frames: 330 }],
  ['out of usage, and back', { news: [[5, { act: 'spent' }], [90, { act: 'idle' }]], frames: 140 }],
  ['a command still runs', { from: { shell: 'running' }, frames: 40 }],
  ...COMPUTERS.map((computer): [string, Story] => [`he won't do it at ${computer}`, { from: { act: 'reply', computer }, news: [[10, { act: 'pause', refusals: 1 }]], frames: 90 }]),
  ...SILLIES.flatMap(({ name, lasts, isAtDesk }, which) => {
    const silly = (act: 'think' | 'ponder', computer = 0): Story => ({ from: { act, computer, silly: which }, frames: lasts * 3 + 6, set: { silly: { which, t: 0 } } })
    return [...COMPUTERS.map((computer): [string, Story] => [`${name} at ${computer}`, silly('think', computer)]), ...(isAtDesk === true ? [] : [[`${name} on his feet`, silly('ponder')] as [string, Story]])]
  }),
  ["he won't do it on his feet", { from: { act: 'ponder' }, news: [[30, { act: 'idle', refusals: 1 }]], frames: 100 }],
]
const PASTIMES = IDLES.map(({ name, lasts }, idle): [string, Story] => [name, { idle, frames: lasts * 3 }])
/** In these there is something in front of him, whatever he has on. */
const IN_FRONT = ['Hums a tune', 'Has a coffee', 'Sneezes', 'Sweeps up', 'Moonwalks']
/** What is there with him goes by what he has on: headphones, a fedora, or what comes down on him, and how far he ducks. */
const GOES_BY_IT = ['Listens to music', 'Meets a butterfly', 'Catches a leaf on his head', 'Hides, then peeks', 'Blows a bubble', 'Moonwalks', ...[...COMPUTERS.map(computer => `at ${computer}`), 'on his feet'].map(where => `Gets rained on ${where}`)]

// ---- What there is to see ----

// There are millions of parts to look at, and taking one apart by name is slow where these run. So the busiest of these go by its places: x, y, width, height, color.

const isBody = (part: Part): boolean => part[2] === 24 && part[4] === CLAY
const bodyOf = (parts: readonly Part[]): Part | undefined => parts.findLast(isBody)
const isArm = (part: Part): boolean => part[2] === 5 && part[3] === 4 && part[4] === CLAY
const isSame = (a: Part, b: Part | undefined): boolean => b !== undefined && a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3] && a[4] === b[4]
const areSame = (some: readonly Part[], others: readonly Part[]): boolean => some.length === others.length && some.every((part, i) => isSame(part, others[i]))
/** The color of the last of them at a place, up to a certain one. */
const colorAt = (parts: readonly Part[], x: number, y: number, before = parts.length): string | undefined => {
  for (let i = before - 1; i >= 0; i--) {
    const part = parts[i]
    if (part !== undefined && x >= part[0] && x < part[0] + part[2] && y >= part[1] && y < part[1] + part[3]) return part[4]
  }
  return undefined
}
/** What stands on his arm and goes with it, and the colors of its lower end. */
const ON_HIS_ARM: Readonly<Record<string, readonly string[]>> = { bird: ['#6aabf1', LINE], sparkler: ['#7f958a'], teddy: ['#8f5d3b'] }
/** The dots under a thought make way for a hat, his eyes stay out of a hood, and his mouth is above a collar. */
const isDot = (part: Part): boolean => part[4] === PALE && part[2] === part[3] && part[2] <= 3
const isEye = (part: Part): boolean => part[4] === INK && (part[2] === 2 || part[2] === 4) && part[3] <= 4
const makesWay = (part: Part): boolean => isDot(part) || isEye(part) || (part[4] === INK && part[2] === part[3])
/** The pieces of his sleeves, which go with his arms. */
const sleevesIn = (parts: readonly Part[]): Part[] =>
  parts.flatMap((arm, i) => {
    if (!isArm(arm)) return []
    const end = parts.findIndex(([x, y, w, , color], n) => n > i && (color === CLAY || x < arm[0] || x + w > arm[0] + arm[2] || y < arm[1]))
    return parts.slice(i + 1, end)
  })
const overlaps = (a: Part, b: Part, by = 0): boolean => a[0] < b[0] + b[2] - by && a[0] + a[2] > b[0] + by && a[1] < b[1] + b[3] - by && a[1] + a[3] > b[1] + by
/** What he wears, out of all that is drawn: the rest is what there is without it, in the same order. */
const wornIn = (dressed: readonly Part[], bare: readonly Part[]): { worn: Part[]; isAllThere: boolean } => {
  const rest = bare.filter(part => !makesWay(part))
  const worn: Part[] = []
  let i = 0
  dressed.forEach(part => void (makesWay(part) || (isSame(part, rest[i]) ? i++ : worn.push(part))))
  return { worn, isAllThere: i === rest.length }
}
/** One picture, and one of him just standing there. */
const still = (scene: Scene, outfit: Outfit | undefined, { t = 0, computer = 0, cap = 0 } = {}): Part[] => frame(scene, t, computer, { act: 'code', t: 60 }, undefined, 0, undefined, false, { outfit, cap, cocoa: 0 })
const standing = (outfit?: Outfit): Part[] => still('idle', outfit)
const mini = (wears: Outfit): Part[] => frame('idle', 0, 0, undefined, { helpers: [{ id: 0, age: 0, place: 0, wears }], room: 1 })
const passing = (name: string, t: number, outfit: Outfit): Part[] => frame('idle', 0, 0, undefined, undefined, 0, { which: IDLES.findIndex(one => one.name === name), t }, false, { outfit, cap: 0 })
/** What something is made of on a head whose top left is at 0, as he stands there, looking straight ahead. */
const piecesOf = (outfit: Outfit): Part[] => {
  const bare = standing()
  const [left = 0, top = 0] = bodyOf(bare) ?? []
  let i = 0
  return standing(outfit).filter(part => !isSame(part, bare[i]) || i++ < 0).map(([x, y, w, h, color]) => [x - left, y - top, w, h, color])
}
const topOf = (parts: readonly Part[]): number => parts.reduce((least, part) => Math.min(least, part[1]), Infinity)
const lowOf = (parts: readonly Part[]): number => parts.reduce((most, part) => Math.max(most, part[1] + part[3]), -Infinity)
const leftOf = (parts: readonly Part[]): number => parts.reduce((least, part) => Math.min(least, part[0]), Infinity)
const rightOf = (parts: readonly Part[]): number => parts.reduce((most, part) => Math.max(most, part[0] + part[2]), -Infinity)
/** What of him shows in the end, half a pixel at a time, as numbers of the parts, from `left` to `right` and `top` to `low`. */
const shows = (parts: readonly Part[], left: number, top: number, right: number, low: number): number[] => {
  const wide = (right - left) * 2
  const grid = Array<number>(wide * (low - top) * 2).fill(-1)
  parts.forEach((part, i) => {
    const from = Math.max(0, (part[0] - left) * 2)
    const to = Math.min(wide, (part[0] + part[2] - left) * 2)
    const until = Math.min(low - top, part[1] + part[3] - top) * 2
    if (from < to) for (let j = Math.max(0, (part[1] - top) * 2); j < until; j++) grid.fill(i, j * wide + from, j * wide + to)
  })
  return grid
}

test('every single thing shows on him and on a mini, and nothing reaches more than ten pixels over his head', () => {
  expect(SLOTS.filter(([, names]) => names.length === 0)).toEqual([])
  expect(ALL.filter(([, outfit]) => Object.keys(outfit).length === 0)).toEqual([])
  expect(ONES.filter(([, outfit]) => piecesOf(outfit).length === 0).map(([name]) => name)).toEqual([])
  expect(ONES.filter(([, outfit]) => mini(outfit).length <= mini({}).length - 2).map(([name]) => name)).toEqual([])
  expect(ALL.filter(([, outfit]) => topOf(piecesOf(outfit)) < -10.5).map(([name]) => name)).toEqual([])
})

test('his headband has the year on it, all through December the one that is coming, and there is room for any year', () => {
  const on = (month: number, day: number, hour = 0): number => yearFor(new Date(2026, month - 1, day, hour))
  expect([on(1, 1), on(7, 1), on(11, 30, 23), on(12, 1), on(12, 31, 23), yearFor(new Date(2027, 0, 1))]).toEqual([2026, 2026, 2026, 2027, 2027, 2027])
  const years = Array.from({ length: 80 }, (_, i) => 2020 + i)
  for (const [band, wide, high] of [[yearBand, 24, 10], [smallYearBand, 14, 6]] as const) {
    const all = years.map(band)
    expect(all.filter(rows => rows.length !== high || rows.some(row => row.length !== wide || !/^[.ok]+$/i.test(row)))).toEqual([])
    expect(new Set(all.map(rows => rows.join())).size).toBe(years.length)
  }
})

test('with nothing on, he is drawn as he always was', () => {
  const wrong: unknown[] = []
  for (const [name, story] of [...STORIES, ...PASTIMES]) play(story, (moment, _, i) => areSame(moment(), moment({})) || wrong.push([name, i]))
  expect(wrong).toEqual([])
})

/** What goes along with his eyes as he looks up. */
const ON_HIS_FACE = new Set(
  ACCESSORIES.filter(([, outfit]) => {
    const [ahead, up] = [wornIn(standing(outfit), standing()).worn, wornIn(passing('Scratches his head', 14, outfit), passing('Scratches his head', 14, {})).worn]
    return ahead.some((part, i) => !isSame(part, up[i]))
  }).map(([name]) => name),
)
/** Whether his eyes are on his face, or on a sheet, and not on what is around it. */
const hasClearEyes = (parts: readonly Part[], face: string): boolean => {
  const body = parts.findLastIndex(isBody)
  const left = parts[body]?.[0] ?? 0
  const top = parts[body]?.[1] ?? 0
  const isClear = (x: number, y: number, i: number): boolean => (color => color === face || color === CLAY || color === INK)(colorAt(parts, x, y, i))

  return (
    body < 0 ||
    parts.every((eye, i) => {
      // A frog has eyes too, further up.
      if (i < body || !isEye(eye) || eye[0] < left || eye[0] + eye[2] > left + 24 || eye[1] < top + 2 || eye[1] > top + 8) return true
      const right = eye[0] + eye[2] - 0.75
      const low = eye[1] + eye[3] - 1
      return isClear(eye[0] + 0.75, eye[1], i) && isClear(right, eye[1], i) && isClear(eye[0] + 0.75, low, i) && isClear(right, low, i)
    })
  )
}
/** What the next few tests look at, all of it found in one go: everything he can wear, in every frame of its stories. */
const KINDS = ['changed', 'blurred', 'sticksOut', 'overHelpers', 'jumps', 'slipsOff', 'hidesEyes', 'floats'] as const
type Found = Record<(typeof KINDS)[number], Set<string>>
let found: Found | undefined
const look = (): Found => {
  if (found !== undefined) return found
  found = Object.fromEntries(KINDS.map(kind => [kind, new Set<string>()])) as Found
  const { changed, blurred, sticksOut, overHelpers, jumps, slipsOff, hidesEyes, floats } = found
  /** How far each accessory goes past his sides as he stands there. */
  const past = new Map(ACCESSORIES.map(([name, outfit]) => [name, [Math.max(0, -leftOf(piecesOf(outfit))), Math.max(0, rightOf(piecesOf(outfit)) - 24)] as const]))
  for (const [index, [name, story]] of [...STORIES, ...PASTIMES].entries()) {
    const his = (story.room ?? 0) * HELPER_WIDTH
    const was = new Map<string, number[]>()
    const wears = shared(ALL, index)
    let last: Part[] = []
    play(story, (moment, { swap, cap }) => {
      const bare = moment()
      // While nothing moves, nothing he wears does.
      if (areSame(bare, last)) return
      last = bare
      const body = bodyOf(bare)
      for (const { 0: what, 1: outfit } of wears) {
        const parts = moment(outfit)
        const say = `${what}: ${name}`
        if (parts.some(part => part[0] < 0 || part[1] < 0 || part[2] <= 0 || part[3] <= 0 || part[0] + part[2] > his + WIDTH || part[1] + part[3] > HEIGHT)) sticksOut.add(say)
        // Glasses are around them, and a beard comes up between them.
        if (!ON_HIS_FACE.has(outfit.accessory ?? '') && outfit.accessory !== 'beard' && !hasClearEyes(parts, outfit.clothes === 'ghost' ? PAPER : CLAY)) hidesEyes.add(say)
        // With the nightcap from his wardrobe on he puts on no other, which has a test of its own.
        if (GOES_BY_IT.includes(name) || (cap > 0 && outfit.hat === 'nightcap')) continue
        const { worn, isAllThere } = wornIn(parts, bare)
        if (!isAllThere) changed.add(say)
        if (worn.some(part => part[0] < his)) overHelpers.add(say)
        if (worn.some(part => (part[0] * 2) % 1 !== 0 || (part[1] * 2) % 1 !== 0 || (part[2] * 2) % 1 !== 0 || (part[3] * 2) % 1 !== 0)) blurred.add(say)
        if (body === undefined) continue
        const { accessory } = outfit
        if (accessory !== undefined && outfit.hat === undefined && outfit.clothes === undefined) {
          const [before = 0, after = 0] = past.get(accessory) ?? []
          if (leftOf(worn) < body[0] - before || rightOf(worn) > body[0] + 24 + after) slipsOff.add(say)
        }
        const feetOf = ON_HIS_ARM[accessory ?? '']
        // It always stands on something: his arm, or his laptop.
        if (feetOf !== undefined && swap === undefined) {
          const feet = lowOf(worn.filter(([x, , , , color]) => x < body[0] && feetOf.includes(color)))
          if (outfit.clothes === undefined && !bare.some(([x, y, w]) => Math.abs(y - feet) <= 0.5 && x < body[0] - 1 && x + w > body[0] - 3)) floats.add(say)
        }
        // Sleeves and what stands on his arm go with his arms, and what is on his face with his eyes. Behind the message box, and as his nightcap comes, there is less and less of the rest.
        if (Object.keys(outfit).length > 1 || feetOf !== undefined || ON_HIS_FACE.has(accessory ?? '')) continue
        const sleeves = sleevesIn(parts)
        const rest = worn.filter(part => !sleeves.includes(part))
        // As he falls over, the bottom of his clothes goes out of sight as well.
        const isDown = name === 'Trips over nothing' && body[1] > 32
        const isWhole = swap === undefined && cap === 0 && name !== 'Turns round' && !isDown && rest.length > 0
        if (!isWhole) {
          was.delete(what)
          continue
        }
        const now = [leftOf(rest) - body[0], rightOf(rest) - body[0], (outfit.hat === undefined ? topOf(rest) : lowOf(rest)) - body[1]]
        const then = was.get(what)
        if (then !== undefined && now.some((n, i) => Math.abs(n - (then[i] ?? n)) > 1)) jumps.add(`${say} ${then} ${now}`)
        was.set(what, now)
      }
    })
  }
  return found
}
const none = (kind: (typeof KINDS)[number]) => (): void => expect([...look()[kind]]).toEqual([])

test('what he wears only goes over him: everything else is drawn as it is without, in the same order', none('changed'))
test('nothing he wears sticks out of his own space', none('sticksOut'))
test('nor over his helpers', none('overHelpers'))
test('and it is as sharp as he is', none('blurred'))
test('what he wears moves with him, and never jumps from one frame to the next', none('jumps'))
test('an accessory stays on him: it goes no further past his sides than when he just stands there', none('slipsOff'))
test('his eyes stay on his face, clear of a hood, a brim and a collar', none('hidesEyes'))
test('a bird, a sparkler and a teddy always stand on his arm or his laptop', none('floats'))

test('nothing is drawn over a hat while he thinks or passes the time, and nothing of it is missing', () => {
  const wrong = new Set<string>()
  const stories = [...STORIES.filter(([name]) => name.startsWith('think')), ['ponder', { from: { act: 'ponder' }, frames: 60 }] as [string, Story], ...PASTIMES]
  // On his way home from a trip he whistles right beside a ribbon, so that has every hat on, also with somewhere to go.
  const TRIP = 'Trips over nothing'
  stories.push(...PASTIMES.filter(([name]) => name === TRIP).map(([name, story]): [string, Story] => [name, { ...story, room: 5, free: 5 * HELPER_WIDTH }]))
  for (const [index, [name, story]] of stories.entries()) {
    const worn = shared(HATS, index, name === TRIP ? 1 : 12).map(([hat, outfit]) => ({ hat, outfit, pieces: piecesOf(outfit) }))
    play(story, (moment, { idle }) => {
      // A leaf and a butterfly come past it on their way, but lie on top of it. From behind some of them are another picture.
      const t = idle?.t ?? 0
      if (((name.startsWith('Catches') || name.startsWith('Meets')) && (t < 36 || t >= 52)) || (name === 'Turns round' && t > 6 && t < 48)) return
      for (const { hat, outfit, pieces } of worn) {
        const parts = moment(outfit)
        const [left = 0, top = 0] = bodyOf(parts) ?? []
        if (bodyOf(parts) === undefined || top + lowOf(pieces) >= HEIGHT) continue
        const its = pieces.map(([x, y, w, h, color]): Part => [x + left, y + top, w, h, color])
        const at = parts.findLastIndex((_, i) => its.every((piece, n) => isSame(piece, parts[i + n])))
        // What he holds or gives off is in front of him.
        const after = IN_FRONT.includes(name) ? [] : parts.slice(at + its.length)
        if (at < 0 || after.some(part => its.some(piece => overlaps(part, piece, 0.5)))) wrong.add(`${hat}: ${name}`)
      }
    })
  }
  expect([...wrong]).toEqual([])
})

test('his thought rises past whatever is on his head: both its dots show', () => {
  const wrong: unknown[] = []
  for (const [what, outfit] of ALL) {
    for (const computer of [...COMPUTERS, -1]) {
      const parts = still(computer < 0 ? 'ponder' : 'think', outfit, { computer: Math.max(0, computer) })
      const [, top = 0] = bodyOf(parts) ?? []
      const dots = parts.filter(part => isDot(part) && part[1] < top)
      const isClear = dots.every(([x, y, w, h]) => [0, w - 0.5].every(dx => [0, h - 0.5].every(dy => colorAt(parts, x + dx, y + dy) === PALE)))
      const others = parts.filter(part => !isDot(part) && part[4] !== PALE)
      const isOver = dots.some(dot => others.some(part => overlaps(dot, part, 0.5)))
      if (dots.length !== 2 || !isClear || isOver) wrong.push([what, computer, dots.length])
    }
  }
  expect(wrong).toEqual([])
})

test('right under the top of the screen a hat is squashed, not cut off', () => {
  const wrong = new Set<string>()
  const worn = HATS.map(([hat, outfit]) => ({ hat, outfit, whole: piecesOf(outfit) }))
  let last: Part[] = []
  play({ from: { act: 'compact' }, frames: 280 }, (moment, _, i) => {
    const bare = moment()
    if (areSame(bare, last)) return
    last = bare
    for (const { hat, outfit, whole } of shared(worn, i, 4)) {
      const parts = moment(outfit)
      const { worn: now } = wornIn(parts, bare)
      const tall = lowOf(now) - topOf(now)
      if (parts.length !== bare.length + whole.length || tall < Math.min(4, lowOf(whole) - topOf(whole)) - 1.5) wrong.add(`${hat} ${now.length} ${tall}`)
    }
  })
  expect([...wrong]).toEqual([])
})

test('his nightcap takes the place of any other hat, which goes bit by bit and is gone by the time it is on', () => {
  const wrong: unknown[] = []
  const high = new Map<string, readonly [number, number]>()
  play({ news: [[5, { act: 'spent' }], [90, { act: 'idle' }]], frames: 140 }, (moment, { cap }, i) => {
    const bare = moment()
    const [, top = 0] = bodyOf(bare) ?? []
    const brim = bare.find(([, , w, h]) => w === 26 && h === 3)
    // The one from his wardrobe stays where it is, which is for the next test.
    for (const [hat, outfit] of HATS.filter(([name]) => name !== 'nightcap')) {
      const { worn } = wornIn(moment(outfit), bare)
      const now = worn.length === 0 ? ([0, 0] as const) : ([Math.max(0, top - topOf(worn)), Math.max(0, lowOf(worn) - top)] as const)
      const then = high.get(hat)
      if (then !== undefined && now.some((n, side) => Math.abs(n - (then[side] ?? n)) > 2)) wrong.push([hat, i, 'jumps', then, now])
      high.set(hat, now)
      if (cap === 1 && worn.length > 0) wrong.push([hat, i, 'under his nightcap'])
      if (cap === 0 && worn.length === 0) wrong.push([hat, i, 'not there'])
      // On its way the nightcap is above it, and never through it.
      if (cap > 0 && worn.length > 0 && brim !== undefined && brim[1] + brim[3] > topOf(worn) + 1) wrong.push([hat, i, 'through his nightcap'])
    }
  })
  expect(wrong).toEqual([])
})

test('with the nightcap from his wardrobe on he never has two, and it stays put as he runs out of usage, dozes off and wakes', () => {
  const outfit = only('hat', 'nightcap')
  const its = piecesOf(outfit)
  const brim = its.find(([, , w, h, color]) => w === 26 && h === 3 && color === PAPER)
  const wrong: unknown[] = []
  const caps = new Set<number>()
  const see = (moment: Moment, { cap, swap, scene }: Live, i: number): void => {
    const parts = moment(outfit)
    const [left, top = 0] = bodyOf(parts) ?? []
    // Down behind the message box there is less of it.
    if (swap !== undefined || left === undefined) return
    caps.add(cap)
    const there = its.map(([x, y, w, h, color]): Part => [x + left, y + top, w, h, color])
    const isAllThere = there.every(piece => parts.some(part => isSame(part, piece)))
    const brims = parts.filter(([, , w, h, color]) => w === brim?.[2] && h === brim[3] && color === PAPER).length
    if (!isAllThere || brims !== 1) wrong.push([scene, i, cap, isAllThere, brims])
  }
  // Each goes on until he has done smiling at the click.
  play({ news: [[5, { act: 'spent' }], [90, { act: 'idle' }]], frames: 140 }, see)
  play({ from: { act: 'spent' }, click: 60, frames: 160, wears: outfit }, see)
  // Nor when his clock wakes him, and he has a stretch.
  play({ news: [[5, { act: 'spent', spent: { how: 'nightcap', isAtDesk: false, from: 0, until: 5000 } }], [180, { act: 'idle' }]], frames: 420, wears: outfit }, see)
  for (const cap of [0, 1]) play({ set: { scene: 'sleep', wanted: 'sleep', since: 60, aloft: 6, cap }, click: 60, frames: 160, wears: outfit }, see)
  expect([wrong, caps.size > 10, caps.has(0), caps.has(1)]).toEqual([[], true, true, true])
  // It is the very same one that he puts on by himself.
  const all = (parts: readonly Part[]): string => shows(parts, 0, 0, WIDTH, HEIGHT).map(i => parts[i]?.[4]).join()
  for (const scene of ['spent', 'sleep'] as const) expect([scene, all(still(scene, outfit, { t: 60, cap: 1 })) === all(still(scene, {}, { t: 60, cap: 1 }))]).toEqual([scene, true])
})

test('in the sleepover they wear one nightcap each at most, whichever way he sleeps out of usage, and at the bar', () => {
  const { sleepover } = CREWS
  if (sleepover === undefined) throw new Error('there are no pyjamas')
  const { him: outfit, minis } = sleepover
  const his = piecesOf(only('hat', 'nightcap'))
  const clock = { text: '16:05', gone: 0.5, up: 1 }
  const looks: [string, Part[]][] = [
    ...COMPUTERS.map((computer): [string, Part[]] => [`nap ${computer}`, frame('nap', 62, computer, undefined, undefined, 0, undefined, false, { outfit, clock })]),
    ...(['flop', 'spent', 'sleep', 'bar'] as const).map((scene): [string, Part[]] => [scene, frame(scene, 62, 0, undefined, undefined, 0, undefined, false, { outfit, clock, guests: [minis[0], minis[1]] })]),
  ]
  for (const [scene, parts] of looks) {
    const brims = parts.filter(([, , w, h, color]) => w === 26 && h === 3 && color === PAPER)
    const [left = 0, top = 0] = brims[0] ?? []
    // All of it is there, on his head.
    const isWhole = his.every(([x, y, w, h, color]) => parts.some(part => isSame(part, [left + 1 + x, top + 2 + y, w, h, color])))
    expect([scene, brims.length, isWhole]).toEqual([scene, 1, true])
    // And so are his pyjamas.
    expect([scene, parts.some(([, , w, , color]) => color === '#6aabf1' && w <= 5)]).toEqual([scene, true])
  }
})

test('something on his shoulder is in front of his hat, his nightcap and his headphones', () => {
  const wrong: unknown[] = []
  for (const name of ['pencil', ...Object.keys(ON_HIS_ARM)]) {
    const its = piecesOf(only('accessory', name))
    const looks: [string, (outfit: Outfit) => Part[]][] = [['standing', standing], ['asleep', outfit => still('sleep', outfit, { cap: 1 })], ['spent', outfit => still('spent', outfit, { cap: 1 })], ['music', outfit => passing('Listens to music', 30, outfit)]]
    for (const [hat] of HATS) {
      for (const [when, picture] of looks) {
        const parts = picture(outfitFrom({ hat, accessory: name }))
        const [left = 0, top = 0] = bodyOf(parts) ?? []
        const there = its.map(([x, y, w, h, color]): Part => [x + left, y + top, w, h, color])
        const at = parts.findLastIndex((_, i) => there.every((piece, n) => isSame(piece, parts[i + n])))
        if (at < 0 || parts.slice(at + its.length).some(part => there.some(piece => overlaps(part, piece)))) wrong.push([name, hat, when])
      }
    }
  }
  expect(wrong).toEqual([])
})

test('he puts on headphones unless there is something on his ears, and then only nods along', () => {
  const cups = (outfit: Outfit, t: number): number => passing('Listens to music', t, outfit).filter(([, , w, h, color]) => w === 4 && h === 6 && color === PALE).length
  const without = HATS.filter(([, outfit]) => cups(outfit, 30) === 0).map(([hat]) => hat)
  // The bobble of his nightcap hangs down beside one of them.
  expect(without.sort()).toEqual(['cow', 'frog', 'headphones', 'nightcap', 'sheep', 'space'])
  for (const hat of without) for (let t = 0; t < 84; t++) expect([hat, t, cups(only('hat', hat), t)]).toEqual([hat, t, 0])
  // They go over a hood or a sheet.
  expect(CLOTHES.filter(([, outfit]) => cups(outfit, 30) !== 2)).toEqual([])
})

/** The colors that are only ever on the front of something. */
const FRONTS: Readonly<Record<string, readonly string[]>> = {
  suit: [PAPER, RED], chef: ['#4d5162', PALE], sheriff: [GOLD], wizard: [GOLD, CLAY], space: [RED, GOLD], robe: [GOLD], gown: [GOLD], tuxedo: [PAPER, RED], waistcoat: ['#2f8560', GOLD], raincoat: ['#d9982b'], skeleton: [PAPER],
  santa: [GOLD], hoodie: [PAPER, '#6a48a3'], varsity: [PAPER, GOLD], heart: [RED], lab: ['#2f9c9c', RED], scrubs: ['#2f8560'], dungarees: [GOLD, '#6aabf1'], apron: ['#3f70b8'], football: [PAPER], glitter: [PAPER, RED], hero: ['#6aabf1', GOLD], snowman: ['#4d5162'], penguin: [PAPER], duckling: ['#efd291'], night: [PAPER], bear: ['#efd291'], dino: ['#c3dc35'],
}
test('from behind nothing shows of the front of his clothes, his accessories and his hat', () => {
  const wrong: unknown[] = []
  /** What shows between his arms, from the top of him down to his hem. */
  const behind = (outfit: Outfit, t: number, from: number): Set<string | undefined> => {
    const parts = passing('Turns round', t, outfit)
    const [left = 0, top = 0] = bodyOf(parts) ?? []
    return new Set(shows(parts, left + 0.5, top + from, left + 23.5, top + 15.5).map(i => parts[i]?.[4]))
  }
  for (const t of [9, 20, 33, 45]) {
    for (const [name, outfit] of CLOTHES) for (const color of FRONTS[name] ?? []) if (behind(outfit, t, COLLAR + 1).has(color) && !(name === 'wizard' && color === CLAY)) wrong.push([name, t, color])
    // A hood and a helmet are closed there.
    for (const [name, outfit] of ['penguin', 'duckling', 'bear', 'dino'].map(name => [name, only('clothes', name)] as const)) if (behind(outfit, t, 0).has(CLAY)) wrong.push([name, t, 'his face'])
    for (const name of ['space', 'frog']) {
      const parts = passing('Turns round', t, only('hat', name))
      const [left = 0, top = 0] = bodyOf(parts) ?? []
      if (shows(parts, left, top, left + 24, top + 8).some(i => parts[i]?.[4] === CLAY)) wrong.push([name, t, 'his face'])
    }
    for (const [name, outfit] of ACCESSORIES) {
      // The band of his eyepatch is as thin and dark as an eye that is shut.
      if (name === 'patch') continue
      const parts = passing('Turns round', t, outfit)
      const [left = 0] = bodyOf(parts) ?? []
      const { worn } = wornIn(parts, passing('Turns round', t, {}))
      // A band goes all the way round him, and wings and what stands on his arm are beside him: whatever else there was is on his front.
      const isBeside = ['pencil', 'wings', 'bat', ...Object.keys(ON_HIS_ARM)].includes(name)
      const goesRound = isBeside || ['surgical', 'scarf', 'bandana', 'bell'].includes(name)
      const [many, few] = [piecesOf(outfit).length, worn.length]
      if (goesRound ? few === 0 || (!isBeside && few >= many) : few > 0) wrong.push([name, t, few, many])
      if (goesRound && !isBeside && name !== 'scarf' && (leftOf(worn) < left || rightOf(worn) > left + 24)) wrong.push([name, t, 'beside him'])
    }
  }
  expect(wrong).toEqual([])
})

/** How different two colors look, as the eye has it: about 2 is only just to be seen, and 100 is black on white. */
const labOf = (color: string): readonly [number, number, number] => {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map(i => Number.parseInt(color.slice(i, i + 2), 16) / 255).map(c => (c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92))
  const [x = 0, y = 0, z = 0] = [(red * 0.4124 + green * 0.3576 + blue * 0.1805) / 0.95047, red * 0.2126 + green * 0.7152 + blue * 0.0722, (red * 0.0193 + green * 0.1192 + blue * 0.9505) / 1.08883].map(c => (c > 0.008856 ? Math.cbrt(c) : 7.787 * c + 16 / 116))
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}
const differences = new Map<string, number>()
const differs = (a: string, b: string): number => {
  const known = differences.get(a + b)
  if (known !== undefined) return known
  const other = labOf(b)
  const by = Math.hypot(...labOf(a).map((n, i) => n - (other[i] ?? 0)))
  differences.set(a + b, by)
  return by
}
test('an accessory stands out from whatever else he has on, and so does that of a mini', () => {
  const wrong: unknown[] = []
  type Look = readonly [slot: string, others: readonly Wears[], left: number, right: number, top: number, picture: (outfit: Outfit) => Part[]]
  const looks: Look[] = [['clothes', CLOTHES, 18, 54, 22, standing], ['hat', HATS, 18, 54, 22, standing], ['clothes', CLOTHES, 0, 20, 34, mini]]
  for (const [slot, others, left, right, top, look] of looks) {
    const wide = (right - left) * 2
    const picture = (outfit: Outfit): string[] => (parts => shows(parts, left, top, right, HEIGHT).map(i => parts[i]?.[4] ?? INK))(look(outfit))
    for (const [other, under] of others) {
      const without = picture(under)
      // His beard has the edge that everything white has.
      for (const [name] of ACCESSORIES.filter(([one]) => one !== 'beard')) {
        const parts = picture(outfitFrom({ [slot]: other, accessory: name }))
        let [edge, lost] = [0, 0]
        const beside = (i: number, next: number): void => {
          if (parts[next] !== without[next]) return
          edge++
          if (differs(parts[i] ?? INK, parts[next] ?? INK) < 15) lost++
        }
        for (let i = wide; i < parts.length - wide; i++) {
          if (parts[i] === without[i]) continue
          beside(i, i - 1)
          beside(i, i + 1)
          beside(i, i - wide)
          beside(i, i + wide)
        }
        if (lost > edge * 0.45) wrong.push([slot, other, name, Math.round((lost / edge) * 100)])
      }
    }
  }
  expect(wrong).toEqual([])
})

test('with something around his neck his clothes leave out a tie of their own', () => {
  const ties: Readonly<Record<string, string>> = { suit: RED, tuxedo: RED, waistcoat: '#2f8560' }
  for (const [name, color] of Object.entries(ties)) {
    const its = (accessory?: string): number => piecesOf(outfitFrom({ clothes: name, accessory })).filter(part => part[4] === color).length
    expect([name, its() > 0, its('monoclePlain') === its(), its('bowTie'), its('tie'), its('medal')]).toEqual([name, true, true, 0, 0, 0])
  }
})

test('when he yawns his mouth is open under his nose, above a collar, and never through what he has on', () => {
  const wrong: unknown[] = []
  for (const [what, outfit] of ALL) {
    for (let t = 6; t < 26; t += 2) {
      const parts = passing('Yawns', t, outfit)
      const [left = 0, top = 0] = bodyOf(parts) ?? []
      const at = parts.findIndex(([x, , w, h, color]) => color === INK && w === h && w > 1 && x > left + 6 && x < left + 16)
      const [x = 0, y = 0, w = 0, h = 0] = parts[at] ?? []
      if (at < 0) continue
      if (y < top + 4 || y + h > HEIGHT) wrong.push([what, t, 'out of his face'])
      const isOver = [[x, y], [x + w - 0.5, y], [x, y + h - 1], [x + w - 0.5, y + h - 1]].some(([a = 0, b = 0]) => ![CLAY, INK, outfit.clothes === 'ghost' || outfit.accessory === 'beard' ? PAPER : CLAY].includes(colorAt(parts, a, b, at) as typeof CLAY))
      if (isOver) wrong.push([what, t])
    }
  }
  expect(wrong).toEqual([])
  // Nothing gets out of a mask or a helmet.
  const bubbles = (outfit: Outfit): number => passing('Blows a bubble', 35, outfit).filter(([, , w, h, color]) => color === '#ee8fb4' && w === h && w > 4).length
  expect(ONES.filter(([, outfit]) => bubbles(outfit) === 0).map(([name]) => name)).toEqual(['hat space', 'accessory surgical'])
})

test('a sleeve goes up with his arm and stays sewn on, also when he waves at a click', () => {
  const wrong: unknown[] = []
  let raised = 0
  const sleeveOf = (parts: readonly Part[]): Part[] => {
    const at = parts.findLastIndex(isArm)
    const [x = 0, y = 0, w = 0, h = 0] = parts[at] ?? []
    const after = parts.slice(at + 1)
    const end = after.findIndex(([a, b, c, d]) => a < x || a + c > x + w || b < y || b + d > y + h)
    return after.slice(0, end < 0 ? undefined : end)
  }
  const sleeved = CLOTHES.filter(([, outfit]) => sleeveOf(standing(outfit)).length > 0)
  expect(sleeved.length > 20).toBe(true)
  const stories: [string, Story][] = [['a click', { click: 3, frames: 60 }], ...PASTIMES.filter(([name]) => ['Waves', 'Stretches', 'Scratches his head'].includes(name))]
  for (const [index, [name, story]] of stories.entries()) {
    play(story, (moment, _, i) => {
      for (const [what, outfit] of shared(sleeved, index + i, 3)) {
        const parts = moment(outfit)
        const [left = 0, top = 0, wide = 0] = bodyOf(parts) ?? []
        const arm = parts.findLast(isArm)
        const [first] = sleeveOf(parts)
        if (arm === undefined || first === undefined) return void wrong.push([what, name, i, 'no sleeve'])
        if (first[1] !== arm[1]) wrong.push([what, name, i, 'left behind'])
        if (arm[1] + 4 >= top + COLLAR) continue
        raised++
        // Right beside him, all the way from his arm down to his shoulder, in the color it has there.
        const color = first[4] === LINE && sleeveOf(standing(outfit)).some(part => part[4] === PAPER) ? PAPER : first[4]
        for (let y = arm[1] + 4; y < top + COLLAR; y += 0.5) {
          const its = colorAt(parts, left + wide + 0.5, y)
          if (its !== color && !(what === 'breton' && its === '#3f4c6b')) return void wrong.push([what, name, i, 'comes off', its])
        }
      }
    })
  }
  expect(wrong).toEqual([])
  expect(raised > 50).toBe(true)
})

test('a leaf and a butterfly come to rest on top of whatever is on his head, and he hides with all of it', () => {
  for (const [, outfit] of [['nothing', {}] as const, ...HATS, ...CLOTHES]) {
    const its = standing(outfit)
    for (const [name, t, wide] of [['Catches a leaf on his head', 45, 4], ['Meets a butterfly', 50, 1]] as const) {
      const it = passing(name, t, outfit).findLast(([, , w]) => w === wide)
      const [x = 0, y = 0, w = 0, h = 0] = it ?? []
      // It touches whatever is highest right there, or for the butterfly within reach of its wings.
      const under = Math.min(...its.filter(([a, , b]) => a < x + w + (wide === 1 ? 2 : 0) && a + b > x - (wide === 1 ? 2 : 0)).map(([, top]) => top))
      expect([name, Math.abs(under - (y + h)) <= 1]).toEqual([name, true])
    }
    // Only the very tip of him is left to see, or of his hat with its edge.
    expect(topOf(passing('Hides, then peeks', 11, outfit)) >= HEIGHT - 1.5).toBe(true)
  }
})

test('woken by a click, he keeps what is on his head and his nightcap as they are while his snores go', () => {
  const wrong: unknown[] = []
  for (const [what, outfit, cap] of [...shared(ALL, 0, 4).map(([name, one]) => [name, one, 0] as const), ['his nightcap', {}, 1] as const]) {
    let was: string | undefined
    play({ set: { scene: 'sleep', wanted: 'sleep', since: 60, aloft: 6, cap }, click: 10, frames: 30, wears: outfit }, (moment, _, i) => {
      // All of him from the top down to his eyes, which open.
      const parts = moment(outfit)
      const now = shows(parts, 0, 0, 48, 31).map(n => parts[n]?.[4]).join()
      if (i > 0 && now !== was) wrong.push([what, i])
      was ??= now
    })
  }
  expect(wrong).toEqual([])
})
