import { expect } from 'claude-code/testing'

import type { Doing, Everyone, Spent } from '../types'
import { greet, press, step } from './clicks'
import { IDLES } from './idles'
import { begin, betweenOf, dropOf, FRAMES_PER_TICK, goOnMoving, hear, idleOf, isMoving, move, stillOf, stillTimeOf, tick, timeOf } from './motion'
import type { Live } from './motion'
import { STILL_PAGE } from './nap'
import { test } from './patient'
import { GRAY, HEIGHT, INK, LEFT, PALE, WIDTH } from './pixels'
import { deliver } from './post'
import { COMPUTERS, frame, HELPER_WIDTH, PER_COLUMN, PER_ROW } from './scenes'
import type { Part, Scene } from './scenes'
import { everyoneFrom, NOBODY } from './wardrobe'

const HOUR = 3_600_000
const NOW = new Date(2026, 11, 27, 14, 20).getTime()
const UNTIL = new Date(2026, 11, 27, 16, 5).getTime()
const ALL = Array.from({ length: COMPUTERS }, (_, computer) => computer)
const BIG = 2

const doing = (act: Doing['act'], more: Partial<Doing> = {}): Doing => ({ act, task: 'reply', computer: BIG, helpers: [], born: 9, ...more })
const spent = (more: Partial<Spent> = {}): Spent => ({ how: 'slump', isAtDesk: true, from: NOW - HOUR, until: UNTIL, ...more })
const out = (more: Partial<Spent> = {}, rest: Partial<Doing> = {}): Doing => doing('spent', { spent: spent(more), ...rest })
const WAYS: readonly [string, Partial<Spent>][] = [['slump', {}], ['slump', { isAtDesk: false }], ['nightcap', { how: 'nightcap' }], ['bar', { how: 'bar' }]]

/** Plays him the way `clawd.tsx` does, frame by frame, with a clock of his own. */
type Film = { live: Live; moves: () => void; tell: (now: Doing) => void; set: (ms: number) => void; click: () => void; now: () => Part[]; play: (frames: number, see?: (parts: Part[], live: Live, isDrawn: boolean) => void) => Part[] }
const film = (from: Doing, { room = 0, isStill: startsStill = false, wears = NOBODY }: { room?: number; isStill?: boolean; wears?: Everyone } = {}): Film => {
  let isStill = startsStill
  let clock = NOW
  let i = 0
  const live = begin(from, wears, undefined, undefined, undefined, clock)
  Object.assign(live.lids, { next: Number.POSITIVE_INFINITY })
  live.untilIdle = Number.POSITIVE_INFINITY
  const now = (): Part[] => {
    greet(live, isStill)
    const shown = isStill && live.shown !== undefined ? { act: live.shown.act, t: live.shown.act === 'zeds' ? STILL_PAGE : 18 } : live.shown

    return frame(live.scene, isStill ? stillTimeOf(live) : timeOf(live), live.computer, shown, { helpers: live.helpers, room }, dropOf(live), isStill ? undefined : idleOf(live), false, isStill ? stillOf(live) : betweenOf(live))
  }

  return {
    live,
    now,
    moves: () => {
      isStill = false
      goOnMoving(live)
    },
    tell: next => hear(live, next),
    set: ms => void (live.now = clock = ms),
    click: () => press(live, room, { type: 'down', button: 'left', x: 0, y: 0, fine: { x: (room * HELPER_WIDTH + LEFT + 24) / PER_COLUMN, y: 39 / PER_ROW } } as never, now),
    play: (frames, see) => {
      for (const end = i + frames; i < end; ) {
        clock += 1000 / 30
        live.now = clock
        if (++i % FRAMES_PER_TICK === 0) tick(live, !isStill)
        deliver(live, room, isStill)
        move(live, room, isStill)
        step(live, isStill)
        see?.(now(), live, i % FRAMES_PER_TICK === 0 || isMoving(live))
      }
      return now()
    },
  }
}
/** What there is to see of a drawing, a color for each half of his pixels. */
const dotsOf = (parts: readonly Part[], width = WIDTH): (string | undefined)[] => {
  const dots: (string | undefined)[] = Array.from({ length: width * 2 * HEIGHT * 2 })
  for (const [x, y, w, h, color] of parts) for (let j = Math.round(y * 2); j < Math.round((y + h) * 2); j++) dots.fill(color, j * width * 2 + Math.round(x * 2), j * width * 2 + Math.round((x + w) * 2))
  return dots
}
const isInside = (parts: readonly Part[], width = WIDTH): boolean => parts.every(([x, y, w, h]) => x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= width && y + h <= HEIGHT)
const differ = (a: readonly Part[], b: readonly Part[]): number => {
  const [one, other] = [dotsOf(a), dotsOf(b)]
  return one.reduce((sum, dot, i) => sum + (dot === other[i] ? 0 : 0.25), 0)
}
/** A page on its way up, with a bit of the desk between it and the next, and the most that changes then from one picture to the next. */
const isTurning = (parts: readonly Part[]): boolean => parts.some(([, , w, h, color]) => w >= 32 && w <= 36 && h <= 2 && color === PALE)
const A_PAGE = 560
/** The same when all there is goes at once: only him and the clock, his nightcap and cocoa as well, or the whole bar. */
const GOES: Readonly<Record<string, number>> = { slump: 420, nightcap: 640, bar: 760 }
const hasClock = (parts: readonly Part[]): boolean => parts.some(([, , w, , color]) => w === 25 && color === GRAY)
const hasMarks = (parts: readonly Part[]): boolean => parts.filter(([, , w, h, color]) => w === 1 && h === 2 && color === '#9aa8a0').length >= 4
/** The bars of a single letter are as wide, but they are on his screen. */
const shutEyes = (parts: readonly Part[]): number => parts.filter(([x, , w, h, color]) => w === 4 && h === 1 && color === INK && x < LEFT + 44).length
const openEyes = (parts: readonly Part[]): number => parts.filter(([, , w, h, color]) => w === 2 && h === 4 && color === INK).length

// ---- Waking up ----

test('when the time comes the clock rings twice, he lifts his head, a key drops off it, the page clears, and he stretches', () => {
  for (const [how, more] of WAYS) {
    for (const computer of how === 'slump' && more.isAtDesk !== false ? ALL : [0]) {
      const { live, tell, play, set } = film(out(more, { computer }))
      let before = play(120)
      set(UNTIL)
      tell(doing('idle', { computer }))
      let [rings, wasRinging, keys, cleared, frames, stretches] = [0, false, 0, 0, 0, 0]
      const scenes: Scene[] = []
      play(330, parts => {
        if (scenes.at(-1) !== live.scene) scenes.push(live.scene)
        if (dropOf(live) === 0 && live.swap === undefined) expect([how, computer, live.scene, live.rung, differ(before, parts) <= (isTurning(parts) ? A_PAGE : (GOES[how] ?? 0)), isInside(parts)]).toEqual([how, computer, live.scene, live.rung, true, true])
        before = parts
        if (hasMarks(parts) && !wasRinging) rings += 1
        wasRinging = hasMarks(parts)
        if (live.scene !== 'idle') {
          frames += 1
          // Nobody is up before it has rung.
          if ((live.rung ?? 0) < 20 && how === 'slump') expect(shutEyes(parts)).toBe(2)
          if (parts.some(([, , w, h, color]) => w === 4 && h === 3 && color === PALE)) keys += 1
          if (live.scene === 'nap' && live.shown?.t !== undefined && live.shown.t < 0) cleared += 1
        } else if (live.since < 36 && live.idle !== undefined && IDLES[live.idle.which]?.name === 'Stretches') stretches += 1
      })
      const isAtDesk = how === 'slump' && more.isAtDesk !== false
      expect([how, computer, scenes, rings, keys > 20, cleared > 10, stretches > 60, frames <= 200]).toEqual([how, computer, [live.scene === 'idle' ? (scenes[0] ?? 'idle') : 'stuck', 'idle'], how === 'bar' ? 0 : 2, isAtDesk, isAtDesk, how !== 'bar', true])
      expect([live.rung, live.clock, live.cap]).toEqual([undefined, 0, 0])
      if (how !== 'bar') expect(live.idle).toBe(undefined)
    }
  }
})

test('a new message has him up in about half a second, whatever he is in the middle of', () => {
  for (const [how, more] of WAYS) {
    let longest = 0
    for (const isWaking of [false, true]) {
      for (let when = 0; when < (isWaking ? 170 : 330); when += 7) {
        const { live, tell, play, set } = film(isWaking ? out(more) : doing('think'))
        play(30)
        if (isWaking) set(UNTIL)
        tell(isWaking ? doing('idle') : out(more))
        let before = play(when)
        if (live.scene === 'think' || live.scene === 'idle') continue
        tell(doing('ponder', { computer: 1 }))
        let frames = 0
        while (live.scene !== 'ponder' && live.swap === undefined && frames < 60) {
          play(1, parts => {
            // On his way down behind the message box everything moves.
            const jump = live.swap === undefined ? differ(before, parts) : 0
            expect([how, when, live.scene, jump, jump <= (isTurning(parts) || isTurning(before) ? A_PAGE : (GOES[how] ?? 0)), isInside(parts)]).toEqual([how, when, live.scene, jump, true, true])
            before = parts
          })
          frames += 1
        }
        longest = Math.max(longest, frames)
        // The last there is to see of it, before he thinks or goes down to come up elsewhere: him wide awake, and no clock.
        expect([how, when, openEyes(before), hasClock(before)]).toEqual([how, when, 2, false])
        play(30)
        expect([how, when, live.scene, live.rung, live.clock]).toEqual([how, when, 'ponder', undefined, 0])
      }
    }
    expect([how, longest <= 18]).toEqual([how, true])
  }
})

test('if there still is no usage by then, he looks at the clock, lies down again, and it shows the new time', () => {
  const later = UNTIL + 5 * HOUR
  for (const [how, more] of WAYS) {
    const { live, tell, play, set } = film(out(more))
    play(120)
    set(UNTIL + 1000)
    tell(out({ ...more, from: UNTIL, until: later }))
    let [ups, scenes] = [0, new Set<Scene>()]
    play(300, parts => {
      scenes = scenes.add(live.scene)
      if (openEyes(parts) === 2) ups += 1
      expect(isInside(parts)).toBe(true)
    })
    expect([how, [...scenes].length, ups > 20, live.alarm?.until, live.rung, live.isAgain]).toEqual([how, 1, true, later, undefined, undefined])
    if (how === 'slump') expect([shutEyes(play(1)), live.since > 28]).toEqual([2, true])
    // The other way round: there was some for a moment, and he was getting up.
    const again = film(out(more))
    again.play(120)
    again.set(UNTIL)
    again.tell(doing('idle'))
    again.play(80)
    again.tell(out({ ...more, until: later }))
    again.play(260)
    expect([how, again.live.scene, again.live.rung, again.live.alarm?.until]).toEqual([how, live.scene, undefined, later])
  }
  // A new time that comes before the old one is up only changes what the clock says.
  const { live, tell, play } = film(out())
  play(30)
  tell(out({ until: later }))
  play(1)
  expect([live.rung, live.alarm?.until]).toEqual([undefined, later])
})

test('clicked, he opens one eye for a moment and sleeps on', () => {
  for (const [isAtDesk, computers] of [[true, ALL], [false, [0]]] as const) {
    for (const computer of computers) {
      for (const isStill of [false, true]) {
        const { live, play, click } = film(out({ isAtDesk }, { computer }), { isStill })
        play(33)
        const { scene } = live
        click()
        const eyes = new Set<string>()
        let open = 0
        play(75, parts => {
          eyes.add(`${openEyes(parts)} ${shutEyes(parts)}`)
          if (openEyes(parts) === 1) open += 1
        })
        expect([computer, isStill, eyes.has('1 1'), eyes.has('2 0'), open >= 20 && open <= 40, shutEyes(play(1)), live.scene]).toEqual([computer, isStill, true, false, true, 2, scene])
      }
    }
  }
  // Not on his way down, nor once it rings.
  const { live, tell, play, click, set } = film(doing('think'))
  play(30)
  tell(out())
  while (live.scene !== 'nap' || live.since < 22) play(1)
  click()
  play(20, parts => expect(openEyes(parts)).toBe(0))
  play(60)
  set(UNTIL)
  tell(doing('idle'))
  play(6)
  click()
  play(30, parts => expect(openEyes(parts)).toBe(0))
  expect(live.rung).toBeGreaterThan(10)
})

// ---- What else can come up ----

test('something else to wear is put on down behind the message box, and he sleeps on in it', () => {
  for (const [how, more] of WAYS) {
    const { live, play } = film(out(more))
    play(60)
    const { scene } = live
    live.wants = everyoneFrom({ him: { hat: 'top', clothes: 'suit' } })
    let downs = 0
    play(90, parts => {
      if (dropOf(live) === HEIGHT) downs += 1
      expect([how, live.scene, isInside(parts)]).toEqual([how, scene, true])
    })
    expect([how, downs, live.outfit, live.isChanging, live.clock > 0, live.rung]).toEqual([how, 1, { hat: 'top', clothes: 'suit' }, undefined, true, undefined])
  }
})

test('the two at the bar change down there as well, also if he has nothing else to put on himself', () => {
  for (const him of [{}, { hat: 'top' }]) {
    const { live, play } = film(out({ how: 'bar' }))
    let before = play(60)
    live.wants = everyoneFrom({ him, minis: [{ hat: 'wizard' }, { clothes: 'suit' }, {}, {}, {}] })
    let downs = 0
    play(90, parts => {
      if (dropOf(live) === HEIGHT) downs += 1
      // Nothing of it shows before they are down.
      if (downs === 0 && dropOf(live) === 0) expect(differ(before, parts) < 60).toBe(true)
      before = parts
    })
    expect([him, downs, live.scene, live.guests, live.isChanging]).toEqual([him, 1, 'bar', [{ hat: 'wizard' }, { clothes: 'suit' }], undefined])
  }
  // What the others wear is no reason to go down.
  const { live, play } = film(out({ how: 'bar' }))
  play(60)
  live.wants = everyoneFrom({ him: {}, minis: [{}, {}, { hat: 'wizard' }, {}, {}] })
  play(90, () => expect(live.swap).toBe(undefined))
})

test('if something else is ticked meanwhile he changes over as from one scene to the next', () => {
  for (const [how, more] of WAYS) {
    for (const [other, next] of WAYS.filter(([to]) => to !== how)) {
      const { live, tell, play } = film(out(more))
      play(90)
      const from = live.scene
      tell(out({ ...more, ...next, how: other }))
      const scenes: Scene[] = []
      let frames = 0
      play(150, parts => {
        if (scenes.at(-1) !== live.scene) scenes.push(live.scene)
        if (live.scene === from) frames += 1
        expect(isInside(parts)).toBe(true)
      })
      expect([how, other, scenes.length, scenes[0] === from, frames <= 45, live.cap]).toEqual([how, other, 2, true, true, other === 'nightcap' ? 1 : 0])
    }
  }
})

test('a compaction, an agent and a message for one get him up, and afterwards he goes back to sleep at the same computer', () => {
  for (const act of ['compact', 'team'] as const) {
    const { live, tell, play } = film(out({}, { computer: 3 }), { room: 2 })
    play(60)
    const helpers = act === 'team' ? [0, 1] : []
    tell(doing(act, { computer: 3, helpers, spent: spent() }))
    let before = play(1)
    play(60, parts => {
      // At the same computer nothing jumps, and no page of his is left on the screen.
      if (act === 'team' && live.swap === undefined) expect(differ(before.filter(([x]) => x >= 76), parts.filter(([x]) => x >= 76)) <= 300).toBe(true)
      before = parts
    })
    expect([act, live.scene, live.computer, live.shown?.act === 'zeds' && act === 'team', live.clock]).toEqual([act, act, 3, false, 0])
    tell(out({}, { computer: 3 }))
    play(400, parts => expect(isInside(parts, WIDTH + 2 * HELPER_WIDTH)).toBe(true))
    expect([act, live.scene, live.computer, live.helpers.length, live.since > 28]).toEqual([act, 'nap', 3, 0, true])
  }
  // A letter that comes in just then is let be.
  const { live, tell, play } = film(doing('reply', { mail: [] }))
  play(30)
  tell(out({}, { mail: [{ id: 1, way: 'in' }] }))
  play(200, () => expect(live.show).toBe(undefined))
  expect(live.scene).toBe('nap')
})

test('a letter, or a message to an agent, that comes while he sleeps only plays once he is up and at his work', () => {
  for (const computer of ALL) {
    for (const mail of [{ id: 1, way: 'in' }, { id: 1, way: 'out' }, { id: 1, way: 'out', to: 0 }] as const) {
      const { live, tell, play } = film(out({}, { computer }), { room: 1 })
      play(60)
      tell(doing(mail.way === 'in' ? 'think' : 'reply', { computer, mail: [mail], helpers: [0] }))
      const during = new Set<Scene>()
      play(150, (_, { scene, show }) => void (show !== undefined && during.add(scene)))
      expect([computer, mail, [...during]]).toEqual([computer, mail, [mail.way === 'in' ? 'think' : 'reply']])
    }
  }
})

test('a command still running keeps its little terminal on behind the clock on the message box, not at his desk', () => {
  const hasTerminal = (parts: readonly Part[]): boolean => parts.some(([, , w, , color]) => w === 19 && color === '#0c0c0c')
  for (const [how, more] of WAYS) {
    const { live, tell, play } = film(out(more, { shell: 'running' }))
    const isStanding = how === 'nightcap' || more.isAtDesk === false
    const parts = play(60)
    expect([how, hasTerminal(parts), hasClock(parts)]).toEqual([how, isStanding, how !== 'bar'])
    if (!isStanding) continue
    expect(parts.findIndex(([, , w]) => w === 19) < parts.findIndex(([, , w, , color]) => w === 25 && color === GRAY)).toBe(true)
    // Its tick can still be seen over it, and then it sinks away.
    tell(out(more, { shell: 'completed' }))
    let green = 0
    play(60, now => void (green = Math.max(green, dotsOf(now).filter(color => color === '#5fd38a').length / 4)))
    expect([how, green > 14, live.leftOn, live.scene]).toEqual([how, true, undefined, how === 'nightcap' ? 'spent' : 'flop'])
  }
  // One that is on already makes room for the board at the bar.
  const { live, tell, play } = film(doing('idle', { shell: 'running' }))
  expect(hasTerminal(play(60))).toBe(true)
  tell(out({ how: 'bar' }, { shell: 'running' }))
  expect([hasTerminal(play(200)), live.scene, live.clock > 0]).toEqual([false, 'bar', true])
})

test('told to move after all he goes on from the picture he was held still in, wherever that found him', () => {
  for (const [how, more] of WAYS) {
    for (const frames of [2, 9, 60, 900]) {
      const { live, tell, play, moves } = film(doing('reply'), { isStill: true })
      play(30)
      tell(out(more))
      let before = play(frames)
      const { scene } = live
      if (scene === 'reply') continue
      moves()
      play(60, parts => {
        const jump = differ(before, parts)
        expect([how, frames, live.scene, jump, jump <= (isTurning(parts) ? A_PAGE : 150), isInside(parts)]).toEqual([how, frames, scene, jump, true, true])
        before = parts
      })
    }
  }
})

test('with motion turned down there is one still picture of each, with its clock, and no typing', () => {
  for (const [how, more] of WAYS) {
    const { live, tell, play, set } = film(doing('reply'), { isStill: true })
    play(30)
    tell(out(more))
    play(30)
    const still = JSON.stringify(play(1))
    const wrong = new Set<string>()
    set(NOW + 1000)
    play(900, parts => JSON.stringify(parts) !== still && wrong.add(how))
    const parts = play(1)
    expect([how, [...wrong], hasClock(parts) || how === 'bar', live.scene !== 'reply', isInside(parts)]).toEqual([how, [], true, true, true])
    // Nothing rings: once it is time he simply stands there.
    set(UNTIL)
    tell(doing('idle'))
    play(12)
    expect([how, live.scene, live.rung, live.clock, live.idle]).toEqual([how, 'idle', undefined, 0, undefined])
  }
})
