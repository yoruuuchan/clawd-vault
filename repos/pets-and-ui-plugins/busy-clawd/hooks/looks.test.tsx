import type { EngineInterface, On } from 'claude-code'
import { expect } from 'claude-code/testing'

import type { Doing, Everyone, Look } from '../types'
import { greet, isGreeting, press, step, typing } from './clicks'
import { begin, betweenOf, dropOf, DUCK, FRAMES_PER_TICK, hear, idleOf, isMoving, LOOKS, move, nextLook, stillOf, tick, timeOf } from './motion'
import type { Live, Mini } from './motion'
import { test } from './patient'
import { deliver } from './post'
import { register } from './register'
import { frame, HEIGHT, HELPER_WIDTH, MOST_HELPERS, PER_COLUMN, PER_ROW, WIDTH } from './scenes'
import type { Part } from './scenes'
import { NOBODY } from './wardrobe'

// The five looks his helpers go by: who gets which, and how a helper puts on something else.

const CLAY = '#d97757'
const HAT: Look = { hat: 'santa' }
const SUIT: Look = { clothes: 'suit' }
const GLASS: Look = { accessory: 'monocleChain' }
const ALL: Look = { hat: 'santa', clothes: 'suit' }
const FIVE: Everyone = { him: {}, minis: [HAT, SUIT, GLASS, ALL, {}] }
const doing = (helpers: number[], more: Partial<Doing> = {}): Doing => ({ act: 'team', task: 'reply', computer: 2, helpers, born: 99, ...more })
/** Frames from the one it goes down in to the one it is up again in. */
const CHANGES = DUCK + 13

// ---- All of them, played the way `clawd.tsx` plays them ----

type Troupe = { live: Live; tell: (now: Doing) => void; next: () => Part[]; run: (frames: number, see?: (parts: Part[]) => void) => Part[]; until: (is: () => boolean, most?: number) => number; mini: (id: number) => Mini; click: (id: number) => void; room: (now: number) => void }
const troupe = (start: Doing, everyone = NOBODY, room = MOST_HELPERS, isStill = false): Troupe => {
  const live = begin(start, everyone)
  for (const { lids } of [live, ...live.helpers]) Object.assign(lids, { shut: 0, next: 1e9 })
  let frames = 0
  const now = (): Part[] => {
    const helpers = isStill ? live.helpers.map(helper => ({ ...helper, age: 60, isBlinking: false })) : typing(live)
    greet(live, isStill)
    return frame(live.scene, isStill ? 18 : timeOf(live), live.computer, live.shown, { helpers, room }, dropOf(live), isStill ? undefined : idleOf(live), false, isStill ? stillOf(live) : betweenOf(live))
  }
  const next = (): Part[] => {
    frames = (frames + 1) % FRAMES_PER_TICK
    if (frames === 0) tick(live, false)
    deliver(live, room, isStill)
    move(live, room, isStill)
    step(live, isStill)
    return now()
  }
  const mini = (id: number): Mini => {
    const one = live.helpers.find(helper => helper.id === id)
    if (one === undefined) throw new Error(`no mini ${id}`)
    return one
  }

  return {
    live,
    tell: now => hear(live, now),
    next,
    run: (count, see) => {
      for (let i = 0; i < count; i++) see === undefined ? next() : see(next())
      return now()
    },
    until: (is, most = 400) => {
      for (let i = 0; i < most; i++) {
        if (is()) return i
        next()
      }
      throw new Error('it never came to that')
    },
    mini,
    click: id => {
      const at = { x: ((room - 1 - mini(id).place) * HELPER_WIDTH + 7) / PER_COLUMN, y: 42 / PER_ROW }
      press(live, room, { type: 'down', button: 'left', x: Math.floor(at.x), y: Math.floor(at.y), fine: at }, now)
    },
    room: count => void (room = count),
  }
}
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
const isInside = (parts: readonly Part[], width: number): boolean => parts.every(([x, y, w, h]) => w > 0 && h > 0 && x >= 0 && y >= 0 && x + w <= width && y + h <= HEIGHT)
const looksOf = ({ helpers }: Live): number[] => helpers.map(({ look }) => look)
/** What there is of the mini at a place. */
const at = (parts: readonly Part[], place: number, room = MOST_HELPERS): Part[] => parts.filter(([x]) => x >= (room - 1 - place) * HELPER_WIDTH && x < (room - place) * HELPER_WIDTH)
const wearing = (everyone: Everyone, look: number, now: Look): Everyone => ({ ...everyone, minis: everyone.minis.map((one, i) => (i === look ? now : one)) as unknown as Everyone['minis'] })

// ---- Who gets which ----

test('the next one gets the first look that nobody there has, and once all are taken they go round again', () => {
  expect([[], [0], [1], [0, 1, 3], [4, 3, 2, 1], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4, 0], [0, 2, 3, 4, 0], [0, 1, 2, 3, 4, 0, 1, 2, 3, 4]].map(taken => nextLook(taken))).toEqual([0, 1, 0, 2, 0, 0, 1, 1, 0])
  // Back again, one gets its own, unless somebody has it by now.
  expect([nextLook([], [], 3), nextLook([0, 1], [], 3), nextLook([3], [], 3), nextLook([], [3], 3), nextLook([0, 1, 2, 3, 4], [], 3), nextLook([0, 1, 2, 3, 4, 3], [], 3)]).toEqual([3, 3, 0, 0, 3, 0])
  // With only the look of one on the way out to be had, that is the one, whoever else has which.
  expect([nextLook([0, 1, 2, 4], [3]), nextLook([0, 1, 3], [2, 4]), nextLook([0, 1], [2])]).toEqual([3, 2, 3])
  const live = begin(doing([]))
  for (const [helpers, looks] of [[[1], [0]], [[1, 2, 3], [0, 1, 2]], [[2, 3, 4, 5, 6, 7], [0, 1, 2, 3, 4, 0, 1]]] as const) {
    hear(live, doing([...helpers]))
    // The first has yet to leave, so its look is still taken.
    expect([helpers, looksOf(live)]).toEqual([helpers, looks])
  }
})

type Hook = ($: EngineInterface, e: object, next: (e: object) => unknown) => unknown
/** His hooks with just enough of an engine around them, and a clock. */
const engine = () => {
  const hooks = new Map<string, Hook>()
  register(((event: string, ...rest: unknown[]) => void hooks.set(event, rest.at(-1) as Hook)) as unknown as On, {} as never)
  const held = new Map<string, { value: unknown; version: number }>()
  let now = 1_000_000
  let waits: { due: number; run: () => void }[] = []
  let listed: { id: string; status: string; name?: string }[] = []
  const $ = {
    state: {
      get: async ({ key }: { key: string }) => held.get(key) ?? { value: undefined, version: 0 },
      set: async ({ key }: { key: string }, value: unknown) => (held.set(key, { value, version: (held.get(key)?.version ?? 0) + 1 }), { isSet: true, version: 1 }),
    },
    clock: {
      now: async () => now,
      after: (ms: number, run: () => void) => {
        const wait = { due: now + ms, run }
        waits.push(wait)
        return { cancel: () => void (waits = waits.filter(one => one !== wait)) }
      },
    },
    agent: { list: async () => listed },
    store: { get: async () => undefined, set: async () => undefined },
  } as unknown as EngineInterface
  const rest = async (): Promise<void> => {
    for (let i = 0; i < 200; i++) await Promise.resolve()
  }
  const call = async (event: string, e: object = {}, beneath: () => unknown = () => ({})): Promise<void> => {
    await hooks.get(event)?.($, e, beneath)
    await rest()
  }
  const crew = (): Doing => held.get('crew')?.value as Doing

  return {
    call,
    crew,
    waits: () => waits.length,
    list: (now: typeof listed) => void (listed = now),
    starts: (id: string) => call('turn.start', { turnId: id, agentId: id, text: '' }),
    ends: (id: string, reason = 'answer') => call('turn.complete', { turnId: id, agentId: id, reason, answer: '' }),
    pass: async (ms: number): Promise<void> => {
      now += ms
      const due = waits.filter(wait => wait.due <= now)
      waits = waits.filter(wait => wait.due > now)
      due.forEach(({ run }) => run())
      await rest()
    },
    /** The look of everyone at work, in the order they started. */
    looks: () => crew().helpers.map(id => crew().looks?.find(one => one.id === id)?.look),
  }
}

test('an agent keeps its look for as long as it is there, whoever else comes and goes, and its look is free again once it has left', async () => {
  const { call, starts, ends, pass, looks, waits } = engine()
  await call('session.start')
  await call('turn.start', { turnId: 't', text: '' })
  for (const id of ['a', 'b', 'c', 'd']) await starts(id)
  expect(looks()).toEqual([0, 1, 2, 3])
  await ends('b')
  // It is still saying goodbye, so its look is not free yet.
  await starts('e')
  expect(looks()).toEqual([0, 2, 3, 4])
  await pass(4000)
  await starts('f')
  expect(looks()).toEqual([0, 2, 3, 4, 1])
  // More than five, and they go round again.
  await starts('g')
  await starts('h')
  expect(looks()).toEqual([0, 2, 3, 4, 1, 0, 1])
  // Several turns of the same agent are still the same agent.
  await starts('a')
  expect(looks()).toEqual([0, 2, 3, 4, 1, 0, 1])
  await ends('c')
  await pass(4000)
  await starts('i')
  expect(looks()).toEqual([0, 3, 4, 1, 0, 1, 2])
  for (const id of ['a', 'd', 'e', 'f', 'g', 'h', 'i']) await ends(id, id === 'd' ? 'error' : 'answer')
  // However many leave at once, few timers wait for it.
  expect(waits() <= LOOKS + 1).toBe(true)
  await pass(4000)
  await starts('j')
  expect(looks()).toEqual([0])
  await ends('j')
  await pass(4000)
})

test('woken again an agent has the look it had, still leaving or long gone, unless somebody else has it by then', async () => {
  const { call, starts, ends, pass, looks } = engine()
  await call('session.start')
  await call('turn.start', { turnId: 't', text: '' })
  for (const id of ['k', 'l', 'm']) await starts(id)
  expect(looks()).toEqual([0, 1, 2])
  await ends('m')
  await starts('m')
  expect(looks()).toEqual([0, 1, 2])
  await ends('m')
  await ends('k')
  await pass(4000)
  await starts('m')
  expect(looks()).toEqual([1, 2])
  await starts('n')
  await starts('k')
  expect(looks()).toEqual([1, 2, 0, 3])
  for (const id of ['k', 'l', 'm', 'n']) await ends(id)
  await pass(4000)
})

test('one that only comes back to read a message has a look of its own meanwhile', async () => {
  const { call, starts, ends, pass, looks, crew, list } = engine()
  await call('session.start')
  await call('turn.start', { turnId: 't', text: '' })
  await starts('o')
  await starts('p')
  await ends('o')
  await pass(4000)
  await starts('q')
  expect(looks()).toEqual([1, 0])
  list([{ id: 'o', status: 'completed' }, { id: 'p', status: 'running' }, { id: 'q', status: 'running' }])
  await call('session.send', { to: 'o', origin: { kind: 'model' } }, () => ({ isDelivered: true }))
  const { mail, looks: all } = crew()
  expect(all?.find(({ id }) => id === mail?.at(-1)?.to)?.look).toBe(2)
  await starts('r')
  expect(looks()).toEqual([1, 0, 3])
  list([])
  for (const id of ['p', 'q', 'r']) await ends(id)
  await pass(9000)
})

test('with a hundred agents one after the other only the latest are remembered', async () => {
  const { call, starts, ends, pass, crew } = engine()
  await call('session.start')
  for (let i = 0; i < 100; i++) {
    await starts(`z${i}`)
    await ends(`z${i}`)
    if (i % 3 === 0) await pass(2000)
  }
  expect((crew().looks?.length ?? 99) <= 24 + LOOKS + 1).toBe(true)
  await pass(9000)
})

test('walking up as others leave, drawn anew, resized or with less room, a mini goes on in the same look', () => {
  const looks = [{ id: 7, look: 3 }, { id: 8, look: 0 }, { id: 9, look: 2 }]
  const one = troupe(doing([7, 8, 9], { looks }), FIVE)
  one.run(30)
  expect(looksOf(one.live)).toEqual([3, 0, 2])
  one.tell(doing([8, 9], { looks }))
  one.run(150)
  expect([looksOf(one.live), one.live.helpers.map(({ place }) => place), one.live.helpers.map(({ wears }) => wears)]).toEqual([[0, 2], [0, 1], [HAT, GLASS]])
  expect(looksOf(begin(doing([8, 9], { looks }), FIVE))).toEqual([0, 2])
  for (const room of [0, 1, 5]) {
    one.room(room)
    one.run(60)
    expect([room, looksOf(one.live), one.live.helpers.map(({ wears }) => wears)]).toEqual([room, [0, 2], [HAT, GLASS]])
  }
  // Without word of who has which, as from an older version, they take the first that are free.
  expect(looksOf(begin(doing([7, 8, 9]), FIVE))).toEqual([0, 1, 2])
})

// ---- Putting on something else ----

test('a mini whose look changes ducks and comes up in it, and nobody else so much as notices', () => {
  const [some, twin] = [troupe(doing([0, 1, 2])), troupe(doing([0, 1, 2]))]
  for (const one of [some, twin]) one.run(60)
  some.live.wants = wearing(NOBODY, 1, HAT)
  expect(some.until(() => some.mini(1).changing !== undefined)).toBe(1)
  twin.next()
  let down = 0
  for (let i = 0; i < CHANGES + 30; i++) {
    const [mini, parts, others] = [some.mini(1), some.next(), twin.next()]
    // Whoever is beside it, and he himself.
    for (const place of [0, 2]) expect([i, place, same(at(parts, place), at(others, place))]).toEqual([i, place, true])
    expect([i, same(parts.filter(([x]) => x >= MOST_HELPERS * HELPER_WIDTH), others.filter(([x]) => x >= MOST_HELPERS * HELPER_WIDTH))]).toEqual([i, true])
    // In the new only from when nothing of it is to be seen.
    if (at(parts, 1).length === 0) down += 1
    if (mini.changing !== undefined) expect([i, mini.changing, mini.wears]).toEqual([i, mini.changing, mini.changing >= DUCK ? HAT : {}])
    // Its work goes on.
    expect(mini.age).toBe(twin.mini(1).age)
  }
  expect([down >= 1, some.mini(1).changing, some.mini(1).drop, some.mini(1).wears, isMoving(some.live)]).toEqual([true, undefined, 0, HAT, false])
})

test('it goes down and comes up a little at a time, stays in its place, and shows nothing of itself as it changes, dressed or not', () => {
  for (const [from, to] of [[{}, ALL], [ALL, {}], [HAT, SUIT]] as const) {
    const one = troupe(doing([0]), wearing(NOBODY, 0, from))
    one.run(60)
    one.live.wants = wearing(NOBODY, 0, to)
    let was = 0
    one.until(() => one.mini(0).changing !== undefined)
    one.run(CHANGES + 3, () => {
      const { changing, place, risen } = one.mini(0)
      // As far as it can be seen: at 16 it is gone.
      const drop = Math.min(16, one.mini(0).drop ?? 0)
      expect([from, changing, Math.abs(drop - was) <= 12, place, risen]).toEqual([from, changing, true, 0, 13])
      if (changing === DUCK) expect([from, drop >= 16]).toEqual([from, true])
      was = drop
    })
    expect([from, was, one.mini(0).wears]).toEqual([from, 0, to])
  }
})

test('all five at once, and a change of mind on the way, end in what was last picked', () => {
  const one = troupe(doing([0, 1, 2, 3, 4]))
  one.run(60)
  one.live.wants = FIVE
  one.run(3)
  one.live.wants = { ...FIVE, minis: [SUIT, SUIT, SUIT, SUIT, SUIT] }
  for (const frames of [4, DUCK, 12]) {
    one.run(frames)
    one.live.wants = { ...one.live.wants, minis: [...one.live.wants.minis].reverse() as unknown as Everyone['minis'] }
  }
  one.live.wants = FIVE
  one.run(3 * CHANGES)
  expect([one.live.helpers.map(({ wears }) => wears), one.live.helpers.some(({ changing }) => changing !== undefined), isMoving(one.live)]).toEqual([FIVE.minis, false, false])
})

test('out of sight it has the new on at once, and one that is coming up gets up first', () => {
  const one = troupe(doing([0, 1, 2]), NOBODY, 1)
  one.run(30)
  one.live.wants = FIVE
  one.next()
  // There is only room for the first.
  expect(one.live.helpers.map(({ wears, changing }) => [wears, changing])).toEqual([[{}, 1], [SUIT, undefined], [GLASS, undefined]])
  one.room(5)
  one.until(() => one.mini(2).risen > 3)
  one.live.wants = NOBODY
  one.until(() => one.mini(2).changing !== undefined)
  expect(one.mini(2).risen).toBe(13)
  one.run(2 * CHANGES)
  expect(one.live.helpers.map(({ wears }) => wears)).toEqual([{}, {}, {}])
})

test('one that has finished says goodbye in what it has on, and does not come up again only to show something new', () => {
  for (const how of [undefined, 'failed', 'stopped'] as const) {
    const cut = how === undefined ? {} : { cut: [{ id: 1, how }] }
    // Told to change once it is leaving, it leaves as ever.
    const [one, twin] = [troupe(doing([0, 1])), troupe(doing([0, 1]))]
    for (const some of [one, twin]) {
      some.run(60)
      some.tell(doing([0], cut))
      some.run(5)
    }
    one.live.wants = wearing(NOBODY, 1, ALL)
    for (let i = 0; i < 160; i++) expect([how, i, same(one.next(), twin.next())]).toEqual([how, i, true])
    expect(one.live.helpers.length).toBe(1)
    // At every point of changing it may finish.
    for (let wait = 1; wait < CHANGES; wait++) {
      const some = troupe(doing([0, 1]))
      some.run(60)
      some.live.wants = wearing(NOBODY, 1, ALL)
      some.until(() => some.mini(1).changing === wait)
      some.tell(doing([0], cut))
      let isBack = false
      const frames = some.until(() => {
        const mini = some.live.helpers.find(({ id }) => id === 1)
        if (mini === undefined) return true
        some.next()
        isBack ||= mini.changing === undefined && mini.ducked === 0
        return false
      }, 200)
      // Before it is down it just goes, and on its way up it says goodbye as ever, and takes no longer over it.
      expect([how, wait, isBack, frames <= (wait < DUCK ? DUCK + 1 : how === undefined ? 50 : 82)]).toEqual([how, wait, wait >= DUCK, true])
    }
  }
})

test('woken again just as it goes down to change it comes up as ever', () => {
  for (let wait = 1; wait < DUCK; wait++) {
    const one = troupe(doing([0, 1]))
    one.run(60)
    one.live.wants = wearing(NOBODY, 1, ALL)
    one.until(() => one.mini(1).changing === wait)
    one.tell(doing([0]))
    if (wait > 1) one.tell(doing([0, 1]))
    else {
      one.next()
      one.tell(doing([0, 1]))
    }
    one.run(60)
    expect([wait, one.live.helpers.length, one.mini(1).leaving, one.mini(1).drop, one.mini(1).wears]).toEqual([wait, 2, undefined, 0, ALL])
  }
})

/** Tells him a plane or a call to a mini is due: `turn` 0 for a plane, 1 for a call. */
const WAYS = [[0, 'plane'], [1, 'call']] as const
test('a message on its way to it comes first, and one sent while it changes gets there just the same', () => {
  for (const [turn, way] of WAYS) {
    const mail = [{ id: 2 + turn, way: 'out' as const }]
    const sent = [...mail, { id: 3 + turn, way: 'out' as const, to: 1 }]
    /** When it is read, and until when, counted from when it was sent. */
    const reads = (one: Troupe): [number, number] => {
      const from = one.until(() => one.mini(1).reads !== undefined)
      return [from, from + one.until(() => one.mini(1).reads === undefined)]
    }
    const alone = troupe(doing([0, 1], { act: 'think', mail }))
    alone.run(60)
    alone.tell(doing([0, 1], { act: 'think', mail: sent }))
    alone.next()
    expect(alone.live.show?.way ?? way).toBe(way)
    const usual = reads(alone)
    for (const wait of [0, 1, 10, 30, usual[0] - 5, usual[0] + 5]) {
      const one = troupe(doing([0, 1], { act: 'think', mail }))
      one.run(60)
      one.tell(doing([0, 1], { act: 'think', mail: sent }))
      one.next()
      let frames = 0
      const until = (is: () => boolean): void => {
        one.until(() => {
          if (frames === wait) one.live.wants = wearing(NOBODY, 1, ALL)
          if (is()) return true
          frames += 1
          // Not while it is awaited or read.
          expect([way, wait, frames, one.mini(1).changing]).toEqual([way, wait, frames, undefined])
          return false
        })
      }
      until(() => one.mini(1).reads !== undefined)
      const from = frames
      until(() => one.mini(1).reads === undefined)
      expect([way, wait, from, frames]).toEqual([way, wait, ...usual])
      one.run(CHANGES + 4)
      expect([way, wait, one.mini(1).wears, one.mini(1).drop]).toEqual([way, wait, ALL, 0])
    }
    for (let wait = 1; wait < CHANGES; wait += 2) {
      const one = troupe(doing([0, 1], { act: 'think', mail }))
      one.run(60)
      one.live.wants = wearing(NOBODY, 1, ALL)
      one.until(() => one.mini(1).changing === wait)
      one.tell(doing([0, 1], { act: 'think', mail: sent }))
      one.next()
      expect([way, wait, reads(one)]).toEqual([way, wait, usual])
      expect([way, wait, one.mini(1).wears, one.mini(1).drop, one.live.planes.length]).toEqual([way, wait, ALL, 0, 0])
    }
  }
})

test('one that had left and only comes back for a message comes in what it is to wear', () => {
  const one = troupe(doing([0], { act: 'think', mail: [{ id: 2, way: 'out' }], looks: [{ id: 0, look: 0 }, { id: 5, look: 3 }] }), FIVE)
  one.run(30)
  one.tell(doing([0], { act: 'think', mail: [{ id: 3, way: 'out', to: 5 }], looks: [{ id: 0, look: 0 }, { id: 5, look: 3 }] }))
  one.until(() => one.live.helpers.some(({ id, reads }) => id === 5 && reads !== undefined))
  expect([one.mini(5).look, one.mini(5).wears]).toEqual([3, ALL])
  one.live.wants = NOBODY
  one.until(() => !one.live.helpers.some(({ id }) => id === 5))
  one.run(CHANGES)
  expect(one.mini(0).wears).toEqual({})
})

test('clicked as it changes, or changing as it waves, a mini is never left with its arm up or a smile in the air', () => {
  const wave = troupe(doing([0, 1]))
  for (let wait = 0; wait < 60; wait += 4) {
    const one = troupe(doing([0, 1]))
    one.run(60)
    one.click(1)
    one.run(wait)
    one.live.wants = wearing(NOBODY, 1, ALL)
    let isDown = false
    one.run(CHANGES + 6, parts => {
      const its = at(parts, 1)
      isDown ||= its.length === 0
      // Its smile is on its face: never without it.
      const body = its.find(([, , w, , color]) => w === 12 && color === CLAY)
      const dots = its.filter(([, , w, h, color]) => w === 1 && h === 1 && color === '#1f1e1d')
      expect([wait, body !== undefined || dots.length === 0]).toEqual([wait, true])
      // The other one is not touched by any of it.
      const [left] = at(parts, 0).filter(([, , w, , color]) => w === 12 && color === CLAY)
      expect([wait, left !== undefined]).toEqual([wait, true])
    })
    expect([wait, isDown, isGreeting(one.live), one.mini(1).wears]).toEqual([wait, true, false, ALL])
  }
  wave.run(60)
  wave.live.wants = wearing(NOBODY, 1, ALL)
  wave.run(6)
  wave.click(1)
  expect(isGreeting(wave.live)).toBe(false)
})

test('with motion turned down they simply have it on, also when it is turned down half way', () => {
  const still = troupe(doing([0, 1, 2]), NOBODY, 5, true)
  still.run(5)
  still.live.wants = FIVE
  still.next()
  expect(still.live.helpers.map(({ wears, drop, changing }) => [wears, drop, changing])).toEqual([HAT, SUIT, GLASS].map(look => [look, 0, undefined]))
  for (const wait of [2, DUCK, DUCK + 5]) {
    const one = troupe(doing([0]))
    one.run(60)
    one.live.wants = FIVE
    one.run(wait)
    move(one.live, 5, true)
    expect([wait, one.mini(0).wears, one.mini(0).drop, one.mini(0).changing]).toEqual([wait, HAT, 0, undefined])
  }
})

test('nobody changing, and nothing on, every mini moves and looks as it always did', () => {
  // The same agents come, go, fail and are written to, once with word of looks nobody has anything on for, and once without.
  const looks = Array.from({ length: 12 }, (_, id) => ({ id, look: (id * 3) % 5 }))
  const acts: [number, number[], Partial<Doing>][] = [[40, [0], {}], [30, [0, 1, 2], {}], [80, [1, 2], {}], [20, [1, 2, 3, 4, 5, 6], {}], [90, [2, 3, 4, 5, 6], { cut: [{ id: 1, how: 'failed' }] }], [30, [2, 3, 4, 5, 6], { act: 'think', mail: [{ id: 1, way: 'out', to: 3 }] }], [200, [3], {}], [60, [], { act: 'think' }]]
  const [plain, told] = [troupe(doing([])), troupe(doing([], { looks }))]
  for (const { lids } of [plain.live, told.live]) Object.assign(lids, { shut: 0, next: 1e9 })
  for (const [frames, helpers, more] of acts) {
    plain.tell(doing(helpers, more))
    told.tell(doing(helpers, { ...more, looks }))
    for (const { live } of [plain, told]) for (const { lids } of live.helpers) Object.assign(lids, { shut: 0, next: 1e9 })
    for (let i = 0; i < frames; i++) {
      const [a, b] = [plain.next(), told.next()]
      expect([helpers, i, same(a, b), isInside(a, WIDTH + MOST_HELPERS * HELPER_WIDTH)]).toEqual([helpers, i, true, true])
    }
  }
})
