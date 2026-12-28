import type { On } from 'claude-code'
import { expect } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import type { Act, Cut, Doing, Shell } from '../types'
import { ROUND } from './cases'
import { begin, betweenOf, dropOf, FINISH, hear, idleOf, isMoving, isSittingStill, move, PAUSE_FOR, stillOf, tick, timeOf } from './motion'
import type { Live } from './motion'
import { test } from './patient'
import { register } from './register'
import { COMPUTERS, frame, HEIGHT, HELPER_WIDTH, MOST_HELPERS, WIDTH } from './scenes'
import type { Helper, Part, Scene } from './scenes'

const [CLAY, RED, BLUE, GRAY, GREEN, GOLD, LINE, DARK] = ['#d97757', '#c8323c', '#6aabf1', '#7f958a', '#5fd38a', '#f2bd4b', '#9aa8a0', '#1f1e1d'] as const

// ---- What he looks like ----

const at = (act: Act, more: Partial<Doing> = {}): Doing => ({ act, task: 'reply', computer: 2, helpers: [], born: 9, ...more })
const draw = (live: Live, room: number): Part[] =>
  frame(live.scene, timeOf(live), live.computer, live.shown, { helpers: live.helpers, room }, dropOf(live), idleOf(live), false, betweenOf(live))
/** Plays a while of him, frame by frame, as he is drawn for real. It goes on where the last one stopped. */
const film = (doing: Doing, room = 0): { live: Live; tell: (now: Doing) => void; play: (tenths: number, see?: (parts: Part[], live: Live) => void) => Part[] } => {
  const live = begin(doing)
  let i = 0

  return {
    live,
    tell: now => hear(live, now),
    play: (tenths, see) => {
      let parts = draw(live, room)
      for (const end = i + tenths * 3; i < end; ) {
        if (++i % 3 === 0) tick(live)
        move(live, room, false)
        if (see === undefined) continue
        parts = draw(live, room)
        see(parts, live)
      }
      return see === undefined ? draw(live, room) : parts
    },
  }
}
const isInside = (parts: readonly Part[], width: number): boolean => parts.every(([x, y, w, h]) => x >= 0 && y >= 0 && x + w <= width && y + h <= HEIGHT)
/** Two frames, by how many of his pixels differ. */
const differenceOf = (a: readonly Part[], b: readonly Part[], width: number): number => {
  if (JSON.stringify(a) === JSON.stringify(b)) return 0
  const dots = (parts: readonly Part[]): string[] => {
    const all = Array.from({ length: width * HEIGHT }, () => '')
    for (const [x, y, w, h, color] of parts) {
      for (let j = Math.round(y); j < Math.round(y + h); j++) all.fill(color, j * width + Math.round(x), j * width + Math.round(x + w))
    }
    return all
  }
  const other = dots(b)

  return dots(a).reduce((n, color, i) => n + (color === other[i] ? 0 : 1), 0)
}
const count = (parts: readonly Part[], color: string): number => parts.filter(part => part[4] === color).reduce((sum, [, , w, h]) => sum + w * h, 0)
/** The computer he hops at, which moves all of him. */
const HOPPER = 1
/** The parts of the signal that are lit: only the dot, or that and up to three arcs. */
const DOT = 16
/** The window he has at one of the computers has a red button, higher up. */
const hasCross = (parts: readonly Part[]): boolean => count(parts.filter(([, y]) => y > 8), RED) === 20
const hasCap = (parts: readonly Part[]): boolean => parts.some(([, , w, h, color]) => w === 26 && h === 3 && color === '#f4f1ea')
/** The little terminal's screen, and nothing else, is 19 by 15. */
const hasTerminal = (parts: readonly Part[]): boolean => parts.some(([, , w, , color]) => w === 19 && color === '#0c0c0c')

test('every frame of these cases stays inside his space and small enough to draw', () => {
  for (let computer = 0; computer < COMPUTERS; computer++) {
    for (const scene of ['stuck', 'lost', 'spent', 'sleep'] as const) {
      for (let t = 0; t < 500; t += 1.5) {
        for (const by of [0.3, 0.8, 1]) {
          const between = { off: scene === 'spent' ? 0 : 1 - by, cap: by, cocoa: by, leaving: 1 - by, leftOn: { t, drop: 26 * (1 - by), how: 'running' as const } }
          const parts = frame(scene, t, computer, { act: 'stuck', t }, undefined, 0, undefined, false, between)
          expect([scene, t, by, parts.length < 150, isInside(parts, WIDTH)]).toEqual([scene, t, by, true, true])
        }
      }
    }
  }
  for (let t = 0; t < 4 * ROUND; t += 0.5) {
    for (const by of [0.1, 0.45, 0.95, 1]) {
      const parts = frame('compact', t, 0, undefined, undefined, 0, undefined, false, { press: { n: Math.floor(t / ROUND), p: t % ROUND, up: by, sat: by === 1 ? 1 : 0.4 } })
      expect([t, by, parts.length < 150, isInside(parts, WIDTH)]).toEqual([t, by, true, true])
    }
  }
  // At its fullest: five giving up beside him, a bar for two dozen, and the signal on its way over them.
  for (const room of [0, MOST_HELPERS]) {
    for (let u = 0; u < 22; u++) {
      const helpers: Helper[] = Array.from({ length: 24 }, (_, i) => ({ id: i, age: 60, place: i, leaving: u, cut: i % 2 === 0 ? 'failed' : 'stopped' }))
      const parts = frame('stuck', 24, 4, { act: 'stuck', t: 24 }, { helpers, room }, 0, undefined, false, { cover: { from: { act: 'team', t: 60 }, by: 0.5 } })
      expect([room, u, parts.length < 600, JSON.stringify(parts).length < 40000, isInside(parts, WIDTH + room * HELPER_WIDTH)]).toEqual([room, u, true, true, true])
    }
  }
})

test('none of them ever jumps, however long it lasts', () => {
  const steady = (doing: Doing, tenths: number, most: number): void => {
    const { live, play } = film(doing)
    let before = play(20)
    play(tenths, parts => {
      const jump = differenceOf(before, parts, WIDTH)
      expect([doing.act, doing.computer, live.since, jump, jump <= most]).toEqual([doing.act, doing.computer, live.since, jump, true])
      before = parts
    })
    expect(live.scene).toBe(doing.act)
  }
  // Twice through everything he does there. Two arcs of the signal going out are the most that changes at once, but for the hopping.
  for (let computer = 0; computer < COMPUTERS; computer++) steady(at('stuck', { computer }), 300, computer === HOPPER ? 260 : 110)
  steady(at('spent'), 520, 130)
  // Its last line moves up, and that is all.
  const { play } = film(at('idle', { shell: 'running' }))
  let before = play(10)
  play(25, parts => {
    const jump = differenceOf(before, parts, WIDTH)
    expect([jump, jump <= 90]).toEqual([jump, true])
    before = parts
  })
})

const AT_DESK = ['command', 'reply', 'code', 'read', 'web', 'team', 'think', 'pause'] as const
test('the signal slides over whatever was on his screen, gets through, and the next thing slides over it', () => {
  AT_DESK.forEach((from, i) => {
    const to = AT_DESK[(i + 1) % 7] ?? 'reply'
    const computer = i % COMPUTERS
    const { live, tell, play } = film(at(from, { computer }))
    let before = play(40 + i * 3)
    const scenes: Scene[] = []
    const follow = (parts: Part[]): void => {
      if (live.scene !== scenes.at(-1)) scenes.push(live.scene)
      // No more at once than a sixth of a screen sliding on, and what he does himself.
      const jump = differenceOf(before, parts, WIDTH)
      expect([from, to, live.scene, jump, jump <= (computer === HOPPER ? 420 : 250), dropOf(live)]).toEqual([from, to, live.scene, jump, true, 0])
      before = parts
    }
    tell(at('stuck', { computer }))
    expect([from, hasCross(play(60, follow)), live.scene]).toEqual([from, true, 'stuck'])
    tell(at(to, { computer }))
    let mostLit = 0
    let frames = 0
    play(20, parts => {
      follow(parts)
      if (live.scene === 'stuck') {
        frames += 1
        mostLit = Math.max(mostLit, count(parts, BLUE))
      }
    })
    // Lit to its last arc and with no cross, for long enough to see, and then he carries on.
    expect([from, to, mostLit > 120, frames <= 28, scenes, live.shown?.act]).toEqual([from, to, true, true, [from, 'stuck', to], to === 'think' || to === 'pause' ? 'reply' : to])
  })
})

test('he tries, leans in and shrugs, and sits still once he has given up, until he gets up', () => {
  const { live, tell, play } = film(at('ponder'))
  play(30)
  let ducks = 0
  tell(at('stuck'))
  play(25, () => void (ducks += dropOf(live) > 40 ? 1 : 0))
  // He sat down to it, once.
  expect([live.scene, ducks > 0 && ducks < 4]).toEqual(['stuck', true])
  const bodies = new Set<number>()
  const arms = new Set<number>()
  const lit = new Set<number>()
  play(140, parts => {
    parts.filter(([, , w, , color]) => w === 24 && color === CLAY).forEach(([x]) => bodies.add(x))
    parts.filter(([, , w, h, color]) => w === 5 && h === 4 && color === CLAY).forEach(([, y]) => arms.add(y))
    lit.add(count(parts, BLUE))
    expect(hasCross(parts)).toBe(true)
  })
  expect([bodies.size, arms.size >= 5, lit.size]).toEqual([3, true, 3])
  tell(at('lost'))
  play(20, parts => void lit.add(count(parts, BLUE)))
  expect([live.scene, lit.size]).toEqual(['lost', 3])
  const still = JSON.stringify(play(1))
  const from = live.since
  play(PAUSE_FOR - from - 5, parts => expect(JSON.stringify(parts)).toBe(still))
  expect([hasCross(play(1)), count(play(1), BLUE)]).toEqual([true, DOT])
  play(20)
  expect(live.scene).toBe('idle')
})

test('out of usage he switches off, puts on his nightcap, and neither celebrates nor idles; then he sleeps in it', () => {
  for (const from of ['command', 'stuck', 'think', 'ponder'] as const) {
    const { live, tell, play } = film(at(from, { computer: 0 }))
    play(60)
    const scenes = new Set<Scene>()
    let isDark = false
    tell(at('spent', { computer: 0 }))
    play(80, parts => {
      scenes.add(live.scene)
      expect(live.idle).toBe(undefined)
      // His screen is all dark before he goes down.
      if (dropOf(live) > 0 && dropOf(live) < 9 && live.scene === from && from !== 'ponder') {
        isDark = parts.some(([, , w, h, color]) => w === 32 && h > 15 && color === DARK)
        expect(isDark).toBe(true)
      }
      if (hasCap(parts)) expect(live.scene).toBe('spent')
    })
    expect([from, isDark, [...scenes], live.cap, live.cocoa]).toEqual([from, from !== 'ponder', [from, 'spent'], 1, 1])
    play(2900, undefined)
    expect([from, live.scene, live.idle]).toEqual([from, 'spent', undefined])
    play(60)
    expect([from, live.scene, hasCap(play(1)), live.cocoa]).toEqual([from, 'sleep', true, 0])
    // It stays on, and the next message takes it off, soon enough and before he starts to think.
    play(900)
    expect(hasCap(play(1))).toBe(true)
    tell(at('ponder', { computer: 1 }))
    let frames = 0
    let wasCapped = true
    play(20, parts => {
      if (live.scene === 'sleep') {
        frames += 1
        wasCapped = hasCap(parts)
      } else expect([hasCap(parts), dropOf(live)]).toEqual([false, 0])
    })
    // It was out of sight already, not just gone.
    expect([from, live.scene, wasCapped, frames <= FINISH + 3]).toEqual([from, 'ponder', false, true])
  }
})

test('his nightcap and cocoa come and go in small steps, and his screen comes back on if there is more to do after all', () => {
  const { live, tell, play } = film(at('command', { computer: 0 }))
  let before = play(60)
  tell(at('spent', { computer: 0 }))
  play(9)
  expect(live.off !== undefined && live.scene === 'command').toBe(true)
  before = play(1)
  tell(at('think', { computer: 0 }))
  play(20, parts => {
    const jump = differenceOf(before, parts, WIDTH)
    expect([jump, jump <= 330, dropOf(live)]).toEqual([jump, true, 0])
    before = parts
  })
  expect([live.scene, live.off]).toEqual(['think', undefined])
  // Caught at every point of a sip.
  for (let i = 0; i < 24; i += 3) {
    const scene = film(at('spent'))
    let last = scene.play(38 + i)
    scene.tell(at('ponder'))
    scene.play(6, parts => {
      const jump = differenceOf(last, parts, WIDTH)
      expect([i, jump, jump <= 400]).toEqual([i, jump, true])
      last = parts
    })
    expect([i, scene.live.scene]).toEqual([i, 'ponder'])
  }
})

const HAT = GOLD
const SMALL_CROSS = 18
test('a helper whose work comes to nothing taps, shrugs, shuts its laptop and ducks, with no hop, sparks or happy eyes', () => {
  for (const how of ['failed', 'stopped', undefined] as const) {
    const { live, tell, play } = film(at('team', { helpers: [0, 1] }), 2)
    play(300)
    const bar = (parts: readonly Part[]): Part | undefined => parts.filter(([x, , w, h]) => x > 2 * HELPER_WIDTH + 40 && h === 3 && w > 3 && w < 27).find(([, , , , color]) => color !== '#3a4742')
    const was = bar(play(1))
    tell(at('team', { helpers: [1], ...(how !== undefined && { cut: [{ id: 0, how }] }) }))
    const mine = (parts: readonly Part[]): Part[] => parts.filter(([x]) => x >= HELPER_WIDTH && x < 2 * HELPER_WIDTH)
    let frames = 0
    let [crosses, smoke, sparks, highest, lids, looks] = [0, 0, 0, 99, 0, 0]
    play(35, parts => {
      if (live.helpers.some(({ id }) => id === 0)) frames += 1
      const its = mine(parts)
      if (count(its, RED) === SMALL_CROSS) crosses += 1
      smoke += its.filter(([, , , , color]) => color === LINE).filter(([, y]) => y < 32).length
      sparks += its.filter(([, , w, , color]) => color === GOLD && w <= 1).length
      its.filter(([, , w, , color]) => color === HAT && w === 4).forEach(([, y]) => void (highest = Math.min(highest, y)))
      if (its.some(([, y, w]) => y === 45 && w === 20) && its.some(([, , w, h, color]) => color === GRAY && w === 16 && h < 8)) lids += 1
      // He looks over at it, off straight ahead to his left.
      if (parts.some(([x, , w, h, color]) => color === DARK && w === 2 && h === 4 && x === 2 * HELPER_WIDTH + 12 + 16)) looks += 1
      if (how !== undefined && live.helpers.length === 2) expect([bar(parts)?.[2], bar(parts)?.[4]]).toEqual([was?.[2], GRAY])
    })
    const isCut = how !== undefined
    expect([how, crosses > 40, smoke > 20, sparks > 0, highest >= 31, lids > 0, looks > 30 || !isCut]).toEqual([how, how === 'failed', how === 'failed', !isCut, isCut, isCut, true])
    // About 2.7 seconds in all, and as quick as ever when it finished.
    expect([how, isCut ? frames >= 74 && frames <= 84 : frames <= 50]).toEqual([how, true])
    expect(live.helpers.map(({ id, place }) => [id, place])).toEqual([[1, 0]])
  }
})

test('several can fail at once, each a little after the last, and one that is woken again goes on working', () => {
  const failed = (ids: readonly number[]): Doing['cut'] => ids.map(id => ({ id, how: 'failed' as Cut }))
  const { live, tell, play } = film(at('stuck', { helpers: [0, 1, 2, 3, 4, 5, 6] }), MOST_HELPERS)
  play(60)
  tell(at('stuck', { helpers: [], cut: failed([0, 1, 2, 3, 4, 5, 6]) }))
  let before = play(1)
  let mostHidden = 0
  const starts = new Set(live.helpers.map(({ leaving }) => Math.round(leaving ?? 0)))
  play(45, parts => {
    expect(isInside(parts, WIDTH + MOST_HELPERS * HELPER_WIDTH)).toBe(true)
    // Those who had no room never come up only to give out.
    mostHidden = Math.max(mostHidden, live.helpers.filter(({ id, risen }) => id > 4 && risen > 0).length)
    const jump = differenceOf(before, parts, WIDTH + MOST_HELPERS * HELPER_WIDTH)
    expect([jump, jump <= 700]).toEqual([jump, true])
    before = parts
  })
  expect([starts.size, mostHidden, live.helpers, live.scene, hasCross(before)]).toEqual([7, 0, [], 'stuck', true])

  const again = film(at('team', { helpers: [0, 1] }), 2)
  again.play(60)
  again.tell(at('team', { helpers: [1], cut: failed([0]) }))
  again.play(10)
  again.tell(at('team', { helpers: [1, 0] }))
  again.play(40)
  expect(again.live.helpers.map(({ id, cut, leaving }) => [id, cut, leaving])).toEqual([[0, undefined, undefined], [1, undefined, undefined]])
  // An older version says nothing about how an agent ended, so it finished.
  again.tell(at('team', { helpers: [1] }))
  expect(again.live.helpers.map(({ cut, leaving }) => [cut, leaving])).toEqual([[undefined, 0], [undefined, undefined]])
})

test('in a narrow window the call with a helper drops instead', () => {
  const helpers = (leaving: number): Helper[] => [{ id: 0, age: 60, place: 0, cut: 'failed', leaving }, { id: 1, age: 60, place: 1 }]
  const shown = (leaving: number): Part[] => frame('team', 60, 2, undefined, { helpers: helpers(leaving), room: 0 })
  expect([count(shown(-1), RED), count(shown(3), RED) > 10]).toEqual([0, true])
  expect(count(shown(3), CLAY) < count(shown(-1), CLAY)).toBe(true)
})

test('a command still running keeps a little terminal on beside him, once he has left his desk and until it is over', () => {
  for (const how of ['completed', 'failed', 'stopped'] as const) {
    const { live, tell, play } = film(at('reply', { shell: 'running' }))
    play(60, parts => expect(hasTerminal(parts)).toBe(false))
    tell(at('done', { shell: 'running' }))
    const scenes = new Set<Scene>()
    let idles = 0
    play(500, parts => {
      scenes.add(live.scene)
      if (live.idle !== undefined) idles += 1
      // Never beside his own computer.
      if (hasTerminal(parts)) expect(parts.some(([, , w]) => w >= 36)).toBe(false)
    })
    expect([[...scenes], idles > 60, hasTerminal(play(1))]).toEqual([['reply', 'done', 'idle'], true, true])
    play(3000)
    expect([live.scene, hasTerminal(play(1))]).toEqual(['sleep', true])
    // It ends, and Claude Code goes on at once: he sees how it went before he sits down.
    tell(at('think', { shell: how }))
    let [seen, green, cross] = [0, 0, 0]
    play(25, parts => {
      if (!hasTerminal(parts)) return
      seen += 1
      const its = parts.filter(([x]) => x > 74)
      green = Math.max(green, count(its, GREEN))
      cross = Math.max(cross, count(its, RED))
      expect(live.scene).toBe('sleep')
    })
    expect([how, green > 8, cross > 8, live.scene, live.leftOn]).toEqual([how, how === 'completed', how === 'failed', 'think', undefined])
    expect([how, seen >= 18 && seen <= 48]).toEqual([how, true])
  }
})

test('a command that ends while he is at his desk shows how it went once he is up, if that is not long after', () => {
  /** What there is to see of it from now on, for so long: its sign at its largest, and in how many frames. */
  const shows = ({ live, play }: ReturnType<typeof film>, tenths: number): { green: number; cross: number; seen: number } => {
    let [green, cross, seen] = [0, 0, 0]
    play(tenths, parts => {
      if (!hasTerminal(parts)) return
      expect(isInside(parts, WIDTH)).toBe(true)
      // Never beside his own computer.
      expect(parts.some(([, , w]) => w >= 36)).toBe(false)
      const its = parts.filter(([x]) => x > 74)
      seen += 1
      if (live.leftOn?.over === undefined) return
      green = Math.max(green, count(its, GREEN))
      cross = Math.max(cross, count(its, RED))
    })
    return { green, cross, seen }
  }
  for (const how of ['completed', 'failed'] as const) {
    const him = film(at('command', { shell: 'running' }))
    him.play(60)
    him.tell(at('reply', { shell: how }))
    him.play(40, parts => expect(hasTerminal(parts)).toBe(false))
    him.tell(at('done', { shell: how }))
    const { green, cross, seen } = shows(him, 80)
    expect([how, green > 8, cross > 8, seen > 30 && seen < 75]).toEqual([how, how === 'completed', how === 'failed', true])
    // Once is enough.
    expect([how, him.live.leftOn, shows(him, 300).seen]).toEqual([how, undefined, 0])
    // Off to his desk again as it is on its way up, he sees it before he sits down, and before it comes he sees it the next time.
    for (const isThere of [true, false]) {
      const busy = film(at('command', { shell: 'running' }))
      busy.play(60)
      busy.tell(at('reply', { shell: how }))
      busy.tell(at('idle', { shell: how }))
      for (let i = 0; i < 60 && (isThere ? busy.live.leftOn === undefined : busy.live.scene !== 'idle'); i++) busy.play(1)
      busy.tell(at('read', { shell: how }))
      const first = shows(busy, 30)
      expect([how, isThere, busy.live.scene, first.green > 8 || first.cross > 8]).toEqual([how, isThere, 'read', isThere])
      busy.tell(at('idle', { shell: how }))
      const next = shows(busy, 60)
      expect([how, isThere, next.green > 8, next.cross > 8]).toEqual([how, isThere, !isThere && how === 'completed', !isThere && how === 'failed'])
    }
  }
  // Long after it, nobody would know what that is about. One that was only stopped has nothing to show, nor has one if another is still running.
  for (const [how, tenths] of [['completed', 120], ['stopped', 20]] as const) {
    const him = film(at('command', { shell: 'running' }))
    him.play(60)
    him.tell(at('reply', { shell: how }))
    him.play(tenths)
    him.tell(at('done', { shell: how }))
    expect([how, shows(him, 200).seen]).toEqual([how, 0])
  }
  const him = film(at('command', { shell: 'running' }))
  him.play(60)
  him.tell(at('command', { shell: 'failed' }))
  him.play(10)
  him.tell(at('command', { shell: 'running' }))
  him.play(10)
  him.tell(at('done', { shell: 'running' }))
  const { cross, seen } = shows(him, 100)
  expect([cross, seen > 200, him.live.leftOn?.how]).toEqual([0, true, 'running'])
})

test('the little terminal sinks away on its own when he has nothing else to do, and comes back for another command', () => {
  const { live, tell, play } = film(at('idle', { shell: 'running' }))
  play(20)
  tell(at('idle', { shell: 'completed' }))
  play(30)
  expect([hasTerminal(play(1)), live.leftOn, live.scene]).toEqual([false, undefined, 'idle'])
  // Nothing brings back one that is over.
  play(100)
  expect(hasTerminal(play(1))).toBe(false)
  tell(at('idle', { shell: 'running' }))
  play(20)
  expect(hasTerminal(play(1))).toBe(true)
  // A new message: it stays while he thinks on his feet, and goes down with him.
  tell(at('ponder', { shell: 'running' }))
  play(20)
  expect([live.scene, hasTerminal(play(1))]).toEqual(['ponder', true])
  tell(at('read', { shell: 'running' }))
  play(40, parts => expect(hasTerminal(parts) && live.scene === 'read').toBe(false))
  expect([live.scene, live.leftOn]).toEqual(['read', undefined])
  // Out of usage it keeps him company too, and when nobody can tell any more it is simply gone.
  tell(at('spent', { shell: 'running' }))
  play(60)
  expect([hasCap(play(1)), hasTerminal(play(1))]).toEqual([true, true])
  tell(at('idle'))
  play(30)
  expect([live.scene, hasCap(play(1)), hasTerminal(play(1))]).toEqual(['idle', false, false])
})

/** The keys of the laptop he sits on: the only pale thing that is 3 high and wider than any keyboard but the biggest. */
const hasLaptop = (parts: readonly Part[]): boolean => parts.some(([, , w, h, color]) => color === '#c9d6ce' && w >= 46 && w <= 60 && h <= 3)
const isHappy = (parts: readonly Part[]): boolean => parts.filter(([, , w, h, color]) => w === 2 && h === 2 && color === DARK).length === 6
/** The most of him and the laptop that changes at once, as he lands on it. */
const A_LANDING = 660

test('compacting, he presses batch after batch without a seam, and only that', () => {
  const { live, tell, play } = film(at('idle'))
  let before = play(20)
  let highest = 0
  tell(at('compact'))
  const steps: number[] = []
  const follow = (parts: Part[]): void => {
    const jump = differenceOf(before, parts, WIDTH)
    // Where he only sits, nothing at all moves.
    expect([live.press?.p, jump, jump <= (isSittingStill(live) && steps.at(-1) === 0 ? 0 : A_LANDING)]).toEqual([live.press?.p, jump, true])
    steps.push(isSittingStill(live) ? 0 : 1)
    highest = Math.max(highest, dropOf(live))
    before = parts
  }
  // It comes up under him, and he sits still for a second in every round of four and a half.
  play(13 + 3 * ROUND, follow)
  expect([live.scene, highest, live.press?.n, hasLaptop(before)]).toEqual(['compact', 0, 3, true])
  const still = steps.filter(step => step === 0).length
  expect([still, still >= 78 && still <= 84]).toEqual([still, true])
  // Each batch is another one, for as long as it takes, and he never falls asleep over it or starts anything else.
  const seen = new Set<string>()
  for (let i = 0; i < 100; i++) {
    play(ROUND)
    expect([live.scene, live.idle]).toEqual(['compact', undefined])
    seen.add(String(live.press?.n))
  }
  expect(seen.size).toBe(100)
})

test('whenever the compaction is over he makes one last press, smiles if it worked, and gets off', () => {
  for (const isCompacted of [true, false]) {
    let longest = 0
    for (let when = 0; when < 13 + ROUND; when += 3) {
      const { live, tell, play } = film(at('idle'))
      play(20)
      tell(at('compact', { isCompacted: false }))
      let before = play(when + 1)
      const scenes = new Set<Scene>()
      let [frames, smiles, lands, stood] = [0, 0, 0, 0]
      const wasOn = live.press?.up === 1 && live.press.sat === 1
      const started = live.press?.p ?? 0
      let wasFlat = started >= 10 && started < 15
      tell(at('idle', { isCompacted }))
      play(95, parts => {
        // Once he passes the time there is no last picture to go by any more.
        const jump = live.idle === undefined ? differenceOf(before, parts, WIDTH) : 0
        expect([when, frames, jump, jump <= A_LANDING]).toEqual([when, frames, jump, true])
        scenes.add(live.scene)
        if (live.scene === 'compact') frames += 1
        else if (live.idle === undefined && stood < 121) stood += 1
        else stood += stood < 1000 ? 1000 : 0
        if (live.idle !== undefined) return
        if (isHappy(parts)) smiles += 1
        const isFlat = live.scene === 'compact' && (live.press?.p ?? 0) >= 10 && (live.press?.p ?? 0) < 15
        if (isFlat && !wasFlat) lands += 1
        wasFlat = isFlat
        before = parts
      })
      longest = Math.max(longest, frames)
      // The press he was in, or one more if its line was already leaving. Before the first there is nothing to finish.
      const expected = !wasOn || (started >= 10 && started < 23) ? 0 : 1
      expect([when, [...scenes], hasLaptop(before), smiles > 20, lands]).toEqual([when, ['compact', 'idle'], false, isCompacted && wasOn, expected])
      // No celebration, and his first idle comes about four seconds later.
      expect([when, stood % 1000 >= 114 && stood % 1000 <= 126]).toEqual([when, true])
    }
    expect([longest, longest <= 150]).toEqual([longest, true])
  }
})

test('with something else to do he is off it within about a second, wherever he was, and without a snap', () => {
  let longest = 0
  for (const to of ['ponder', 'think', 'command'] as const) {
    for (let when = to === 'think' ? 1 : 0; when < 13 + ROUND; when += 3) {
      const { live, tell, play } = film(at('idle'))
      play(20)
      tell(at('compact'))
      let before = play(when + 1)
      let frames = 0
      tell(at(to, { isCompacted: true }))
      play(25, parts => {
        const jump = differenceOf(before, parts, WIDTH)
        if (dropOf(live) === 0) expect([to, when, jump, jump <= 1.15 * A_LANDING]).toEqual([to, when, jump, true])
        if (live.scene === 'compact') frames += 1
        // He never gets off in the air, or while it is on its way up.
        const { p = 0, up = 0, isLeaving } = live.press ?? {}
        const isGoing = live.scene === 'compact' && (live.swap !== undefined || (isLeaving === true && up > 0.9))
        if (isGoing && when > 13) expect([to, when, p, (p > 1.6 && p < 10) || (p > 15.1 && p < 21)]).toEqual([to, when, p, false])
        before = parts
      })
      expect([to, when, live.scene, hasLaptop(before)]).toEqual([to, when, to, false])
      longest = Math.max(longest, frames)
    }
  }
  expect([longest, longest <= 39]).toEqual([longest, true])
})

test('from his desk he ducks and pops up on the laptop, and goes back to the same computer in the same way', () => {
  for (let computer = 0; computer < COMPUTERS; computer++) {
    for (const from of computer % 2 === 0 ? (['command', 'stuck'] as const) : (['think', 'team'] as const)) {
      const { live, tell, play } = film(at(from, { computer, task: 'code', helpers: [0, 1] }), 2)
      play(60)
      const downs: Scene[] = []
      const see = (_: unknown, now: Live): void => {
        if (now.swap === 1) downs.push(now.scene)
      }
      tell(at('compact', { computer, task: 'code', helpers: [0, 1], shell: 'running' }))
      play(100, (parts, now) => {
        see(parts, now)
        // It is still the same response, so what he left running is not to be seen.
        expect(hasTerminal(parts)).toBe(false)
      })
      expect([live.scene, live.helpers.length, live.helpers.every(({ risen }) => risen === 13)]).toEqual(['compact', 2, true])
      tell(at('think', { computer, task: 'code', helpers: [0, 1], isCompacted: true }))
      play(40, see)
      expect([from, computer, downs, live.scene, live.computer, live.shown?.act]).toEqual([from, computer, [from, 'compact'], 'think', computer, 'code'])
    }
  }
})

test('compacted again before he is off, he sits down again, and a nightcap waits until it is over', () => {
  const { live, tell, play } = film(at('spent'))
  play(30)
  tell(at('compact'))
  play(30, parts => expect(hasCap(parts) && live.scene === 'compact').toBe(false))
  expect([live.scene, live.cap]).toEqual(['compact', 0])
  tell(at('spent'))
  let before = play(1)
  while (live.press?.isLeaving !== true || live.press.up > 0.5) before = play(1)
  tell(at('compact'))
  play(120, parts => {
    const jump = differenceOf(before, parts, WIDTH)
    expect([jump, jump <= A_LANDING]).toEqual([jump, true])
    before = parts
  })
  expect([live.scene, live.press?.up, live.press?.isLast]).toEqual(['compact', 1, false])
  tell(at('spent'))
  play(80)
  expect([live.scene, hasCap(play(1)), hasLaptop(play(1))]).toEqual(['spent', true, false])
})

test('with motion turned down each of them is simply there', () => {
  const live = begin(at('reply', { helpers: [0, 1] }))
  let i = 0
  const still = (tenths: number): string => {
    let looks = ''
    for (const end = i + tenths * 3; i < end; ) {
      if (++i % 3 === 0) tick(live, false)
      move(live, 2, true)
      const helpers = live.helpers.map(helper => ({ ...helper, age: 60, isBlinking: false, ...(helper.cut !== undefined && { leaving: 3 }) }))
      const parts = frame(live.scene, 18, live.computer, live.shown && { act: live.shown.act, t: 18 }, { helpers, room: 2 }, dropOf(live), idleOf(live), false, stillOf(live))
      expect([dropOf(live), live.off, live.swap]).toEqual([0, undefined, undefined])
      looks = JSON.stringify(parts)
    }
    return looks
  }
  const settles = (doing: Doing, scene: Scene): Part[] => {
    hear(live, doing)
    still(14)
    const looks = still(1)
    // The same picture for as long as it lasts.
    expect([scene, live.scene, still(30) === looks]).toEqual([scene, scene, true])
    return JSON.parse(looks) as Part[]
  }
  still(20)
  const stuck = settles(at('stuck', { helpers: [0, 1] }), 'stuck')
  expect([hasCross(stuck), count(stuck, BLUE) >= DOT]).toEqual([true, true])
  hear(live, at('stuck', { helpers: [1], cut: [{ id: 0, how: 'failed' }] }))
  const failed = still(1)
  expect([failed === still(10), count((JSON.parse(failed) as Part[]).filter(([x]) => x < 2 * HELPER_WIDTH), RED)]).toEqual([true, SMALL_CROSS])
  still(20)
  expect(live.helpers.length).toBe(1)
  expect(hasCross(settles(at('lost'), 'lost'))).toBe(true)
  expect(hasLaptop(settles(at('compact'), 'compact'))).toBe(true)
  expect(hasCap(settles(at('spent', { shell: 'running' }), 'spent'))).toBe(true)
  expect(hasTerminal(settles(at('idle', { shell: 'running' }), 'idle'))).toBe(true)
  hear(live, at('think', { shell: 'completed' }))
  const over = still(4)
  expect([live.scene, count(JSON.parse(over) as Part[], GREEN) > 8]).toEqual(['idle', true])
  still(14)
  expect([live.scene, hasTerminal(JSON.parse(still(1)) as Part[]), isMoving(live)]).toEqual(['think', false, false])
})

// ---- What sets them off ----

type Piece = { kind: string; [key: string]: unknown }
const THINKS: Piece = { kind: 'thinking', index: 0, text: '' }
const WRITES: Piece = { kind: 'text', index: 1, text: 'Hello' }
const ENGINE: Piece = { kind: 'engine', ref: 1 }
const ended = { reason: 'answer', answer: 'Hello', durationMs: 1, isAborted: false } as const
type Window = { kind: string; percentUsed: number; resetsAt?: string }
const NOW = Date.parse('2026-12-26T00:00:00Z')

/** Lets everything that is under way land. */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 400; i++) await Promise.resolve()
}
/** A clock that only moves when it is told to. The kit's own waits a second for a reply that is still on its way. */
const clockOf = (on: On): { advance: (ms: number) => Promise<void> } => {
  let now = NOW
  const waits = new Set<{ at: number; ring: () => void }>()
  on('clock.now', () => ({ value: now }))
  on('clock.after', async (_, e) => {
    await new Promise<void>(ring => waits.add({ at: now + e.ms, ring }))
    return { value: undefined } as never
  })

  return {
    advance: async ms => {
      const until = now + ms
      for (;;) {
        const [next] = [...waits].filter(({ at }) => at <= until).sort((a, b) => a.at - b.at)
        if (next === undefined) break
        now = next.at
        waits.delete(next)
        next.ring()
        await settle()
      }
      now = until
      await settle()
    },
  }
}

/** Stands in for the rest of Claude Code. Its replies arrive a piece at a time, when a test says so. */
const session = ($: Engine, on: On, before?: Partial<Doing>) => {
  const seen: Doing[] = before === undefined ? [] : [at('idle', before)]
  const clock = clockOf(on)
  let windows: Window[] = []
  let answers: unknown = {}
  let agents: { id: string; status: string }[] = []
  let push: ((piece: Piece | undefined) => void) | undefined
  on('state.get', { key: 'crew' }, () => ({ value: { value: seen.at(-1), version: seen.length } }))
  on('state.set', { key: 'crew' }, (_, e) => {
    seen.push(e.value as Doing)
    return { value: { isSet: true, version: seen.length } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: {}, rateLimits: windows } }) as never)
  on('agent.list', () => ({ value: agents }) as never)
  let compaction: { done: (result: unknown) => void; fail: (error: Error) => void } | undefined
  on('session.compact', () => new Promise((done, fail) => (compaction = { done: done as (result: unknown) => void, fail })) as never)
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('tool.call', () => ({ result: answers }) as never)
  on('classic.Stop', () => ({}))
  on('classic.StopFailure', () => ({}))
  on('turn.step', async function* (_, e) {
    for (;;) {
      const piece = await new Promise<Piece | undefined>(resolve => (push = resolve))
      if (piece === undefined) break
      yield piece as never
    }
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: null, usage: null } as const
  })

  const act = (): Act | undefined => seen.at(-1)?.act
  let turns = 0
  return {
    seen,
    clock,
    act,
    last: () => seen.at(-1),
    acts: () => seen.map(doing => doing.act).filter((now, i, all) => now !== all[i - 1]),
    has: (now: Window[]) => void (windows = now),
    lists: (now: typeof agents) => void (agents = now),
    /** A message, and the request it leads to. An agent's or a command's report comes the same way. */
    ask: async (kind: 'sdk' | 'task-notification' = 'sdk', text = 'hi'): Promise<string> => {
      const turnId = `t${++turns}`
      await $.prompt.submit({ text, origin: { kind } } as Parameters<typeof $.prompt.submit>[0])
      await $.turn.start({ text: 'hi', turnId })
      void (async () => {
        for await (const piece of $.turn.step({ turnId, index: 0, model: 'm', messageCount: 1 })) void piece
        // Some are still on their way when their test is over.
      })().catch(() => undefined)
      await settle()
      return turnId
    },
    arrives: async (piece?: Piece): Promise<void> => {
      push?.(piece)
      await settle()
    },
    /** A request that failed and is about to be tried again, as Claude Code notes it. */
    fails: async (agentId?: string): Promise<void> => {
      const row = { message: { type: 'system', name: 'api_error', content: [] }, door: 'notice', origin: { kind: 'engine' }, uuid: 'u', ...(agentId !== undefined && { agentId }) }
      await $.session.append(row as never)
      await settle()
    },
    ends: async (turnId: string, reason: 'answer' | 'aborted' | 'error' = 'answer', error?: string): Promise<void> => {
      push?.(undefined)
      await settle()
      if (error !== undefined) await $.classic.StopFailure({ error } as Parameters<typeof $.classic.StopFailure>[0])
      await $.turn.complete({ turnId, ...ended, reason, isAborted: reason === 'aborted' })
      await settle()
    },
    runs: async (tool: string, result: unknown, agentId?: string): Promise<unknown> => {
      answers = result
      const done = await $.tool.call({ tool, command: 'x', ...(agentId !== undefined && { agentId }) } as never)
      await settle()
      return (done as { result?: unknown }).result
    },
    /** Starts a compaction, and answers how to end it, which answers what came back from it. */
    compacts: async (trigger: string, agentId?: string): Promise<(result?: object) => Promise<unknown>> => {
      const under = $.session.compact({ trigger, messages: SAID, ...(agentId !== undefined && { agentId }) } as never).catch((error: unknown) => error)
      await settle()

      return async result => {
        if (result === undefined) compaction?.fail(new Error('no'))
        else compaction?.done(result)
        const got = await under
        await settle()
        return got
      }
    },
    stops: async (...tasks: { id: string; type: string; status: string }[]): Promise<void> => {
      await $.classic.Stop({ stop_hook_active: false, background_tasks: tasks.map(task => ({ ...task, description: '' })) } as Parameters<typeof $.classic.Stop>[0])
      await settle()
    },
  }
}

test('when a request keeps failing he sits down to it, and carries on as soon as anything arrives', async ($, on) => {
  const { ask, fails, arrives, ends, clock, act, acts, last } = session($, on)
  const t1 = await ask()
  await fails()
  await clock.advance(600)
  expect(act()).toBe('ponder')
  // The second in a row.
  await fails()
  expect(act()).toBe('stuck')
  const desk = last()?.computer
  // However long it goes on.
  for (let i = 0; i < 9; i++) {
    await clock.advance(32_000)
    await fails()
  }
  expect([act(), last()?.task]).toEqual(['stuck', null])
  await arrives(THINKS)
  expect(act()).toBe('think')
  await arrives(WRITES)
  // Lost again partway through an answer.
  await fails()
  await fails()
  expect([act(), last()?.task]).toEqual(['stuck', 'reply'])
  await arrives(WRITES)
  expect([act(), last()?.computer]).toEqual(['reply', desk])
  await ends(t1)
  expect(acts()).toEqual(['ponder', 'stuck', 'think', 'reply', 'stuck', 'reply', 'done'])
})

test('an answer that starts with thinking nobody sees gets through as well, but a failure that looks like one does not', async () => {
  // The kit lets no test make up such a piece, so this one calls his hooks by itself.
  type Hook = (...args: unknown[]) => unknown
  const hooks = new Map<string, Hook>()
  register(((event: string, ...rest: unknown[]) => void hooks.set(event, rest.at(-1) as Hook)) as never, {} as never)
  let told: Doing | undefined
  let version = 0
  let waits: { ms: number; ring: () => void }[] = []
  const passes = async (ms: number): Promise<void> => {
    waits = waits.map(wait => ({ ...wait, ms: wait.ms - ms }))
    waits.filter(wait => wait.ms <= 0).forEach(({ ring }) => ring())
    waits = waits.filter(wait => wait.ms > 0)
    await settle()
  }
  const $ = {
    // Only what he is doing is held here, not what he has on.
    state: {
      get: async ({ key }: { key: string }) => (key === 'crew' ? { value: told, version } : { value: undefined, version: 0 }),
      set: async ({ key }: { key: string }, value: Doing) => (key === 'crew' ? ((told = value), { isSet: true, version: ++version }) : { isSet: true, version: 1 }),
    },
    store: { get: async () => undefined, set: async () => undefined },
    agent: { list: async () => [] },
    clock: {
      now: async () => NOW,
      after: (ms: number, ring: () => void) => {
        const wait = { ms, ring: () => ring() }
        waits.push(wait)
        return { cancel: () => void (waits = waits.filter(other => other.ring !== wait.ring)) }
      },
    },
  }
  const next = async (): Promise<object> => ({})
  let push: (piece: Piece) => void = () => undefined
  const pieces = async function* (): AsyncGenerator<Piece> {
    for (;;) yield await new Promise<Piece>(resolve => (push = resolve))
  }
  const fails = async (): Promise<void> => {
    push(ENGINE)
    await settle()
    await hooks.get('session.append')?.($, { door: 'notice' }, next)
    await settle()
  }
  await hooks.get('turn.start')?.($, { turnId: 't', text: '' }, next)
  void (async () => {
    for await (const piece of hooks.get('turn.step')?.($, { turnId: 't', index: 0 }, pieces) as AsyncIterable<Piece>) void piece
  })()
  await settle()
  // Every failed try starts like an answer, and is reported straight after.
  for (let i = 0; i < 6; i++) {
    await fails()
    await passes(600)
    await passes(5000)
    expect([i, told?.act]).toEqual([i, i === 0 ? 'ponder' : 'stuck'])
  }
  push(ENGINE)
  await settle()
  await passes(400)
  expect(told?.act).toBe('stuck')
  await passes(200)
  expect(told?.act).toBe('think')
})

test('a short hiccup, a long silence and an agent that cannot get through do not set it off', async ($, on) => {
  const { ask, fails, arrives, clock, act, acts } = session($, on)
  await ask()
  // Put right by the next try, which takes its time to answer.
  await fails()
  await clock.advance(7000)
  await arrives(THINKS)
  await clock.advance(20_000)
  expect(act()).toBe('ponder')
  // Other notes and rows don't count, whatever they say.
  for (const [door, name] of [['notice', 'informational'], ['notice', 'compact_boundary'], ['tool-result', undefined], ['response', undefined]]) {
    const row = { message: { type: 'user', ...(name !== undefined && { name }), content: [{ type: 'text', text: 'api_error' }] }, door, origin: { kind: 'engine' }, uuid: 'n' }
    await $.session.append(row as never)
    await clock.advance(20_000)
  }
  expect(act()).toBe('ponder')
  // Ten minutes of quiet thinking.
  await clock.advance(600_000)
  await $.turn.start({ text: '', turnId: 'a', agentId: 'a' })
  await fails('a')
  await fails('a')
  await clock.advance(60_000)
  expect([act(), acts().includes('stuck')]).toEqual(['think', false])
  // A failure noted when no request of his is out.
  await arrives()
  await fails()
  await fails()
  await clock.advance(60_000)
  expect(acts().includes('stuck')).toBe(false)
})

test('one failure that nothing follows is enough after a while', async ($, on) => {
  const { ask, fails, clock, act } = session($, on)
  await ask()
  await fails()
  await clock.advance(7900)
  expect(act()).toBe('ponder')
  await clock.advance(200)
  expect(act()).toBe('stuck')
})

test('when Claude Code gives up he stays at his desk with it, and a stop by hand is an interruption as ever', async ($, on) => {
  const { ask, fails, ends, clock, act, acts, last } = session($, on)
  const t1 = await ask()
  await fails()
  await fails()
  await ends(t1, 'error', 'server_error')
  expect([act(), acts()]).toEqual(['lost', ['ponder', 'stuck', 'lost']])
  const desk = last()?.computer
  // He is still sitting there, so the next message finds him at the same computer.
  await clock.advance(10_000)
  const t2 = await ask()
  expect([act(), last()?.computer]).toEqual(['think', desk])
  await fails()
  await fails()
  expect(act()).toBe('stuck')
  await ends(t2, 'aborted')
  expect(act()).toBe('pause')
  // Overloaded, or down at the first try, before he has sat down.
  for (const error of ['overloaded', 'server_error']) {
    await clock.advance(60_000)
    const turn = await ask()
    expect(act()).toBe('ponder')
    await ends(turn, 'error', error)
    expect([error, act()]).toEqual([error, 'lost'])
  }
  // Any other error is an interruption, as it always was.
  for (const error of ['authentication_failed', 'billing_error', 'invalid_request', 'model_not_found', 'unknown']) {
    await clock.advance(60_000)
    await ends(await ask(), 'error', error)
    expect([error, act()]).toEqual([error, 'idle'])
  }
})

test('only a window of usage that is full gives him his nightcap, and the next message takes it off', async ($, on) => {
  const { ask, arrives, ends, clock, act, acts, last, has } = session($, on)
  const later = '2026-12-26T09:00:00Z'
  // Too many requests at once; a window that has started over since; and no windows at all.
  for (const windows of [[{ kind: 'five_hour', percentUsed: 40, resetsAt: later }], [{ kind: 'five_hour', percentUsed: 100, resetsAt: '2026-12-25T23:00:00Z' }], []]) {
    has(windows)
    await ends(await ask(), 'error', 'rate_limit')
    expect([windows, act()]).toEqual([windows, 'idle'])
    await clock.advance(60_000)
  }
  has([{ kind: 'five_hour', percentUsed: 12, resetsAt: later }, { kind: 'seven_day', percentUsed: 100, resetsAt: later }])
  // A full window means nothing while he is answered, or when something else went wrong.
  const fine = await ask()
  await arrives(WRITES)
  await ends(fine)
  expect(act()).toBe('done')
  await clock.advance(60_000)
  await ends(await ask(), 'error', 'server_error')
  expect(act()).toBe('lost')
  await clock.advance(60_000)
  const turn = await ask()
  await arrives(WRITES)
  await ends(turn, 'error', 'rate_limit')
  const desk = last()?.computer
  expect(act()).toBe('spent')
  await clock.advance(1000)
  // Straight away, and still a fresh start at another computer.
  await ask()
  expect([act(), last()?.computer === desk]).toEqual(['ponder', false])
  expect(acts().includes('stuck')).toBe(false)
})

test('an agent reporting back does not take his nightcap off until Claude answers', async ($, on) => {
  const { ask, arrives, ends, act, has, seen } = session($, on)
  has([{ kind: 'five_hour', percentUsed: 100 }])
  await ends(await ask(), 'error', 'rate_limit')
  expect(act()).toBe('spent')
  const from = seen.length
  await ends(await ask('task-notification'), 'error', 'rate_limit')
  expect([act(), seen.slice(from).every(doing => doing.act === 'spent')]).toEqual(['spent', true])
  const t3 = await ask('task-notification')
  await arrives(WRITES)
  expect(act()).toBe('reply')
  await ends(t3)
  expect(act()).toBe('done')
})

test('how an agent ended is kept with it, and it is forgotten once it works again', async ($, on) => {
  const { clock, last, lists, ask } = session($, on)
  const starts = async (id: string): Promise<void> => void (await $.turn.start({ text: '', turnId: id, agentId: id }))
  const stops = async (id: string, reason: 'answer' | 'aborted' | 'error' | 'refusal'): Promise<void> => {
    await $.turn.complete({ turnId: id, agentId: id, ...ended, reason, ...(reason === 'refusal' && { refusal: { category: null, explanation: null } }) } as Parameters<typeof $.turn.complete>[0])
    await settle()
  }
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) await starts(id)
  await stops('a', 'answer')
  await stops('b', 'aborted')
  await stops('c', 'error')
  await stops('d', 'refusal')
  expect([last()?.helpers, last()?.cut]).toEqual([[4, 5], [{ id: 1, how: 'stopped' }, { id: 2, how: 'failed' }, { id: 3, how: 'failed' }]])
  // Two that ended without a word: the session's own list says how.
  lists([{ id: 'e', status: 'killed' }, { id: 'f', status: 'completed' }])
  await ask()
  expect([last()?.helpers, last()?.cut?.at(-1)]).toEqual([[], { id: 4, how: 'stopped' }])
  await starts('b')
  await settle()
  expect([last()?.helpers, last()?.cut?.some(({ id }) => id === 1)]).toEqual([[1], false])
  // It doesn't grow for ever.
  for (let i = 0; i < 40; i++) {
    await starts(`x${i}`)
    await stops(`x${i}`, 'error')
  }
  expect(last()?.cut?.length).toBe(24)
})

const report = (id: string, status?: string, summary = 'Background command "ls" ended'): string =>
  `<task-notification>\n<task-id>${id}</task-id>\n<tool-use-id>toolu_1</tool-use-id>\n<output-file>C:\\x\\${id}.output</output-file>\n${status === undefined ? '' : `<status>${status}</status>\n`}<summary>${summary}</summary>\n</task-notification>`

test('one terminal for however many commands still run, and the last to end says how it went', async ($, on) => {
  const { ask, runs, ends, arrives, act, last } = session($, on)
  const shell = (): Shell | undefined => last()?.shell
  const t1 = await ask()
  const plain = { stdout: 'hi', stderr: '', interrupted: false }
  expect(await runs('Bash', plain)).toEqual(plain)
  expect(shell()).toBe(undefined)
  // One that was started there, and one that Claude Code moved there by itself. What they answer is passed on as it was.
  const moved = { ...plain, backgroundTaskId: 'b2', timedOutAfterMs: 2000 }
  await runs('Bash', { ...plain, backgroundTaskId: 'b1' })
  expect(await runs('PowerShell', moved)).toEqual(moved)
  expect(shell()).toBe('running')
  await ends(t1)
  expect([act(), shell()]).toEqual(['done', 'running'])
  // The first to end says nothing yet, and one that only waits for an answer hasn't ended.
  const t2 = await ask('task-notification', report('b1', 'completed'))
  await arrives(WRITES)
  await ends(t2)
  await ask('task-notification', report('b2', undefined, 'It seems to wait. status failed'))
  expect(shell()).toBe('running')
  await ask('task-notification', report('b2', 'failed'))
  expect(shell()).toBe('failed')
  // Someone's own message that looks like such a note is not one.
  await runs('Bash', { ...plain, backgroundTaskId: 'b3' })
  await ask('sdk', report('b3', 'completed'))
  expect(shell()).toBe('running')
  await ask('task-notification', report('b3', 'completed'))
  expect(shell()).toBe('completed')
  await runs('Bash', { ...plain, backgroundTaskId: 'b4' })
  await ask('task-notification', report('b4', 'killed'))
  expect(shell()).toBe('stopped')
})

test('a command that is stopped, forgotten or not his own does not leave the terminal on', async ($, on) => {
  const { ask, runs, stops, clock, last } = session($, on)
  const shell = (): Shell | undefined => last()?.shell
  await ask()
  // An agent's own command, and one that ends with the response anyway.
  await runs('Bash', { backgroundTaskId: 'a1' }, 'a')
  await runs('Bash', { backgroundTaskId: 'p1', backgroundEndsWithFinalResponse: true })
  // An agent in the background has its mini.
  await runs('Agent', { status: 'async_launched', agentId: 'a' })
  await stops({ id: 'a', type: 'subagent', status: 'running' })
  expect(shell()).toBe(undefined)
  await runs('Bash', { backgroundTaskId: 'b1' })
  await runs('TaskStop', { message: '', task_id: 'a', task_type: 'local_agent' })
  expect(shell()).toBe('running')
  await runs('TaskStop', { message: '', task_id: 'b1', task_type: 'local_bash' })
  expect(shell()).toBe('stopped')
  // Ended without a word: it is missing from the list at the end of the next response.
  await runs('Bash', { backgroundTaskId: 'b2' })
  await stops({ id: 'b2', type: 'shell', status: 'running' })
  expect(shell()).toBe('running')
  await stops()
  await clock.advance(10_000)
  expect(shell()).toBe('stopped')
  // One that nobody told him of, such as after a reload, is on the list.
  await stops({ id: 'b3', type: 'shell', status: 'running' })
  expect(shell()).toBe('running')
  // Still on it an hour and a half later; and then nothing is heard for two hours.
  await clock.advance(90 * 60_000)
  await stops({ id: 'b3', type: 'shell', status: 'running' })
  await clock.advance(119 * 60_000)
  expect(shell()).toBe('running')
  await clock.advance(2 * 60_000)
  expect(shell()).toBe('stopped')
})

test('a command that an agent left running is not his either once it is on the list', async ($, on) => {
  const { ask, runs, stops, ends, clock, last } = session($, on)
  const t1 = await ask()
  // Its note goes to that agent, so he would never hear how it went.
  await runs('Bash', { backgroundTaskId: 'a9' }, 'a')
  const before = last()?.shell
  await stops({ id: 'a9', type: 'shell', status: 'running' })
  await ends(t1)
  expect(last()?.shell).toBe(before)
  // One of his own beside it still counts, and only that.
  const t2 = await ask()
  await runs('Bash', { backgroundTaskId: 'b9' })
  await stops({ id: 'a9', type: 'shell', status: 'running' }, { id: 'b9', type: 'shell', status: 'running' })
  await ends(t2)
  expect(last()?.shell).toBe('running')
  await ask('task-notification', report('b9', 'completed'))
  expect(last()?.shell).toBe('completed')
  await stops()
  await clock.advance(10_000)
  expect(last()?.shell).toBe('completed')
})

test('usage runs out with agents and a command in the background: the agents first, then the nightcap', async ($, on) => {
  const { ask, runs, arrives, ends, clock, act, acts, last, has } = session($, on)
  const t1 = await ask()
  await arrives(WRITES)
  await runs('Bash', { backgroundTaskId: 'b1' })
  for (const id of ['a', 'b']) await $.turn.start({ text: '', turnId: id, agentId: id })
  has([{ kind: 'five_hour', percentUsed: 100 }])
  await ends(t1, 'error', 'rate_limit')
  expect(act()).toBe('team')
  for (const id of ['a', 'b']) {
    await $.classic.StopFailure({ error: 'rate_limit', agent_id: id } as Parameters<typeof $.classic.StopFailure>[0])
    await $.turn.complete({ turnId: id, agentId: id, ...ended, reason: 'error' })
    await settle()
  }
  expect([acts().at(-2), act(), last()?.cut?.length, last()?.shell]).toEqual(['team', 'spent', 2, 'running'])
  // Drawn for real, all of it at once.
  const { live, tell, play } = film({ ...at('team', { helpers: [0, 1], shell: 'running' }) }, 2)
  play(60)
  // Which of the things he does out of usage it is this time doesn't matter here.
  const { spent } = last() ?? {}
  if (spent === undefined) throw new Error('nobody said why')
  tell({ ...at('team'), ...last(), spent: { ...spent, how: 'nightcap' } })
  play(80, parts => expect(isInside(parts, WIDTH + 2 * HELPER_WIDTH)).toBe(true))
  expect([live.scene, live.helpers, hasCap(play(1)), hasTerminal(play(1))]).toEqual(['spent', [], true, true])
})

test('an agent that fails while he cannot get through changes nothing about that', async ($, on) => {
  const { ask, fails, arrives, act, last } = session($, on)
  await ask()
  await $.turn.start({ text: '', turnId: 'a', agentId: 'a' })
  await fails()
  await fails()
  await $.classic.StopFailure({ error: 'server_error', agent_id: 'a' } as Parameters<typeof $.classic.StopFailure>[0])
  await $.turn.complete({ turnId: 'a', agentId: 'a', ...ended, reason: 'error' })
  await settle()
  expect([act(), last()?.cut]).toEqual(['stuck', [{ id: 0, how: 'failed' }]])
  await arrives(WRITES)
  expect(act()).toBe('reply')
})

const SAID = [{ role: 'user', text: 'hi', toolUses: [] }]
const DONE = { messages: SAID, tokensBefore: 90, tokensAfter: 9 }
test('he compacts while the conversation is compacted, whoever asked for it and however it ends', async ($, on) => {
  const { ask, arrives, ends, compacts, act, last, acts, seen } = session($, on)
  await ends(await ask())
  expect(act()).toBe('done')
  const desk = last()?.computer
  for (const [trigger, result, worked] of [['manual', DONE, true], ['plugin', DONE, true], ['manual', { skip: 'nothing to do' }, false], ['auto', undefined, false]] as const) {
    const end = await compacts(trigger)
    expect([trigger, act(), last()?.isCompacted]).toEqual([trigger, 'compact', false])
    const got = await end(result)
    if (result !== undefined) expect(got).toMatchObject(result)
    // Standing about, with nothing to celebrate a second time.
    expect([trigger, act(), last()?.isCompacted]).toEqual([trigger, 'idle', worked])
  }
  expect(acts().filter(now => now === 'done').length).toBe(1)
  // A summary that is only prepared, and an agent's own conversation.
  const from = seen.length
  await (await compacts('precompute'))(DONE)
  await (await compacts('auto', 'a'))(DONE)
  expect(seen.length).toBe(from)
  // In the middle of a response it is all one job, at one computer.
  const turn = await ask()
  await arrives(WRITES)
  const his = last()?.computer
  await $.turn.start({ text: '', turnId: 'a', agentId: 'a' })
  const end = await compacts('auto')
  expect([act(), last()?.helpers, last()?.computer === his]).toEqual(['compact', [0], true])
  await end(DONE)
  expect([act(), last()?.task, last()?.helpers, last()?.computer === his, his === desk]).toEqual(['reply', 'reply', [0], true, false])
  await $.turn.complete({ turnId: 'a', agentId: 'a', ...ended })
  await ends(turn)
  expect(act()).toBe('done')
})

test('before he has sat down he compacts on his feet, and nothing keeps him on it for good', async ($, on) => {
  const { ask, fails, ends, compacts, act, has } = session($, on)
  const t1 = await ask()
  expect(act()).toBe('ponder')
  await (await compacts('auto'))(DONE)
  expect(act()).toBe('ponder')
  // Out of usage it can only fail, and leaves him as he was.
  has([{ kind: 'five_hour', percentUsed: 100 }])
  await ends(t1, 'error', 'rate_limit')
  const end = await compacts('manual')
  expect(act()).toBe('compact')
  await end({ skip: 'limit' })
  expect(act()).toBe('spent')
  // Lost connection first, and then a compaction that never says that it is over. There is usage again by now.
  has([])
  const t2 = await ask()
  await fails()
  await fails()
  expect(act()).toBe('stuck')
  await compacts('auto')
  expect(act()).toBe('compact')
  await ends(t2, 'aborted')
  expect(act()).toBe('pause')
})

test('all of it is really drawn on the message box, moving or not', async ($, on) => {
  const { ask, fails, runs, ends, has, clock, last } = session($, on)
  const ui = await $.ui.mount({
    plugin: 'busy-clawd',
    component: 'BesidePrompt',
    requestId: 'site:beside-prompt',
    props: { maxColumns: 12, floatRows: 14, floatColumns: 150, isWorking: false, view: {} },
    surface: 'desktop',
  })
  const colors = async (): Promise<unknown[]> => {
    // The kit doesn't draw him again by itself while a reply is on its way.
    await ui.redraw()
    for (let i = 0; i < 40; i++) await ui.advance(100)
    return (await ui.findAll({ type: 'Box', in: 'clawd-0' })).map(box => (box as { props?: { backgroundColor?: unknown } }).props?.backgroundColor)
  }
  const number = async (color: string): Promise<number> => (await colors()).filter(other => other === color).length
  const ways = new Set<string | undefined>()
  for (const isReduced of [false, true]) {
    await ui.setMotionReduced(isReduced)
    const t1 = await ask()
    await fails()
    await fails()
    expect([isReduced, (await number(RED)) >= 5]).toEqual([isReduced, true])
    await runs('Bash', { backgroundTaskId: 'b1' })
    has([{ kind: 'five_hour', percentUsed: 100 }])
    await ends(t1, 'error', 'rate_limit')
    // Four pieces of the cap are blue, and the prompt of the little terminal is green. The other time he sleeps at his desk,
    // with a page of letters on his screen.
    const now = await colors()
    const how = last()?.spent?.how
    ways.add(how)
    const isCapped = how === 'nightcap'
    expect([isReduced, how, now.filter(color => color === BLUE).length, now.includes(GREEN), now.filter(color => color === DARK).length > 20]).toEqual([isReduced, how, isCapped ? 4 : 0, isCapped, !isCapped])
    await clock.advance(60_000)
  }
  expect([...ways].sort()).toEqual(['nightcap', 'slump'])
  await ui.unmount()
})

for (const act of ['stuck', 'lost', 'spent', 'compact'] as const) {
  test(`reloaded while he is ${act}, he starts over with nothing left on`, async ($, on) => {
    const { last, fails, ask, clock } = session($, on, { act, shell: 'running', cut: [{ id: 3, how: 'failed' }], helpers: [3], computer: 4 })
    await $.session.start({ cwd: 'C:/x', surface: 'desktop', isInteractive: true })
    await settle()
    expect([last()?.act, last()?.shell, last()?.cut, last()?.helpers, last()?.computer]).toEqual(['idle', undefined, undefined, [], 4])
    // The request from before the reload can't be followed any more, but the next one can.
    await fails()
    await fails()
    await clock.advance(20_000)
    expect(last()?.act).toBe('idle')
    await ask()
    await fails()
    await fails()
    expect(last()?.act).toBe('stuck')
  })
}
