import type { ClientPointerEvent, On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'

import type { Act, Doing, Everyone, Look as Outfit } from '../types'
import { greet, isGreeting, press, step, typing } from './clicks'
import { TRY } from './cases'
import { IDLES } from './idles'
import { opens } from './mail'
import { begin, betweenOf, dropOf, DUCK, FINISH, FRAMES_PER_TICK, hear, idleOf, move, stillOf, tick, timeOf } from './motion'
import type { Live } from './motion'
import { test } from './patient'
import { put } from './pixels'
import { deliver } from './post'
import { COMPUTERS, frame, HEIGHT, HELPER_WIDTH, HOPPER, JUMP, MOST_HELPERS, PER_COLUMN, PER_ROW, WIDTH } from './scenes'
import type { Part, Scene } from './scenes'
import { dress, everyoneFrom, favouritesFrom, isSameEveryone, isSameLook, NOBODY, WARDROBE } from './wardrobe'

const [CLAY, GOLD, INK] = ['#d97757', '#f2bd4b', '#1f1e1d'] as const
const WORK = ['command', 'reply', 'code', 'read', 'web', 'team', 'stuck'] as const
const HAT: Outfit = { hat: 'santa' }
const ALL: Outfit = { hat: 'santa', clothes: 'suit', accessory: 'monocleChain' }
const OUTFITS: readonly Outfit[] = [{ hat: 'santa' }, { clothes: 'suit' }, { accessory: 'monocleChain' }, { hat: 'santa', clothes: 'suit' }, { clothes: 'suit', accessory: 'monocleChain' }, { hat: 'santa', accessory: 'monocleChain' }, ALL]
const doing = (act: Act, more: Partial<Doing> = {}): Doing => ({ act, task: 'reply', computer: 0, helpers: [], born: 9, ...more })
/** Him in this, and his helpers as they are. */
const alone = (him: Outfit): Everyone => ({ ...NOBODY, him })
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

type Worn = { name?: string; draw?: (x: number, y: number) => void; body?: (x: number, y: number, h: number) => void; arm?: (x: number, y: number, isRight: boolean) => void; face?: (left: number, y: number, gap: number) => void }
type Item = { is: Outfit; worn: Worn }
/** The shelves of his wardrobe, for a test to put something on. */
const SHELVES = WARDROBE as unknown as Record<string, Record<string, Worn>>
const ITEMS: readonly Item[] = Object.entries(SHELVES).flatMap(([slot, shelf]) => Object.entries(shelf).map(([name, worn]) => ({ is: { [slot]: name } as Outfit, worn })))
/** Has things to wear that there aren't, for as long as a test needs them. */
const withMore = (more: readonly Item[], run: () => void): void => {
  const places = more.map(({ is, worn }) => ({ shelf: SHELVES[Object.keys(is)[0] ?? ''] ?? {}, name: Object.values(is)[0] ?? '', worn }))
  places.forEach(({ shelf, name, worn }) => (shelf[name] = worn))
  try {
    run()
  } finally {
    places.forEach(({ shelf, name }) => delete shelf[name])
  }
}
const [SANTA] = ITEMS.filter(({ is }) => is.hat === 'santa')
const hats = (many: number): Item[] => (SANTA === undefined ? [] : Array.from({ length: many }, (_, i) => ({ ...SANTA, is: { hat: `h${i}` } })))

// ---- One of him, played the way `clawd.tsx` plays him ----

type Actor = {
  live: Live
  /** How often his wardrobe was asked for. */
  asked: () => number
  now: () => Part[]
  next: () => Part[]
  run: (frames: number, see?: (parts: Part[]) => void) => Part[]
  until: (is: () => boolean, most?: number) => number
  point: (type: ClientPointerEvent['type'], x: number, y: number, button?: ClientPointerEvent['button']) => void
}
const actor = (live: Live, { room = 0, isStill = false } = {}): Actor => {
  let frames = 0
  let asked = 0
  const now = (): Part[] => {
    const shown = isStill && live.shown !== undefined ? { act: live.shown.act, t: 18 } : live.shown
    const helpers = isStill ? live.helpers.map(helper => ({ ...helper, age: 60, isBlinking: false })) : typing(live)
    greet(live, isStill)
    return frame(live.scene, isStill ? 18 : timeOf(live), live.computer, shown, { helpers, room }, dropOf(live), isStill ? undefined : idleOf(live), !isStill && live.lids.shut > 0, isStill ? stillOf(live) : betweenOf(live))
  }
  const next = (): Part[] => {
    frames = (frames + 1) % FRAMES_PER_TICK
    if (frames === 0) tick(live, !isStill)
    deliver(live, room, isStill)
    move(live, room, isStill)
    step(live, isStill)
    return now()
  }
  const point: Actor['point'] = (type, x, y, button) => {
    const fine = { x: x / PER_COLUMN, y: y / PER_ROW }
    const event = { type, x: Math.floor(fine.x), y: Math.floor(fine.y), fine, ...(button && { button }) }
    press(live, room, event, now, () => void (asked += 1))
  }

  return {
    live,
    asked: () => asked,
    now,
    next,
    run: (count, see) => {
      for (let i = 0; i < count; i++) see?.(next())
      if (see === undefined) for (let i = 0; i < count; i++) next()
      return now()
    },
    until: (is, most = 400) => {
      for (let i = 0; i < most; i++) {
        if (is()) return i
        next()
      }
      throw new Error('it never came to that')
    },
    point,
  }
}
const calm = (live: Live): Live => {
  for (const { lids } of [live, ...live.helpers]) Object.assign(lids, { shut: 0, next: 1e9 })
  if (live.scene === 'idle') live.untilIdle = 1e9
  return live
}
const asleep = (act: Act = 'idle', outfit: Outfit = {}): Live => Object.assign(calm(begin(doing(act), alone(outfit))), { scene: 'sleep', wanted: 'sleep', since: 80, aloft: 6 })
const bodyOf = (parts: readonly Part[]): Part | undefined => parts.findLast(([, , w, , color]) => w === 24 && color === CLAY)
const isInside = (parts: readonly Part[], width: number): boolean => parts.every(([x, y, w, h]) => [x, y, w, h].every(Number.isFinite) && w > 0 && h > 0 && x >= 0 && y >= 0 && x + w <= width && y + h <= HEIGHT)
/** Every scene he may be in, at every computer that makes a difference. */
const SITUATIONS: readonly (readonly [Act, number])[] = [...(['idle', 'ponder', 'spent'] as const).map(act => [act, 0] as const), ...([...WORK, 'think', 'pause', 'lost'] as const).flatMap(act => [0, 1, 2, 3, 4].map(computer => [act, computer] as const))]

// ---- What there is to wear ----

test('everything to wear is for one slot, is there once and can be worn', () => {
  expect(new Set(ITEMS.map(({ is }) => JSON.stringify(is))).size).toBe(ITEMS.length)
  ITEMS.forEach(item => {
    expect([item.is, Object.keys(item.is).length, Object.keys(item.worn).length > 0]).toEqual([item.is, 1, true])
    expect([item.is, everyoneFrom({ him: item.is }).him]).toEqual([item.is, item.is])
  })
})

const NONSENSE = [undefined, null, 0, 42, true, '', 'suit', [], ['suit'], [{ hat: 'santa' }], { hat: 'nothing-like-it' }, { hat: ['santa'] }, { hat: { santa: 1 } }, { hat: null }, { clothes: 'monocleChain' }, { clothes: 'toString' }, { accessory: '__proto__' }, { shoes: 'red' }]
const FIVE = [HAT, {}, { accessory: 'monocleChain' }, {}, ALL] as const
test('of whatever was kept only what there is to wear is left, for all six of them', () => {
  for (const one of NONSENSE) {
    expect([one, everyoneFrom(one), everyoneFrom({ him: one, minis: [one, one, one, one, one, HAT] }), everyoneFrom({ him: {}, minis: 'suit' })]).toEqual([one, NOBODY, NOBODY, NOBODY])
  }
  expect(everyoneFrom({ him: { hat: 'santa', clothes: 'toga', accessory: 7, shoes: 'red' }, minis: [HAT, 'nobody', { hat: 'nothing-like-it', clothes: 'suit' }] })).toEqual({ him: HAT, minis: [HAT, {}, { clothes: 'suit' }, {}, {}] })
  expect(everyoneFrom({ him: ALL, minis: FIVE })).toEqual({ him: ALL, minis: FIVE })
  expect(everyoneFrom({ minis: { 0: HAT, length: 1 } })).toEqual(NOBODY)
  // Kept when there was only him to dress. But whoever has minis and no him is not from then.
  expect([everyoneFrom(ALL), everyoneFrom({ hat: 'santa', clothes: 'toga' }), everyoneFrom({ hat: 'santa', minis: [] })]).toEqual([alone(ALL), alone(HAT), NOBODY])
  // Nothing in a slot is as good as no slot, and leaves none.
  expect(JSON.stringify(everyoneFrom({ him: { hat: undefined, clothes: 'suit' } }))).toBe(JSON.stringify(alone({ clothes: 'suit' })))
})

test('two of them are the same when everyone wears the same, and one change on anyone makes a difference', () => {
  const all: Everyone = { him: ALL, minis: FIVE }
  expect([isSameEveryone(all, JSON.parse(JSON.stringify(all)) as Everyone), isSameEveryone(NOBODY, everyoneFrom(undefined)), isSameEveryone(NOBODY, alone({ hat: undefined } as Outfit))]).toEqual([true, true, true])
  for (let i = -1; i < 5; i++) {
    for (const slot of ['hat', 'clothes', 'accessory'] as const) {
      const other = JSON.parse(JSON.stringify(all)) as { him: Outfit; minis: Outfit[] }
      const who = i === -1 ? other.him : (other.minis[i] ?? {})
      if (who[slot] === undefined) who[slot] = 'something'
      else delete who[slot]
      expect([i, slot, isSameEveryone(all, other as unknown as Everyone), isSameEveryone(other as unknown as Everyone, all)]).toEqual([i, slot, false, false])
    }
  }
  expect(OUTFITS.map(one => isSameLook(one, {}))).toEqual(OUTFITS.map(() => false))
})

test('of the favourites that were kept, those with nothing left on anyone are dropped, and none is there twice', () => {
  for (const one of NONSENSE) expect([one, favouritesFrom(one), favouritesFrom([one, one])]).toEqual([one, Array.isArray(one) && same(one, [HAT]) ? [alone(HAT)] : [], []])
  expect(favouritesFrom([alone(HAT), NOBODY, { him: { hat: 'santa', clothes: 'toga' }, minis: [] }, { him: { hat: 'nothing-like-it' }, minis: [] }, alone(ALL), HAT])).toEqual([alone(HAT), alone(ALL)])
  withMore(hats(40), () => expect(favouritesFrom(Array.from({ length: 40 }, (_, i) => alone({ hat: `h${i}` }))).map(({ him }) => him.hat)).toEqual(Array.from({ length: 24 }, (_, i) => `h${i}`)))
})

/** All of an outfit's drawing, and nothing else, comes on top of what there was. */
test('what he wears only ever comes on top of him, stays inside his space, and is on every scene and idle', () => {
  const looks: [string, (outfit?: Outfit) => Part[]][] = [
    ...SITUATIONS.flatMap(([act, computer]) => [0, 7, 40, 133].map(t => [`${act} ${computer} ${t}`, (outfit?: Outfit) => frame(act as Scene, t, computer, undefined, undefined, 0, undefined, false, { outfit, cap: act === 'spent' ? 1 : 0, cocoa: 1 })] as [string, (outfit?: Outfit) => Part[]])),
    ...[0, 6, 9, 12].map(t => [`done ${t}`, (outfit?: Outfit) => frame('done', t, 0, undefined, undefined, 0, undefined, false, { outfit, cap: 0 })] as [string, (outfit?: Outfit) => Part[]]),
    ...[0, 5, 9, 12, 20, 30].map(p => [`compact ${p}`, (outfit?: Outfit) => frame('compact', p, 0, undefined, undefined, 0, undefined, false, { outfit, cap: 0, press: { n: 0, p, up: 1, sat: 1 } })] as [string, (outfit?: Outfit) => Part[]]),
    ...IDLES.flatMap(({ name, lasts }, which) => [0.2, 0.5, 0.8].map(u => [`${name} ${u}`, (outfit?: Outfit) => frame('idle', 0, 0, undefined, undefined, 0, { which, t: lasts * u }, false, { outfit, cap: 0 })] as [string, (outfit?: Outfit) => Part[]])),
  ]
  for (const [name, look] of looks) {
    const bare = look()
    expect([name, same(look({}), bare)]).toEqual([name, true])
    for (const outfit of OUTFITS) {
      const parts = look(outfit)
      // Everything there was is still there, in the same order.
      let at = 0
      parts.forEach(part => (at += same(part, bare[at]) ? 1 : 0))
      // His thought and what he passes the time with make way for what he has on, which `dressed.test.tsx` looks at.
      const makesWay = /^(ponder|think) /.test(name) || IDLES.some(({ name: idle }) => name.startsWith(idle))
      expect([name, outfit, makesWay ? bare.length : at, isInside(parts, WIDTH)]).toEqual([name, outfit, bare.length, true])
      // Out of sight he takes it with him.
      const isHidden = bodyOf(bare) === undefined
      // Turned round he shows no face, and his nightcap goes over any hat.
      const isFaceless = ['Turns round 0.2', 'Turns round 0.5'].includes(name) && same(outfit, { accessory: 'monocleChain' })
      const isUnderCap = name.startsWith('spent') && same(outfit, { hat: 'santa' })
      // Peeking over the edge he hardly shows at all.
      const isPeeking = name.startsWith('Hides')
      // Only with nothing on his head does he put on a fedora.
      const hasNoFedora = name.startsWith('Moonwalks')
      if (!isHidden && !isFaceless && !isUnderCap && !isPeeking && !hasNoFedora) expect([name, outfit, parts.length > bare.length]).toEqual([name, outfit, true])
    }
  }
})

/** Where his right eye is, and what is drawn around it. */
const ringOf = (parts: readonly Part[]): Part | undefined => parts.find(([, , w, h, color]) => w === 4 && h === 1 && color === GOLD)
const rings = (parts: readonly Part[]): number => parts.filter(([, , w, h, color]) => w === 1 && h === 4 && color === GOLD).length
test('his monocle goes where his right eye goes, once, behind it, and stays there as he blinks, smiles and nods off', () => {
  const eyeOf = (parts: readonly Part[]): Part | undefined => parts.findLast(([, , w, h, color]) => w === 2 && h === 4 && color === INK)
  let looks = 0
  for (const [act, computer] of SITUATIONS.filter(([act]) => act !== 'spent')) {
    for (let t = 0; t < 80; t += 3) {
      const parts = frame(act as Scene, t, computer, undefined, undefined, 0, undefined, false, { outfit: ALL, cap: 0 })
      const [eye, ring] = [eyeOf(parts), ringOf(parts)]
      if (eye === undefined || ring === undefined) continue
      looks += 1
      // It stops at the edge of his face, where his eye still goes a little further.
      const edge = (bodyOf(parts)?.[0] ?? 0) + 24
      const isThere = ring[0] - eye[0] === -1 || (ring[0] + 6 === edge && ring[0] < eye[0] && eye[0] + 2 <= ring[0] + 5)
      expect([act, computer, t, isThere, ring[1] - eye[1], rings(parts), parts.indexOf(ring) < parts.indexOf(eye)]).toEqual([act, computer, t, true, -2, 2, true])
      const blink = frame(act as Scene, t, computer, undefined, undefined, 0, undefined, true, { outfit: ALL, cap: 0 })
      expect(same(ringOf(blink), ring)).toBe(true)
    }
  }
  expect(looks > 300).toBe(true)
  // Answering a click, all the way round and back, and with motion turned down.
  for (const isStill of [false, true]) {
    for (const [act, computer] of SITUATIONS) {
      const him = actor(calm(begin(doing(act, { computer }), alone(ALL))), { isStill })
      him.run(30)
      const [x = 0, y = 0] = bodyOf(him.now()) ?? []
      him.point('down', x + 12, y + 1, 'left')
      let was = ringOf(him.now())
      him.run(60, parts => {
        const ring = ringOf(parts)
        expect([act, computer, isStill, rings(parts)]).toEqual([act, computer, isStill, 2])
        // The hopper takes it along.
        const most = computer === HOPPER ? 5 : 3
        expect([act, computer, isStill, Math.abs((ring?.[0] ?? 99) - (was?.[0] ?? 0)) <= most, Math.abs((ring?.[1] ?? 99) - (was?.[1] ?? 0)) <= most]).toEqual([act, computer, isStill, true, true])
        was = ring
      })
    }
  }
})

test('whatever he is doing, his face is drawn once in every picture he has one in, and just before his eyes', () => {
  const [monocle] = ITEMS.filter(({ is }) => is.accessory === 'monocleChain')
  if (monocle?.worn.face === undefined) throw new Error('no monocle')
  const { face } = monocle.worn
  const MARK = '#123456'
  let calls = 0
  monocle.worn.face = (left, y, gap) => {
    calls += 1
    put(left, y + 1, gap + 2, 1, MARK)
  }
  const once = (what: unknown, look: () => Part[]): void => {
    calls = 0
    const parts = look()
    if (calls !== 1) expect([what, calls]).toEqual([what, 1])
    const at = parts.findIndex(([, , , , color]) => color === MARK)
    // What comes right after it is his left eye, or his right one while the other is round the corner.
    if (at >= 0 && parts[at + 1]?.[4] !== INK) expect([what, parts[at + 1]?.[4]]).toEqual([what, INK])
  }
  try {
    // The first time it is worn it is looked over as well.
    frame('idle', 0, 0, undefined, undefined, 0, undefined, false, { outfit: ALL, cap: 0 })
    for (const [act, computer] of [...SITUATIONS, ['compact', 0] as const, ['done', 0] as const]) {
      for (const isStill of [false, true]) {
        const him = actor(begin(doing(act, { computer, helpers: [1] }), alone(ALL)), { room: 1, isStill })
        for (let i = 0; i < 260; i++) {
          // Clicked now and then, he looks round, smiles and looks back.
          if (i % 90 === 30) him.point('down', HELPER_WIDTH + 36, (bodyOf(him.now())?.[1] ?? 0) + 2, 'left')
          once([act, computer, isStill, i], him.next)
        }
      }
    }
    once('asleep', actor(asleep('idle', ALL)).now)
    // A letter is read with his eyes down, and a call answered with a smile.
    for (const id of [2, 3]) {
      for (const way of ['in', 'out'] as const) {
        const him = actor(begin(doing('code', { computer: 2, mail: [{ id, way: 'out' }] }), alone(ALL)))
        him.run(60)
        hear(him.live, doing('code', { computer: 2, mail: [{ id: id + 1, way }] }))
        for (let i = 0; i < 300; i++) once(['letter', id, way, i], him.next)
      }
    }
    IDLES.forEach(({ name, lasts }, which) => {
      for (let t = 0; t < lasts; t += 1) for (const into of [1, 0.4]) once([name, t, into], () => frame('idle', 0, 0, undefined, undefined, 0, { which, t, into }, false, { outfit: ALL, cap: 0 }))
    })
  } finally {
    monocle.worn.face = face
  }
})

test('as he turns round his monocle goes round with his eyes and never past the edge of his face', () => {
  const which = IDLES.findIndex(({ name }) => name === 'Turns round')
  const golds = (t: number): Part[] => frame('idle', 0, 0, undefined, undefined, 0, { which, t }, false, { outfit: { accessory: 'monocleChain' }, cap: 0 }).filter(([, , , , color]) => color === GOLD)
  for (let t = 0; t < 60; t += 1 / 3) expect([t, golds(t).every(([x, , w]) => x >= 24 && x + w <= 48)]).toEqual([t, true])
  // All there at the start and the end, and nothing of it from behind.
  expect([golds(0).length > 6, golds(30).length, golds(59).length]).toEqual([true, 0, golds(0).length])
})

test('what goes where from back to front: his clothes, what is around his neck, his hat, his face, and then his eyes', () => {
  const order: string[] = []
  const mark = (what: string) => (): void => void order.push(what)
  const all = { hat: 'a', clothes: 'b', accessory: 'c' }
  withMore(
    [
      { is: { accessory: 'c' }, worn: { body: mark('neck'), face: mark('face') } },
      { is: { hat: 'a' }, worn: { draw: (x, y) => (put(x, y - 4, 2, 2, GOLD), mark('head')()) } },
      { is: { clothes: 'b' }, worn: { body: mark('body'), arm: mark('arm') } },
    ],
    () => {
      // The first time a hat is worn it is looked over as well.
      frame('idle', 0, 0, undefined, undefined, 0, undefined, false, { outfit: all, cap: 0 })
      order.length = 0
      frame('idle', 0, 0, undefined, undefined, 0, undefined, false, { outfit: all, cap: 0 })
      expect(order).toEqual(['arm', 'arm', 'body', 'neck', 'head', 'face'])
      // Under his nightcap there is no other hat, and out of it nothing is left on for the next picture.
      order.length = 0
      frame('spent', 0, 0, undefined, undefined, 0, undefined, false, { outfit: all, cap: 1 })
      expect(order).toEqual(['arm', 'arm', 'body', 'neck', 'face'])
      order.length = 0
      frame('idle', 0, 0)
      expect(order).toEqual([])
    },
  )
  dress()
})

test('all that is on his arm goes up with it when he waves, however many pieces it is', () => {
  const [suit] = ITEMS.filter(({ is }) => is.clothes === 'suit')
  if (suit === undefined) throw new Error('no suit')
  const { arm } = suit.worn
  const striped: Item = { ...suit, is: { clothes: 'striped' }, worn: { ...suit.worn, arm: (x, y, isRight) => [arm, arm, arm].forEach(one => one?.(x, y, isRight)) } }
  withMore([striped], () => {
    for (const [outfit, pieces] of [[{ clothes: 'suit' }, 1], [striped.is, 3], [{ hat: 'santa', accessory: 'monocleChain' }, 0]] as const) {
      const him = actor(calm(begin(doing('idle'), alone(outfit))))
      him.run(3)
      him.point('down', 36, 30, 'left')
      let highest = 99
      him.run(60, parts => {
        const at = parts.findLastIndex(([, , w, h, color]) => w === 5 && h === 4 && color === CLAY)
        const y = parts[at]?.[1] ?? 0
        highest = Math.min(highest, y)
        // And one more goes on down to his shoulder.
        expect([outfit, parts.slice(at + 1, at + 2 + pieces).filter(([, top, w, h]) => top === y && w === 2 && h === 4).length]).toEqual([outfit, pieces])
      })
      expect(highest <= 28).toBe(true)
    }
  })
})

// ---- The right button ----

test('a right-click on him asks for his wardrobe, wherever he is, and otherwise leaves him to what he is at', () => {
  for (const [act, computer] of [...SITUATIONS, ['compact', 0] as const, ['done', 2] as const]) {
    const [him, twin] = [0, 1].map(() => actor(calm(begin(doing(act, { computer, helpers: [1, 2] }))), { room: MOST_HELPERS })) as [Actor, Actor]
    const left = MOST_HELPERS * HELPER_WIDTH
    for (const one of [him, twin]) one.run(20)
    // The minis, their laptops, over their heads, and nothing at all.
    for (const [x, y] of [[left - 31, 40], [left - 15, 40], [left - 31 - HELPER_WIDTH, 40], [30, 40], [left - 20, 5], [left + 2, 20], [left + 95, 2]] as const) him.point('down', x, y, 'right')
    expect([act, computer, him.asked()]).toEqual([act, computer, 0])
    const [x = 0, y = 0] = bodyOf(him.now()) ?? []
    him.point('down', x + 12, y + 1, 'right')
    expect([act, computer, him.asked()]).toEqual([act, computer, 1])
    // His screen is his, as it is for a smile.
    const isAtDesk = !['idle', 'ponder', 'spent', 'compact', 'done'].includes(act)
    if (isAtDesk) him.point('down', left + 12 + 64, 20, 'right')
    for (const type of ['move', 'up', 'enter', 'leave'] as const) him.point(type, x + 12, y + 1, 'right')
    him.point('down', x + 12, y + 1, 'middle')
    expect([act, computer, him.asked(), isGreeting(him.live)]).toEqual([act, computer, isAtDesk ? 2 : 1, false])
    for (let i = 0; i < 60; i++) expect([act, computer, i, same(him.next(), twin.next())]).toEqual([act, computer, i, true])
  }
})

test('asleep he sleeps on, and while he smiles, changes or is out of sight nothing goes wrong', () => {
  const him = actor(asleep())
  him.point('down', 36, 34, 'right')
  him.run(90)
  expect([him.asked(), him.live.scene, him.live.wanted]).toEqual([1, 'sleep', 'sleep'])
  him.point('down', 36, 34, 'left')
  him.run(20)
  him.point('down', 36, 34, 'right')
  expect([him.asked(), him.live.scene, isGreeting(him.live)]).toEqual([2, 'idle', true])
  him.live.wants = alone(ALL)
  him.until(() => him.live.swap === DUCK)
  for (let x = 0; x < WIDTH; x += 4) for (let y = 0; y < HEIGHT; y += 4) him.point('down', x, y, 'right')
  expect(him.asked()).toBe(2)
})

// ---- Getting changed ----

/** Everything that says what he is doing and how far he has got with it. */
const placeOf = (live: Live): unknown => [live.scene, live.wanted, live.computer, live.doing.act, ...(live.scene === 'stuck' ? [] : [live.since, live.shown])]
/** Plays on until he is up again, and holds that he only ducks, once, and comes up at the same thing. */
const changes = (him: Actor, what: unknown, most: number): number => {
  const { live } = him
  const wait = him.until(() => live.swap !== undefined, most)
  const before = placeOf(live)
  him.until(() => live.swap === DUCK)
  // Nothing of him is to be seen while it happens, whatever else there is.
  expect([what, bodyOf(him.now())]).toEqual([what, undefined])
  expect([what, live.outfit, placeOf(live)]).toEqual([what, live.wants.him, before])
  him.until(() => live.swap === undefined)
  expect([what, live.isChanging, live.swap, live.finishing, placeOf(live)]).toEqual([what, undefined, undefined, undefined, before])
  return wait
}

test('to change he ducks behind the message box, whatever he is doing, and comes up dressed at the very same thing', () => {
  for (const [act, computer] of SITUATIONS) {
    for (const outfit of [ALL, { clothes: 'suit' }] as const) {
      const him = actor(calm(begin(doing(act, { computer }))))
      him.run(60)
      him.live.wants = alone(outfit)
      const wait = changes(him, [act, computer], FINISH + 4)
      // On his feet, or with his hands off the keys, he goes at once.
      if (!WORK.some(one => one === act)) expect([act, wait <= 1]).toEqual([act, true])
      him.run(60)
      expect([act, computer, him.live.scene, him.live.isResting === true]).toEqual([act, computer, act, false])
    }
  }
  const him = actor(asleep())
  him.live.wants = alone(ALL)
  changes(him, 'sleep', 3)
  expect(him.live.scene).toBe('sleep')
})

test('on the big keyboard he lands first', () => {
  for (let wait = 0; wait < 50; wait++) {
    const him = actor(calm(begin(doing('reply', { computer: HOPPER }))))
    him.run(60 + wait)
    him.live.wants = alone(ALL)
    him.until(() => him.live.swap !== undefined)
    // On one of his two keys, at rest: 8 is how long a hop takes.
    expect([wait, him.live.isResting, him.live.beat % 8]).toEqual([wait, true, 0])
  }
})

test('an idle he is in the middle of ends behind the message box, and nothing of it is left standing there', () => {
  IDLES.forEach(({ name, lasts }, which) => {
    for (const u of [0.1, 0.35, 0.6, 0.85]) {
      const him = actor(Object.assign(calm(begin(doing('idle'), alone({ hat: 'santa' }))), { idle: { which, t: Math.floor(lasts * u) } }))
      him.live.wants = alone(ALL)
      him.until(() => him.live.swap === DUCK)
      expect([name, u, him.now()]).toEqual([name, u, []])
      him.until(() => him.live.swap === undefined)
      expect([name, u, him.live.idle, him.live.outfit]).toEqual([name, u, undefined, ALL])
    }
  })
})

test('while he can not get through the signal still keeps time with his hands after he has changed', () => {
  for (let computer = 0; computer < COMPUTERS; computer++) {
    for (const wait of [40, 77, 101, 130]) {
      const him = actor(calm(begin(doing('stuck', { computer }))))
      him.run(wait)
      him.live.wants = alone(ALL)
      him.run(80)
      const { beat, shown, since } = him.live
      expect([computer, wait, (shown?.t ?? 0) % TRY, since % TRY]).toEqual([computer, wait, beat % TRY, beat % TRY])
    }
  }
})

test('after a celebration jump, and not again after that', () => {
  const him = actor(calm(begin(doing('reply', { computer: 2 }))))
  him.run(60)
  hear(him.live, doing('done', { computer: 2 }))
  him.until(() => him.live.scene === 'done' && him.live.swap === undefined)
  him.run(4)
  him.live.wants = alone(ALL)
  him.until(() => him.live.swap !== undefined)
  expect([him.live.scene, him.live.since > JUMP, him.live.since <= JUMP + 2]).toEqual(['done', true, true])
  const { since } = him.live
  him.until(() => him.live.swap === undefined)
  expect([him.live.scene, him.live.since]).toEqual(['done', since])
})

test('with a letter he waits until it is open, goes down with it once, and then his work goes on', () => {
  for (const id of [2, 3]) {
    for (const wait of [2, 20, 50, 70]) {
      const him = actor(calm(begin(doing('code', { computer: 2, mail: [{ id, way: 'out' }] }))))
      him.run(60)
      hear(him.live, doing('code', { computer: 2, mail: [{ id: id + 1, way: 'in' }] }))
      him.until(() => him.live.show !== undefined)
      him.run(wait)
      him.live.wants = alone(ALL)
      him.until(() => him.live.swap !== undefined)
      const { show } = him.live
      expect([id, wait, him.live.outfit, show === undefined || show.age === opens(show)]).toEqual([id, wait, {}, true])
      him.until(() => him.live.swap === undefined)
      expect([id, wait, him.live.outfit, him.live.scene]).toEqual([id, wait, ALL, 'code'])
      let downs = 0
      for (let i = 0, was = him.live.swap; i < 150; i++) {
        him.run(1)
        if (was === undefined && him.live.swap !== undefined) downs += 1
        was = him.live.swap
      }
      expect([id, wait, downs, him.live.show, him.live.scene]).toEqual([id, wait, 0, undefined, 'code'])
    }
  }
})

test('while he compacts he changes between two presses, and comes up sitting on his laptop at the same press', () => {
  for (let wait = 0; wait < 135; wait += 5) {
    const him = actor(calm(begin(doing('compact'))))
    him.run(30 + wait)
    him.live.wants = alone(ALL)
    him.until(() => him.live.swap !== undefined)
    const { n = 0, p = 0 } = him.live.press ?? {}
    // The line has gone, and the next press hasn't begun.
    expect([wait, p >= 24 && p <= 35]).toEqual([wait, true])
    him.until(() => him.live.swap === undefined)
    expect([wait, him.live.press?.n, (him.live.press?.p ?? 0) - p < 0.4, him.live.press?.sat, him.live.outfit]).toEqual([wait, n, true, 1, ALL])
  }
})

test('going down for something else anyway, he changes then, and only goes down once', () => {
  for (const to of ['done', 'idle', 'compact', 'pause'] as const) {
    // At what frame of going down he is told makes no difference.
    for (const at of [0, 1, 5, DUCK - 1]) {
      const him = actor(calm(begin(doing('code', { computer: 2 }))))
      him.run(75)
      hear(him.live, doing(to, { computer: to === 'pause' ? 3 : 2 }))
      him.until(() => (him.live.swap ?? -1) >= at)
      him.live.wants = alone(ALL)
      him.until(() => him.live.swap === undefined)
      expect([to, at, him.live.outfit, him.live.scene]).toEqual([to, at, ALL, to])
      him.run(5)
      expect([to, at, him.live.swap, him.live.isChanging]).toEqual([to, at, undefined, undefined])
    }
  }
})

test('work that comes in while he is down to change is what he comes up at, and a change of mind is taken in', () => {
  for (const at of [1, DUCK - 1, DUCK, DUCK + 4]) {
    const him = actor(calm(begin(doing('idle'))))
    him.run(60)
    him.live.wants = alone(ALL)
    him.until(() => him.live.swap === at)
    hear(him.live, doing('ponder', { computer: 3 }))
    him.until(() => him.live.scene === 'ponder', 60)
    him.run(40)
    expect([at, him.live.outfit, him.live.swap, him.live.isChanging]).toEqual([at, ALL, undefined, undefined])
    // He wants it off again before he is even down.
    const other = actor(calm(begin(doing('idle'))))
    other.run(60)
    other.live.wants = alone(ALL)
    other.until(() => other.live.swap === at)
    other.live.wants = alone({})
    other.run(80)
    expect([at, other.live.outfit, other.live.swap, other.live.isChanging]).toEqual([at, {}, undefined, undefined])
  }
})

test('called to his desk and off again while he waits to change, he finishes neither twice', () => {
  const him = actor(calm(begin(doing('code', { computer: 2 }))))
  him.run(75)
  hear(him.live, doing('idle', { computer: 2 }))
  him.until(() => him.live.swap === 2)
  him.live.wants = alone(ALL)
  him.live.isChanging = true
  hear(him.live, doing('code', { computer: 2 }))
  him.until(() => him.live.swap === undefined)
  expect([him.live.scene, him.live.finishing, him.live.outfit]).toEqual(['code', undefined, ALL])
  const { beat } = him.live
  him.run(60)
  expect(him.live.beat > beat).toBe(true)
})

test('his nightcap and his cocoa come up with him again, awake or asleep', () => {
  for (const isAsleep of [false, true]) {
    const him = actor(isAsleep ? Object.assign(asleep('spent'), { cap: 1 }) : calm(begin(doing('spent'))))
    him.run(6)
    him.live.wants = alone({ clothes: 'suit' })
    const has = (parts: readonly Part[]): boolean => parts.some(([, , w, , color]) => w === 22 && color === '#6aabf1')
    let shows = 0
    him.run(60, parts => {
      const body = bodyOf(parts)
      // Whenever all of his head is there, so is his nightcap.
      if (body === undefined) return
      shows += 1
      expect([isAsleep, him.live.swap, has(parts)]).toEqual([isAsleep, him.live.swap, true])
    })
    expect([shows > 40, him.live.cap, him.live.cocoa, him.live.scene, him.live.outfit]).toEqual([true, 1, isAsleep ? 0 : 1, isAsleep ? 'sleep' : 'spent', { clothes: 'suit' }])
    if (!isAsleep) continue
    // So a click still wakes him to his cocoa.
    him.point('down', 36, 34, 'left')
    expect(him.live.scene).toBe('spent')
  }
})

test('the little terminal he left on stays where it is as he changes, and so does how its command went', () => {
  for (const shell of ['running', 'completed'] as const) {
    const him = actor(calm(begin(doing('idle', { shell: 'running' }))))
    him.run(60)
    if (shell === 'completed') hear(him.live, doing('idle', { shell }))
    him.live.wants = alone(ALL)
    him.run(DUCK + 10)
    expect([shell, him.live.leftOn?.ducked, him.live.leftOn?.risen]).toEqual([shell, 0, 13])
  }
  // Called to his desk in the middle of it, it goes as ever.
  const him = actor(calm(begin(doing('idle', { shell: 'running' }))))
  him.run(60)
  him.live.wants = alone(ALL)
  him.until(() => him.live.swap === 3)
  hear(him.live, doing('code', { shell: 'running', computer: 3 }))
  him.run(60)
  expect([him.live.scene, him.live.leftOn]).toEqual(['code', undefined])
})

test('with motion turned down he simply has it on', () => {
  for (const [act, computer] of [...SITUATIONS, ['compact', 0] as const, ['done', 0] as const]) {
    const him = actor(calm(begin(doing(act, { computer }))), { isStill: true })
    him.run(4)
    const before = placeOf(him.live)
    him.live.wants = alone(ALL)
    const parts = him.next()
    expect([act, computer, him.live.outfit, him.live.swap, him.live.isChanging]).toEqual([act, computer, ALL, undefined, undefined])
    expect([act, computer, bodyOf(parts) !== undefined, isInside(parts, WIDTH), (placeOf(him.live) as unknown[])[0]]).toEqual([act, computer, true, true, (before as unknown[])[0]])
  }
  // Turned down just as he changes, he goes on with what he was at.
  for (const at of [3, DUCK + 3]) {
    const him = actor(calm(begin(doing('reply', { computer: 2 }))))
    him.run(60)
    hear(him.live, doing('done', { computer: 2 }))
    him.until(() => him.live.scene === 'done' && him.live.since > JUMP)
    him.live.wants = alone(ALL)
    him.until(() => him.live.swap === at)
    const { since } = him.live
    move(him.live, 0, true)
    expect([at, him.live.scene, him.live.since, him.live.outfit, him.live.swap]).toEqual([at, 'done', since, ALL, undefined])
  }
})

// ---- The whole way round, in a mounted drawing ----

const beside = (floatColumns: number) =>
  ({
    plugin: 'busy-clawd',
    component: 'BesidePrompt',
    requestId: 'site:beside-prompt',
    props: { maxColumns: 12, floatRows: 14, floatColumns, isWorking: false, view: {} },
    surface: 'desktop',
  }) as const
type Found = { props: Record<string, unknown> }
type Mounted = { findAll: (what: { type: 'Box'; in: string }) => Promise<readonly Found[]>; pointer: (event: ClientPointerEvent) => Promise<void>; advance: (ms: number) => Promise<void> }
/** What can be told from a picture: which of the three he has on. */
const outfitIn = (parts: readonly Part[]): string[] => {
  const body = bodyOf(parts)
  if (body === undefined) return ['nobody']
  const [x, y] = body
  const on = (color: string, isIt: (part: Part) => boolean): boolean => parts.some(part => part[4] === color && isIt(part))

  return [
    on('#c8323c', ([left, top, w]) => w === 9 && left === x + 13 && top === y - 4) ? 'hat' : '',
    on('#3f4c6b', ([left, , w]) => w === 24 && left === x) ? 'clothes' : '',
    on(GOLD, ([left, top, w, h]) => w === 4 && h === 1 && left > x && top > y && top < y + 10) ? 'accessory' : '',
  ].filter(Boolean)
}
/** Everything of a picture but his eyes, which may be blinking. */
const pictureOf = (parts: readonly Part[]): Part[] => parts.filter(([, , , , color]) => color !== INK)
const seenIn = async (ui: Mounted, name = 'clawd-0'): Promise<Part[]> =>
  (await ui.findAll({ type: 'Box', in: name }))
    .filter(({ props }) => typeof props.backgroundColor === 'string')
    .map(({ props }) => {
      const round = (n: unknown, per: number): number => Math.round(Number(n) * per * 2) / 2
      return [round(props.left, PER_COLUMN), round(props.top, PER_ROW), round(props.width, PER_COLUMN), round(props.height, PER_ROW), String(props.backgroundColor)]
    })
const down = (x: number, y: number, button: ClientPointerEvent['button']): ClientPointerEvent => {
  const fine = { x: x / PER_COLUMN, y: y / PER_ROW }
  return { type: 'down', x: Math.floor(fine.x), y: Math.floor(fine.y), fine, ...(button && { button }) }
}
/** News from the hooks only reaches a drawing between two moves of its clock, so it takes a few. */
const settle = async (...all: readonly Mounted[]): Promise<void> => {
  for (let i = 0; i < 8; i++) for (const ui of all) await ui.advance(400)
}
/** The rest of the engine: `kept` is what every session shares. What is posted only his own hooks get to see. */
const engine = (on: On, kept: Map<string, unknown>): { clock: ReturnType<typeof mock.clock> } => {
  const clock = mock.clock(on, { now: 1_000_000 })
  on('agent.list', () => ({ value: [] }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('session.start', () => ({ cwd: '/' }))
  // He only thinks plainly here: spinning round, he has his back to us now and then, and nothing on his face shows.
  on('state.set', { key: 'crew' }, (_, e, next) => next({ ...e, value: { ...(e.value as Doing), silly: undefined } } as never))
  on('store.get', (_, e) => ({ value: kept.get(e.key) }))
  on('store.set', (_, e) => {
    kept.set(e.key, JSON.parse(JSON.stringify(e.value)))
    return { value: undefined }
  })

  return { clock }
}

/** Both buttons, on the middle of his body. */
const pressOn = async (ui: Mounted, button: ClientPointerEvent['button']): Promise<void> => {
  const [x = 0, y = 0] = bodyOf(await seenIn(ui)) ?? []
  await ui.pointer(down(x + 12, y + 2, button))
}

test('what was picked in another session is put on in every window of this one with the next message, and from the first picture of a new one', async ($, on) => {
  const kept = new Map<string, unknown>()
  const { clock } = engine(on, kept)
  // He turns up first, once in a session.
  const first = await $.ui.mount(beside(80))
  await clock.advance(2_500)
  await first.unmount()
  const [ui, other] = [await $.ui.mount(beside(150)), await $.ui.mount({ ...beside(80), requestId: 'site:another' })]
  await settle(ui, other)
  expect([outfitIn(await seenIn(ui)), outfitIn(await seenIn(other))]).toEqual([[], []])
  for (const [turnId, outfit, seen] of [['t1', { clothes: 'suit' }, ['clothes']], ['t2', ALL, ['hat', 'clothes', 'accessory']], ['t3', { hat: 'santa' }, ['hat']]] as const) {
    // Picked in another session, and then there is a message here.
    kept.set('outfit', outfit)
    await $.turn.start({ text: 'hi', turnId })
    await settle(ui, other)
    expect([turnId, outfitIn(await seenIn(ui)), outfitIn(await seenIn(other))]).toEqual([turnId, seen, seen])
  }
  await ui.unmount()
  await other.unmount()
  // Drawn anew he has it on from the first picture.
  const later = await $.ui.mount(beside(80))
  expect(outfitIn(await seenIn(later))).toEqual(['hat'])
  await later.unmount()
})

test('real right-clicks and whatever else is sent to his hooks change nothing about him, and a left click still gets a smile', async ($, on) => {
  const kept = new Map<string, unknown>([['outfit', { hat: 'santa', shoes: 'red' }]])
  const { clock } = engine(on, kept)
  // He turns up first, once in a session.
  const first = await $.ui.mount(beside(80))
  await clock.advance(2_500)
  await first.unmount()
  const ui = await $.ui.mount(beside(80))
  await ui.advance(100)
  const before = await seenIn(ui)
  expect(outfitIn(before)).toEqual(['hat'])
  await pressOn(ui, 'right')
  await ui.advance(400)
  expect(same(pictureOf(await seenIn(ui)), pictureOf(before))).toBe(true)
  for (const data of [...NONSENSE.filter(one => one !== undefined), { wardrobe: true }, { wardrobe: 1 }, { wardrobe: true, outfit: {} }, { outfit: { clothes: 'suit' } }, { outfit: {} }]) await ui.post(data as never)
  await settle(ui)
  expect([outfitIn(await seenIn(ui)), kept.get('outfit')]).toEqual([['hat'], { hat: 'santa', shoes: 'red' }])
  await ui.unmount()
  const fresh = await $.ui.mount(beside(80))
  await fresh.advance(100)
  await pressOn(fresh, 'left')
  await fresh.advance(700)
  // His arm is up.
  expect((await seenIn(fresh)).some(([, y, w, h, color]) => w === 5 && h === 4 && color === CLAY && y < 33)).toBe(true)
  await fresh.unmount()
})

test('two parts that touch still do on the screen, at any scaling and wherever the message box is', async ($, on) => {
  const kept = new Map<string, unknown>([['outfit', { him: { hat: 'wizard', clothes: 'wizard', accessory: 'beard' } }]])
  const { clock } = engine(on, kept)
  // He turns up first, once in a session.
  const first = await $.ui.mount(beside(80))
  await clock.advance(2_500)
  await first.unmount()
  const ui = await $.ui.mount(beside(80))
  await ui.advance(100)
  const boxes = (await ui.findAll({ type: 'Box', in: 'clawd-0' })).filter(({ props }) => typeof props.backgroundColor === 'string').map(({ props }) => props)
  const parts = await seenIn(ui)
  await ui.unmount()
  // As the app does it: a column is 7.2 pixels wide and a row 16 high, a place counts to three decimals, and everything is cut off at a 64th.
  const cut = (n: number): number => Math.floor(n * 64) / 64
  const edges = (axis: 0 | 1, scale: number, offset: number): (readonly [from: number, to: number])[] =>
    boxes.map(props => {
      const [at, long, cell] = axis === 0 ? [props.left, props.width, 7.2] : [props.top, props.height, 16]
      const from = offset + cut(Number(Number(at).toFixed(3)) * cell * scale)
      return [Math.round(from), Math.round(from + cut(Number(long) * cell * scale))]
    })
  const apart: string[] = []
  let touching = 0
  for (const axis of [0, 1] as const) {
    const other = axis === 0 ? 1 : 0
    const pairs = parts.flatMap((one, i) =>
      parts.flatMap((next, j) => (one[axis] + one[axis + 2 as 2 | 3] === next[axis] && one[other] < next[other] + next[other + 2 as 2 | 3] && next[other] < one[other] + one[other + 2 as 2 | 3] ? [[i, j] as const] : [])),
    )
    touching += pairs.length
    for (const scale of [1, 1.25, 1.5, 1.75, 2, 2.5]) {
      for (let offset = 0; offset < 1; offset += 1 / 16) {
        const all = edges(axis, scale, offset)
        pairs.forEach(([i, j]) => (all[i]?.[1] ?? 0) < (all[j]?.[0] ?? 0) && apart.push(`${scale * 100}% ${JSON.stringify(parts[i])} ${JSON.stringify(parts[j])}`))
      }
    }
  }
  expect([touching > 30, apart.slice(0, 3)]).toEqual([true, []])
})
