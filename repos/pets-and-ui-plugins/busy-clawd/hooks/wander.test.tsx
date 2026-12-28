import type { ClientPointerEvent } from 'claude-code'
import { expect } from 'claude-code/testing'

import type { Doing } from '../types'
import { isGreeting, press, step } from './clicks'
import { IDLES, OWN } from './idles'
import { begin, betweenOf, dropOf, hear, idleOf, isAway, move, tick, timeOf } from './motion'
import type { Live } from './motion'
import { test } from './patient'
import { frame, HEIGHT, HELPER_WIDTH, PER_COLUMN, PER_ROW, WIDTH } from './scenes'
import type { Part } from './scenes'
import { everyoneFrom } from './wardrobe'

// Two of his idles take him out of his own place, to where the minis would be.

const CLAY = '#d97757'
const ROOM = 5
const WANDERS = IDLES.flatMap(({ name, at }, which) => (at === undefined ? [] : [{ name, at, which }]))
const doing = (what: Partial<Doing> = {}): Doing => ({ act: 'idle', task: null, computer: 0, helpers: [], born: 9, ...what })
const bodyOf = (parts: readonly Part[]): Part | undefined => parts.findLast(([, , w, , color]) => w === 24 && color === CLAY)
const draw = (live: Live, room = ROOM): Part[] =>
  frame(live.scene, timeOf(live), live.computer, live.shown, { helpers: live.helpers, room }, dropOf(live), idleOf(live), false, betweenOf(live))
const isInside = (parts: readonly Part[], room: number): boolean =>
  parts.every(([x, y, w, h]) => x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= WIDTH + room * HELPER_WIDTH && y + h <= HEIGHT)
/** One of him, some way into an idle, and what moves him on by a frame. */
const at = (which: number, t: number, room = ROOM): { live: Live; next: () => Part[] } => {
  const live = begin(doing())
  live.idle = { which, t, free: room * HELPER_WIDTH }
  let i = 0
  const next = (): Part[] => {
    if (i++ % 3 === 0) tick(live, false, room)
    move(live, room, false)
    step(live, false)
    return draw(live, room)
  }
  return { live, next }
}
/** A moment at which he is as far off as he gets. */
const farthest = ({ at: where }: (typeof WANDERS)[number]): number =>
  Array.from({ length: 110 }, (_, t) => t).reduce((best, t) => (where(t, ROOM * HELPER_WIDTH) < where(best, ROOM * HELPER_WIDTH) ? t : best), 0)

test('he wanders off as far as there is room, never past it or in a jump, and comes home', () => {
  expect(WANDERS.map(({ name }) => name)).toEqual(['Moonwalks', 'Trips over nothing'])
  for (const { name, which } of WANDERS) {
    for (let room = 0; room <= ROOM; room++) {
      const { live, next } = at(which, 0, room)
      const home = room * HELPER_WIDTH + 24
      let last = home
      let least = home
      while (live.idle !== undefined) {
        const parts = next()
        const [x = -99] = bodyOf(parts) ?? []
        expect([name, room, live.idle?.t, isInside(parts, room), Math.abs(x - last) <= 5]).toEqual([name, room, live.idle?.t, true, true])
        last = x
        least = Math.min(least, x)
      }
      expect([name, room, last, home - least > OWN]).toEqual([name, room, home, room > 0])
    }
  }
})

test('he only sets off when no mini is there, and knows how far he can go', () => {
  for (const [helpers, room, free] of [[[], 3, 3 * HELPER_WIDTH], [[1], 3, 0], [[], 0, 0]] as const) {
    const live = begin(doing({ helpers: [...helpers] }))
    live.untilIdle = 0
    tick(live, true, room)
    expect(live.idle?.free).toBe(free)
  }
})

test('an agent that starts while he is at it waits until he is home, so that he never walks into its mini', () => {
  for (const { name, which } of WANDERS) {
    for (let t = 0; t < 110; t += 3) {
      const { live, next } = at(which, t, 2)
      hear(live, doing({ helpers: [0] }))
      let isUp = false
      for (let i = 0; i < 400; i++) {
        const [x = 0] = bodyOf(next()) ?? []
        isUp = live.helpers[0]?.isHidden === false
        // It has the place right beside his own, but for the last two pixels of that.
        if (isUp && x - 4 < 2 * HELPER_WIDTH - 2) expect([name, t, i, x]).toBe('clear of the mini')
      }
      expect([name, t, isUp]).toEqual([name, t, true])
    }
  }
})

test('called away from far off he goes down where he is, and comes up where he is wanted', () => {
  for (const wander of WANDERS) {
    for (const act of ['think', 'ponder', 'command', 'team', 'compact', 'spent'] as const) {
      const { live, next } = at(wander.which, farthest(wander))
      const [from = 0] = bodyOf(next()) ?? []
      expect([wander.name, act, isAway(live)]).toEqual([wander.name, act, true])
      hear(live, doing({ act, helpers: act === 'team' ? [3] : [] }))
      let frames = 0
      while (live.scene !== act) {
        const parts = next()
        frames += 1
        const body = live.scene === act ? undefined : bodyOf(parts)
        // Never dragged along, and no mini comes up under him.
        if (body !== undefined) expect([wander.name, act, frames, Math.abs(body[0] - from) <= 5]).toEqual([wander.name, act, frames, true])
        if (live.scene !== act) expect([act, live.helpers.every(({ risen }) => risen === 0)]).toEqual([act, true])
      }
      expect([wander.name, act, frames <= 15, live.idle]).toEqual([wander.name, act, true, undefined])
      for (let i = 0; i < 40; i++) expect([wander.name, act, isInside(next(), ROOM)]).toEqual([wander.name, act, true])
      if (act === 'team') expect(live.helpers.every(({ risen }) => risen > 0)).toBe(true)
    }
  }
})

test('the little terminal stays up while he comes back from far off to think on his feet', () => {
  for (const wander of WANDERS) {
    const { live, next } = at(wander.which, farthest(wander))
    live.doing = doing({ shell: 'running' })
    live.leftOn = { risen: 13, ducked: 0, age: 0, how: 'running' }
    hear(live, doing({ act: 'ponder', shell: 'running' }))
    for (let i = 0; i < 40; i++) {
      next()
      expect([wander.name, i, live.leftOn?.ducked]).toEqual([wander.name, i, 0])
    }
    expect(live.scene).toBe('ponder')
  }
})

test('near enough to home, he hurries back on foot', () => {
  for (const { name, which } of WANDERS) {
    const { live, next } = at(which, 12)
    live.idle = { which, t: 12, free: 0 }
    hear(live, doing({ act: 'ponder' }))
    for (let i = 0; i < 20; i++) {
      next()
      expect([name, live.swap]).toEqual([name, undefined])
    }
    expect([name, live.scene]).toEqual([name, 'ponder'])
  }
})

test('a click finds him wherever he is, and the right button too', () => {
  for (const wander of WANDERS) {
    for (const button of ['left', 'right'] as const) {
      const { live, next } = at(wander.which, farthest(wander))
      const [x = 0, y = 0] = bodyOf(next()) ?? []
      let opened = 0
      const fine = { x: (x + 12) / PER_COLUMN, y: (y + 1) / PER_ROW }
      press(live, ROOM, { type: 'down', button, x: Math.floor(fine.x), y: Math.floor(fine.y), fine } as ClientPointerEvent, () => draw(live), () => (opened += 1))
      expect([wander.name, button, x < ROOM * HELPER_WIDTH, isGreeting(live), opened]).toEqual([wander.name, button, true, button === 'left', button === 'right' ? 1 : 0])
    }
  }
})

test('he moonwalks in a fedora, unless he has something on his head already', () => {
  const which = IDLES.findIndex(({ name }) => name === 'Moonwalks')
  const hasFedora = (him: object): boolean =>
    frame('idle', 0, 0, undefined, undefined, 0, { which, t: 50 }, false, { outfit: everyoneFrom({ him }).him, cap: 0 }).some(([, , w, h, color]) => w === 28 && h === 2 && color === '#4a4a52')
  expect([{}, { clothes: 'suit' }, { hat: 'bowler' }, { clothes: 'ghost' }].map(hasFedora)).toEqual([true, true, false, false])
})

test('when he trips he ends up flat on the floor, lies there, and gets up again', () => {
  const which = IDLES.findIndex(({ name }) => name === 'Trips over nothing')
  for (const room of [0, ROOM]) {
    const tops = Array.from({ length: 111 }, (_, t) => bodyOf(frame('idle', 0, 0, undefined, { helpers: [], room }, 0, { which, t, free: room * HELPER_WIDTH }))?.[1])
    // Half as high as he stands, for the best part of a second.
    expect([room, Math.max(...tops.map(top => top ?? 0)), tops.filter(top => top === 40).length >= 8, tops.at(-1)]).toEqual([room, 40, true, 28])
  }
})

test('whatever he passes the time with, his eyes and his smile stay on his face', () => {
  IDLES.forEach(({ name, lasts }, which) => {
    for (let t = 0; t < lasts; t += 1 / 3) {
      const parts = frame('idle', 100, 0, undefined, { helpers: [], room: 0 }, 0, { which, t, free: 0 })
      const [side = 0, top = 0] = bodyOf(parts) ?? []
      const eyes = parts.filter(([x, y, w, h, color]) => color === '#1f1e1d' && w <= 4 && h <= 4 && x + w > side && x < side + 24 && y > top && y < top + 12)
      expect([name, t, eyes.filter(([x, , w]) => x < side || x + w > side + 24)]).toEqual([name, t, []])
    }
  })
})
