import type { On } from 'claude-code'
import { expect } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import type { Act, Doing, Mail } from '../types'
import { greet, press, step, typing } from './clicks'
import { begin, betweenOf, dropOf, hear, idleOf, isMoving, move, stillOf, tick, timeOf } from './motion'
import type { Live } from './motion'
import { test } from './patient'
import { deliver } from './post'
import { INSET } from './pixels'
import { COMPUTER, COMPUTERS, frame, HEIGHT, HELPER_WIDTH, PER_COLUMN, PER_ROW, WIDTH } from './scenes'
import type { Part, Scene } from './scenes'

const [CLAY, HAND, PAPER, WALL, INK] = ['#d97757', '#bf5f3e', '#f4f1ea', '#33443c', '#1f1e1d'] as const

// ---- What it looks like ----

type Film = { live: Live; tell: (now: Partial<Doing>) => void; play: (frames: number, see?: (parts: Part[], live: Live) => void) => Part[]; click: (x: number, y: number) => void }
/** Plays him frame by frame as `clawd.tsx` does. `turn` is 0 for a plane or jelly to be next, and 1 for a call or a walk. */
const film = (start: Partial<Doing> & { act: Act }, turn = 0, room = 0, isStill = false): Film => {
  let doing: Doing = { task: 'code', computer: 2, helpers: [], born: 9, mail: [{ id: 2 + turn, way: 'out' }], ...start }
  const live = begin(doing)
  let i = 0
  const draw = (): Part[] => {
    const shown = isStill && live.shown !== undefined ? { act: live.shown.act, t: 18 } : live.shown
    const helpers = isStill ? live.helpers.map(helper => ({ ...helper, age: 60, isBlinking: false })) : typing(live)
    greet(live, isStill)
    return frame(live.scene, isStill ? 18 : timeOf(live), live.computer, shown, { helpers, room }, dropOf(live), idleOf(live), false, isStill ? stillOf(live) : betweenOf(live))
  }

  return {
    live,
    tell: now => hear(live, (doing = { ...doing, ...now })),
    play: (frames, see) => {
      for (const end = i + frames; i < end; i++) {
        if (i % 3 === 0) tick(live)
        deliver(live, room, isStill)
        move(live, room, isStill)
        step(live, isStill)
        see?.(draw(), live)
      }
      return draw()
    },
    click: (x, y) => press(live, room, { type: 'down', button: 'left', x: 0, y: 0, fine: { x: x / PER_COLUMN, y: y / PER_ROW } } as never, draw),
  }
}
const mail = (way: Mail['way'], ...to: number[]): { mail: Mail[] } => ({ mail: to.length === 0 ? [{ id: 9, way }] : to.map((id, i) => ({ id: 9 + i, way, to: id })) })
/** The two turns, and both ends of a letter. */
const LETTERS = [[0, 'out'], [0, 'in'], [1, 'out'], [1, 'in']] as const

const isInside = (parts: readonly Part[], width: number): boolean => parts.every(([x, y, w, h]) => x >= 0 && y >= 0 && x + w <= width && y + h <= HEIGHT)
const inks = new Map<string, number>()
/** What a frame looks like at every other pixel of every other row, which is quick and enough to see a jump by. */
const gridOf = (parts: readonly Part[], width: number): Int16Array => {
  const [wide, high] = [width / 2, HEIGHT / 2]
  const grid = new Int16Array(wide * high)
  const at = (n: number): number => Math.max(0, Math.ceil((n - 1) / 2))
  for (const [x, y, w, h, color] of parts) {
    const ink = inks.get(color) ?? inks.size + 1
    inks.set(color, ink)
    for (let j = at(y); j < Math.min(high, at(y + h)); j++) grid.fill(ink, j * wide + at(x), j * wide + Math.min(wide, at(x + w)))
  }
  return grid
}
/** Sees to it that he never jumps: by how many pixels at most two frames differ, as `differenceOf` counts elsewhere. */
const steady = (width: number, most: number, what: readonly unknown[]): ((parts: Part[], live: Live) => void) => {
  let before: Int16Array | undefined
  let [wasX, wasY] = [0, 0]
  return (parts, live) => {
    const [x = 0, y = 0] = parts.find(([left, , w, h, color]) => left >= width - WIDTH && w === 24 && h > 8 && color === CLAY) ?? []
    // He hops at most, wherever he sits.
    const isHopping = Math.abs(x - wasX) <= 3 && Math.abs(y - wasY) <= 4
    const now = gridOf(parts, width)
    const was = before ?? now
    const jump = 4 * now.reduce((n, ink, i) => (ink === was[i] ? n : n + 1), 0)
    // As he ducks or pops up, everything moves at once.
    const isSteady = before === undefined || live.swap !== undefined || (isHopping && jump <= most)
    if (!isSteady || parts.length >= 600 || !isInside(parts, width)) expect([...what, live.show?.age, x - wasX, y - wasY, jump, parts.length]).toBe('steady, small enough and inside')
    before = now
    ;[wasX, wasY] = [x, y]
  }
}
/** A letter on the move and the other Clawd, or a hop on the big keyboard. */
const A_STEP = 470
/** With minis at work and someone popping up besides. */
const WITH_MINIS = 560
const pictureOf = (live: Live): string => JSON.stringify([live.scene, live.shown, live.beat, live.since])

test('the glass and his hands are where each computer has them', () => {
  COMPUTER.turns.forEach(({ place: { glass, hands } }, computer) => {
    const parts = frame('think', 0, computer, { act: 'reply', t: 8 }, undefined, 0, undefined, false, { isResting: true })
    const [x, y, w, h] = glass
    expect([computer, parts.some(([a, b, c, d, color]) => a === x + 12 && b === y && c === w && d === h && color === PAPER)]).toEqual([computer, true])
    const seen = parts.filter(([, , c, d, color]) => c === 4 && d === 4 && color === HAND).map(([a, b]) => [a - 12, b])
    expect([computer, seen]).toEqual([computer, hands.flatMap(hand => (hand === undefined ? [] : [[...hand]]))])
  })
})

test('a letter plays at whichever computer he has, without a jump, and his work goes on from exactly where it stopped', () => {
  for (const [turn, way] of LETTERS) {
    for (let computer = 0; computer < COMPUTERS; computer++) {
      // Every kind of work somewhere, and both of the keys he may stand on.
      const works = [['code', 45], ['command', 56], ['read', 64], ['web', 50], ['team', 47], ['stuck', 70]] as const
      for (const [act, from] of works.filter((_, i) => (i + computer + turn) % 2 === 0)) {
        const { live, tell, play } = film({ act, computer }, turn)
        play(from)
        tell(mail(way))
        // He finishes his movement first, within half a second.
        let frames = 0
        while (live.show === undefined) {
          play(1)
          frames += 1
        }
        expect([act, frames <= 17, dropOf(live)]).toEqual([act, true, 0])
        const [stopped, screen, began] = [pictureOf(live), live.shown?.t, live.show.age]
        const see = steady(WIDTH, A_STEP, [turn, way, computer, act])
        see(play(0), live)
        let lasted = 0
        while (live.show !== undefined) {
          expect([live.show.way, live.show.isGetting]).toEqual([turn === 0 ? 'jelly' : 'walk', way === 'in'])
          expect([computer, live.computer, live.swap, pictureOf(live)]).toEqual([computer, computer, undefined, stopped])
          play(1, see)
          lasted += 1
        }
        expect([way, began, lasted >= 105 && lasted <= 118]).toEqual([way, began, true])
        play(20, act === 'read' || act === 'team' || act === 'web' ? undefined : see)
        expect([act, live.scene, (live.shown?.t ?? 0) - (screen ?? 0) < 8, live.isResting]).toEqual([act, act, true, undefined])
      }
    }
  }
})

// ---- Reading it ----

/** Someone's eyes along a line, a page a little lower, or a thought that comes up: all that moves while a letter is read. */
const A_LOOK = 180
/** A second, in frames, and the frame that it takes to hear of something. */
const A_SECOND = 31
/** A letter that comes to him, or one that he has just written, and from then on Claude thinks. */
const post = (way: Mail['way'], turn: number, computer: number, isStill = false): Film => {
  const one = film({ act: way === 'in' ? 'idle' : 'reply', computer }, turn, 0, isStill)
  one.play(45 + turn)
  one.tell({ ...mail(way), ...(way === 'in' && { act: 'think' }) })
  if (way === 'out') one.play(3)
  one.tell({ act: 'think' })
  return one
}
const isOpen = ({ show }: Live): boolean => show?.read !== undefined
/** The other one, if he is there and whole, and whether he grins: his eyes are the only arches that small. */
const otherOf = (parts: readonly Part[]): { x: number; y: number; isGrinning: boolean } | undefined => {
  const [x, y] = parts.find(([left, , w, h, color]) => left > 54 && w === 16 && h === 11 && color === CLAY) ?? []

  return x === undefined || y === undefined ? undefined : { x, y, isGrinning: parts.filter(([left, , w, h, color]) => left > 54 && w === 1 && h === 1 && color === INK).length === 6 }
}
/** Has Claude go on, and answers how long it takes until his work is back, and how long the other one stands there grinning. */
const goOn = ({ live, tell, play }: Film, act: Act, see?: (parts: Part[], live: Live) => void): { frames: number; grins: number } => {
  tell({ act })
  let [frames, grins, isGone] = [0, 0, false]
  let at: { x: number; y: number } | undefined
  while ((live.show !== undefined || live.scene !== act || live.cover !== undefined) && frames < 300) {
    play(1, parts => {
      see?.(parts, live)
      const other = otherOf(parts)
      if (other?.isGrinning === true) at ??= other
      if (at === undefined) return
      // He hops a little, and then he is off.
      if (other === undefined || Math.abs(other.x - at.x) > 1 || Math.abs(other.y - at.y) > 2) isGone = true
      else if (other.isGrinning && !isGone) grins += 1
    })
    frames += 1
  }
  return { frames, grins }
}

test('a letter is read for as long as Claude takes, be it a second or a minute, and then the other one grins and goes', () => {
  LETTERS.forEach(([turn, way], kind) => {
    for (const [i, seconds] of [1, 3, 60].entries()) {
      const computer = (kind + 2 * i) % COMPUTERS
      const what = [turn, way, computer, seconds]
      const one = post(way, turn, computer)
      const { live, play } = one
      let frames = 0
      while (!isOpen(live)) {
        play(1)
        frames += 1
      }
      expect([...what, frames <= 66]).toEqual([...what, true])
      let [thoughts, waits] = [0, 0]
      play(30 * seconds, (parts, { show }) => {
        waits += show?.away === undefined && show?.isOver === undefined && otherOf(parts)?.isGrinning === false ? 1 : 0
        thoughts += parts.some(([x, , w, , color]) => x < 54 && w === 24 && color === '#c9d6ce') ? 1 : 0
      })
      // After about six seconds there is his thought, and from then on it stays.
      expect([...what, waits, thoughts > 0, thoughts > 30 * (seconds - 7)]).toEqual([...what, 30 * seconds, seconds > 6, true])
      const next = (['command', 'reply', 'web', 'team'] as const)[(kind + i) % 4] ?? 'code'
      const { frames: takes, grins } = goOn(one, next, steady(WIDTH, A_STEP, [...what, next]))
      expect([...what, takes, takes <= A_SECOND, grins >= 15]).toEqual([...what, takes, true, true])
    }
  })
})

test('reading never jumps, not even where it begins again, at any computer', () => {
  for (const [turn, way] of LETTERS) {
    for (let computer = 0; computer < COMPUTERS; computer++) {
      const { live, play } = post(way, turn, computer)
      play(66)
      // Longer than every round of it.
      play(620, steady(WIDTH, A_LOOK, ['reading', turn, way, computer]))
      expect([way, computer, (live.show?.read ?? 0) > 204]).toEqual([way, computer, true])
    }
  }
})

test('whenever Claude goes on there is no jump, he is back at work soon, and nobody leaves without a grin once the letter is open', () => {
  const acts = ['reply', 'command', 'code', 'read', 'web', 'team', 'stuck', 'done'] as const
  let n = 0
  for (const [turn, way] of LETTERS) {
    for (let computer = 0; computer < COMPUTERS; computer++) {
      // Every tenth of a second, at one computer or another.
      for (let after = computer + 1; after < 65; after += COMPUTERS) {
        const act = acts[n++ % acts.length] ?? 'code'
        const what = [turn, way, computer, after, act]
        const one = post(way, turn, computer)
        const { live, play } = one
        play(Math.max(0, 3 * after - 1))
        const see = steady(WIDTH, A_STEP, what)
        play(1, see)
        const { age = -9, read = 0 } = live.show ?? {}
        // Only one that has changed hands is read, and one that is open is read for a second at least.
        const isHis = age >= (way === 'in' ? 17 : 10.5)
        const most = !isHis ? 24 : A_SECOND + Math.ceil(3 * Math.max(0, 10 - read + (way === 'in' ? 21.5 : 16.5) - age)) + 1
        const { frames, grins } = goOn(one, act, see)
        // The response may be over before the letter is open, and that comes first.
        const isCut = !isHis || (act === 'done' && !(read > 0))
        const isSoon = act === 'done' || frames <= most
        expect([...what, age, frames, isSoon, isCut || grins >= 15, live.show, live.stop, live.post.waiting.length]).toEqual([...what, age, frames, true, true, undefined, undefined, 0])
        // What scrolls by itself moves more than that.
        play(20, act === 'read' || act === 'team' || act === 'web' ? undefined : see)
      }
    }
  }
})

test('while a letter is read a second one is let be, a message to an agent has its turn, and he can change what he has on', () => {
  for (const [turn, way] of LETTERS) {
    const { live, tell, play } = post(way, turn, 2)
    play(90)
    tell({ mail: [{ id: 9, way }, { id: 10, way: 'in' }, { id: 11, way: 'out' }] })
    live.wants = { ...live.wants, him: { hat: 'santa' } }
    play(40)
    expect([turn, way, live.outfit, live.swap, live.post.waiting, isOpen(live), live.show?.away]).toEqual([turn, way, { hat: 'santa' }, undefined, [], true, undefined])
    tell({ mail: [{ id: 12, way: 'out', to: 0 }] })
    play(45)
    expect([turn, way, live.scene, live.show?.way]).toEqual([turn, way, 'think', 'call'])
    play(60)
    expect([turn, way, live.scene, live.show]).toEqual([turn, way, 'think', undefined])
  }
})

test('with motion turned down a letter is one still picture for as long as it is read', () => {
  for (const [turn, way] of LETTERS) {
    for (const [computer, seconds] of [0, 1, 3, 10, 60].entries()) {
      const { live, tell, play } = post(way, turn, computer, true)
      const looks = new Set<string>()
      while (live.show === undefined) play(1)
      play(30 * seconds, parts => looks.add(JSON.stringify(parts)))
      tell({ act: 'command' })
      let frames = 0
      while (live.scene !== 'command' && frames < 100) {
        play(1)
        frames += 1
      }
      // And never for less than a second.
      expect([turn, way, seconds, looks.size, live.show, seconds === 0 ? frames > 25 && frames <= 36 : frames <= 6]).toEqual([turn, way, seconds, Math.min(1, seconds), undefined, true])
    }
  }
})

test('the other Clawd stays small, is whole, and is only ever on the glass but for a stub', () => {
  for (const [turn, way] of LETTERS) {
    const { live, tell, play } = film({ act: 'code' }, turn)
    play(45)
    tell(mail(way))
    let seen = 0
    play(140, parts => {
      const his = parts.filter(([x, , w, h, color]) => color === CLAY && x > 12 + 48 && w > 5 && h > 5)
      his.forEach(([x, , w, h]) => expect([w <= 16, h <= 11, x >= 60 && x + w <= 92]).toEqual([true, true, true]))
      if (his.some(([, , w, h]) => w === 16 && h === 11)) seen += 1
    })
    expect([turn, way, seen > 40, live.show]).toEqual([turn, way, true, undefined])
  }
})

test('both kinds take turns, each by itself, and one letter plays however many come', () => {
  const { live, tell, play } = film({ act: 'code', helpers: [0, 1] }, 0, 2)
  const ways: string[] = []
  const all: Mail[] = []
  const send = (...more: Omit<Mail, 'id'>[]): void => {
    more.forEach(one => all.push({ ...one, id: 10 + all.length }))
    tell({ mail: all.slice(-8) })
    let was: string | undefined
    play(160, () => {
      if (live.show?.way !== was && live.show !== undefined) ways.push(live.show.way)
      was = live.show?.way
    })
  }
  play(45)
  for (let i = 0; i < 4; i++) {
    send({ way: 'out' }, { way: 'in' }, { way: 'out' })
    send({ way: 'out', to: 1 })
  }
  expect(ways).toEqual(['jelly', 'plane', 'walk', 'call', 'jelly', 'plane', 'walk', 'call'])
})

/** Where each helper's page is held, by the helper's place, and whose laptop shows his face. */
const readers = (live: Live): (string | number)[][] => live.helpers.filter(({ reads }) => reads !== undefined).map(({ id, reads }) => [id, reads?.how ?? ''])
test('a message to an agent gets to the right mini, which reads it, nods and types on, and nobody else stops', () => {
  for (const turn of [0, 1]) {
    for (let computer = 0; computer < COMPUTERS; computer++) {
      const { live, tell, play } = film({ act: 'code', computer, helpers: [2, 0, 4] }, turn, 3)
      play(45)
      tell(mail('out', 4))
      const see = steady(WIDTH + 3 * HELPER_WIDTH, WITH_MINIS, ['mini', turn, computer])
      const how = turn === 0 ? 'page' : 'face'
      const looks = new Set<number>()
      let [from, frames] = [0, 0]
      play(110, parts => {
        see(parts, live)
        if (readers(live).length === 0) return
        expect(readers(live)).toEqual([[4, how]])
        frames += 1
        if (frames === 1) from = live.helpers[2]?.age ?? 0
        expect(live.helpers[2]?.age).toBe(from)
        parts.filter(([x, , w, , color]) => x === 1 + INSET && w === 12 && color === CLAY).forEach(([, y]) => looks.add(y))
      })
      expect([turn, frames > 35 && frames < 60, [...looks].sort(), readers(live), (live.helpers[2]?.age ?? 0) > from]).toEqual([turn, true, [37, 38], [], true])
      expect([live.scene, live.show, live.planes]).toEqual(['code', undefined, []])
    }
  }
})

test('an agent that had left pops up with its message and not before, even if it is done again by then', () => {
  for (const turn of [0, 1]) {
    for (const isDone of [false, true]) {
      const { live, tell, play } = film({ act: 'code', helpers: [2] }, turn, 3)
      play(45)
      tell({ ...mail('out', 6), helpers: [2, 6] })
      const see = steady(WIDTH + 3 * HELPER_WIDTH, WITH_MINIS, ['back', turn, isDone])
      const mini = (): Live['helpers'][number] | undefined => live.helpers.find(({ id }) => id === 6)
      let frames = 0
      while (mini()?.reads === undefined) {
        play(1, see)
        expect([mini()?.risen, mini()?.awaits]).toEqual(mini()?.reads === undefined ? [0, true] : [1, undefined])
        if (++frames === 20 && isDone) tell({ helpers: [2] })
      }
      expect([turn, frames > 40 && frames < 75]).toEqual([turn, true])
      play(30, see)
      expect([mini()?.risen, mini()?.place, mini()?.reads !== undefined]).toEqual([13, 1, true])
      play(80, see)
      expect([isDone, live.helpers.map(({ id }) => id)]).toEqual([isDone, isDone ? [2] : [2, 6]])
    }
  }
})

test('with no mini to be seen his screen is enough, and then the turn is still the plane\'s', () => {
  for (const [room, helpers] of [[0, [0]], [1, [0, 5]], [0, []]] as const) {
    const { live, tell, play } = film({ act: 'code', helpers }, 0, room)
    const to = helpers.at(-1) ?? 7
    play(45)
    tell(mail('out', to))
    play(30, parts => expect(isInside(parts, WIDTH + room * HELPER_WIDTH)).toBe(true))
    expect([room, live.show?.way, live.show?.isSeen, live.planes, live.post.last.message]).toEqual([room, 'call', false, [], 'call'])
    play(100)
    expect([room, live.show, readers(live), live.helpers.map(({ id }) => id)]).toEqual([room, undefined, [], [...helpers]])
  }
})

test('to several in a row there is more than one plane in the air, or the call stays up and the face changes; after six seconds a mini only nods', () => {
  for (const turn of [0, 1]) {
    const helpers = [0, 1, 2, 3, 4]
    const { live, tell, play } = film({ act: 'code', helpers }, turn, 5)
    play(45)
    tell(mail('out', ...helpers, 0))
    const see = steady(WIDTH + 5 * HELPER_WIDTH, WITH_MINIS, ['several', turn])
    const got = new Map<number, string>()
    let [most, breaks, was] = [0, 0, false]
    play(420, parts => {
      see(parts, live)
      most = Math.max(most, live.planes.length)
      if (was && live.show === undefined) breaks += 1
      was = live.show !== undefined
      live.helpers.forEach(({ id, reads }) => reads !== undefined && got.set(id, reads.how))
    })
    // The second message to the same mini comes while the first is still on its way.
    expect([turn, [...got.values()], most, breaks]).toEqual(turn === 0 ? [0, ['page', 'page', 'page', 'page', 'page'], 3, 1] : [1, ['face', 'face', 'face', 'face', 'face'], 0, 1])
  }
  const { live, tell, play } = film({ act: 'compact', helpers: [0] }, 0, 1)
  tell({ act: 'think', ...mail('out', 0) })
  live.post.waiting = [{ mail: { id: 9, way: 'out', to: 0 }, age: 61 }]
  live.post.seen = 9
  play(2)
  expect([readers(live), live.show, live.planes]).toEqual([[[0, 'nod']], undefined, []])
})

test('a letter that starts a response finds him standing about, asleep or on his laptop: he ducks once and pops up with it', () => {
  for (const turn of [0, 1]) {
    for (const was of ['idle', 'done', 'compact', 'sleep'] as const) {
      const { live, tell, play } = film({ act: was === 'sleep' ? 'idle' : was, computer: 0 }, turn)
      if (was === 'sleep') live.scene = live.wanted = 'sleep'
      play(60)
      tell({ act: 'think', computer: 3, ...mail('in') })
      const scenes: Scene[] = []
      let [ducks, frames] = [0, 0]
      let isDown = false
      const see = steady(WIDTH, A_STEP, ['standing', turn, was])
      while (scenes.at(-1) !== 'command' || live.show !== undefined) {
        play(1, see)
        frames += 1
        // He reads for as long as Claude takes it in.
        if (frames === 150) {
          expect([was, live.scene, (live.show?.read ?? 0) > 10]).toEqual([was, 'think', true])
          tell({ act: 'command' })
        }
        if (scenes.at(-1) !== live.scene) scenes.push(live.scene)
        if (dropOf(live) > 40 && !isDown) ducks += 1
        isDown = dropOf(live) > 40
        // From the first he shows of it, the wall is on his screen.
        if (live.scene === 'think' && dropOf(live) < HEIGHT && frames < 40) expect(live.show?.over).toBe(1)
      }
      expect([was, scenes.length, ducks, frames <= 150 + 31, live.computer]).toEqual([was, 3, 1, true, 3])
    }
  }
})

test('whatever can\'t wait comes within about a second of when it would have, and the message is put away without a jump', () => {
  const until = (one: Film, act: Act, see?: (parts: Part[], live: Live) => void): number => {
    for (let frames = 0; ; frames++) {
      if (one.live.scene === act || frames > 200) return frames
      one.play(1, see)
    }
  }
  const kinds = [...LETTERS.map(([turn, way]) => [turn, mail(way)] as const), [0, mail('out', 0)], [1, mail('out', 0)], [0, { ...mail('out', 6), helpers: [0, 6] }]] as const
  for (const [turn, what] of kinds) {
    // While he still stops for it, while it slides on, in the middle of a hop, and so on.
    for (const act of ['ponder', 'pause', 'idle', 'done', 'compact', 'spent'] as const) {
      for (let after = 7; after < 135; after += act === 'ponder' || act === 'done' ? 11 : 37) {
        const [one, other] = [0, 1].map(() => film({ act: 'code', computer: after % 2 === 0 ? 1 : after % COMPUTERS, helpers: [0] }, turn, 2)) as [Film, Film]
        one.play(45)
        other.play(45)
        one.tell(what)
        one.play(after - 1)
        // From the last frame before it on, or the first jump would go unseen.
        const see = steady(WIDTH + 2 * HELPER_WIDTH, WITH_MINIS, ['cut', turn, act, after])
        one.play(1, see)
        other.play(after)
        one.tell({ act, computer: 4 })
        other.tell({ act, computer: 4 })
        const late = until(one, act, see) - until(other, act)
        expect([turn, act, after, late, late <= 30]).toEqual([turn, act, after, late, true])
        // He celebrates only once it is all over, and does so in full.
        if (act !== 'pause') expect([act, one.live.show, one.live.stop, one.live.planes.every(({ fallen = 0 }) => fallen > 0.8)]).toEqual([act, undefined, undefined, true])
        if (act === 'done') expect(one.live.helpers.some(({ reads }) => reads !== undefined)).toBe(false)
      }
    }
  }
})

test('if only his work changes meanwhile he finishes the message first, and then that is what comes up', () => {
  // A letter has to be on its way by then, and one from someone else is read on if Claude begins to take it in.
  for (const [turn, what, after, acts] of [
    [0, mail('out'), 70, ['command', 'team', 'stuck']],
    [1, mail('in'), 70, ['command', 'team', 'stuck']],
    [0, mail('out', 0), 30, ['command', 'think', 'team', 'stuck']],
    [1, mail('out', 0), 30, ['command', 'think', 'team', 'stuck']],
  ] as const) {
    for (const to of acts) {
      const { live, tell, play } = film({ act: 'code', helpers: [0] }, turn, 1)
      play(45)
      tell(what)
      play(after)
      tell({ act: to })
      const see = steady(WIDTH + HELPER_WIDTH, WITH_MINIS, ['on', turn, to])
      let last = 0
      while (live.show !== undefined) {
        last = live.show.age
        expect(live.show.away).toBe(undefined)
        play(1, see)
      }
      play(20, see)
      expect([to, last >= 8.9, live.scene, live.shown?.act]).toEqual([to, true, to, to === 'think' ? 'code' : to])
    }
  }
})

test('clicked in the middle of a message he smiles once it is over, and a mini that reads ignores it', () => {
  const { live, tell, play, click } = film({ act: 'code', helpers: [0] }, 0, 1)
  /** Both of his eyes are arches then: six dots, two by two. */
  const isSmiling = (parts: readonly Part[]): boolean => parts.filter(([x, , w, h, color]) => x > HELPER_WIDTH && x < HELPER_WIDTH + 50 && w === 2 && h === 2 && color === INK).length === 6
  play(45)
  tell(mail('in'))
  play(40)
  click(HELPER_WIDTH + 12 + 24, 40)
  let during = 0
  while (live.show !== undefined) play(1, parts => void (during += live.show !== undefined && (live.show.age < 8 || live.show.age > 12) && isSmiling(parts) ? 1 : 0))
  let after = 0
  play(60, parts => void (after += isSmiling(parts) ? 1 : 0))
  expect([during, after > 15 && after < 32, live.scene]).toEqual([0, true, 'code'])
  // The mini: with its message, and then without.
  tell({ mail: [{ id: 10, way: 'out', to: 0 }] })
  while (live.helpers[0]?.reads === undefined) play(1)
  play(12)
  const arm = (): Set<number> => {
    const heights = new Set<number>()
    click(7, 42)
    play(24, parts => parts.filter(([x, , w, h, color]) => x === 13 + INSET && w === 2 && h === 2 && color === HAND).forEach(([, y]) => heights.add(y)))
    return heights
  }
  expect(Math.min(...arm())).toBe(38)
  play(60)
  expect(Math.min(...arm()) < 38).toBe(true)
})

test('with motion turned down there is one still picture of it for a moment, and then his work', () => {
  const kinds = [...LETTERS.map(([turn, way]) => [turn, mail(way)] as const), [0, mail('out', 0)], [1, mail('out', 0)]] as const
  for (const [turn, what] of kinds) {
    for (let computer = 0; computer < COMPUTERS; computer++) {
      const { live, tell, play } = film({ act: 'code', computer, helpers: [0] }, turn, 1, true)
      const work = JSON.stringify(play(30))
      tell(what)
      const looks: string[] = []
      play(90, parts => {
        expect([live.planes, isInside(parts, WIDTH + HELPER_WIDTH)]).toEqual([[], true])
        const now = JSON.stringify(parts)
        if (now !== looks.at(-1)) looks.push(now)
      })
      const [picture = ''] = looks
      expect([turn, computer, looks.length, looks.at(-1) === work, picture.includes(PAPER) && (picture.includes(WALL) || turn === 0)]).toEqual([turn, computer, 2, true, true])
    }
  }
})

test('drawn afresh, such as after a reload, nothing old plays again', () => {
  const { live, tell, play } = film({ act: 'code', helpers: [0], mail: [{ id: 7, way: 'out', to: 0 }, { id: 8, way: 'in' }] }, 0, 1)
  play(60, () => expect([live.show, live.stop, live.planes.length]).toEqual([undefined, undefined, 0]))
  tell({ act: 'think' })
  play(60, () => expect(live.show).toBe(undefined))
  expect(isMoving(live)).toBe(false)
  tell({ mail: [{ id: 8, way: 'in' }, { id: 9, way: 'in' }] })
  play(20)
  expect(live.show?.isGetting).toBe(true)
})

// ---- What sets it off ----

const settle = async (): Promise<void> => {
  for (let i = 0; i < 400; i++) await Promise.resolve()
}
const ended = { reason: 'answer', answer: 'Hello', durationMs: 1, isAborted: false } as const
type Listed = { id: string; name?: string; status: string }
/** Stands in for the rest of Claude Code. What a message answers, and what happens while it is on its way, a test says. */
const session = ($: Engine, on: On, before?: Partial<Doing>) => {
  const seen: Doing[] = before === undefined ? [] : [{ act: 'idle', task: null, computer: 0, helpers: [], born: 0, ...before }]
  let agents: Listed[] = []
  let answer: () => Promise<object> = async () => ({ isDelivered: true })
  let result: object = { result: {} }
  let now = 1_000_000
  on('clock.now', () => ({ value: now }))
  on('clock.after', async () => new Promise<never>(() => undefined))
  on('state.get', { key: 'crew' }, () => ({ value: { value: seen.at(-1), version: seen.length } }))
  on('state.set', { key: 'crew' }, (_, e) => {
    seen.push(e.value as Doing)
    return { value: { isSet: true, version: seen.length } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: {}, rateLimits: [{ kind: 'five_hour', percentUsed: 100 }] } }) as never)
  on('session.compact', () => new Promise<never>(() => undefined))
  on('agent.list', () => ({ value: agents }) as never)
  on('session.send', () => answer() as never)
  on('prompt.submit', (_, e) => (e.text.includes('drop me') ? { drop: 'no' } : { text: e.text }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('tool.call', () => result as never)
  on('classic.StopFailure', () => ({}))
  let turns = 0

  return {
    seen,
    last: () => seen.at(-1),
    mail: () => (seen.at(-1)?.mail ?? []).map(({ way, to }) => (to === undefined ? way : `${way} ${to}`)),
    lists: (list: Listed[]) => void (agents = list),
    answers: (by: typeof answer) => void (answer = by),
    waits: (ms: number) => void (now += ms),
    /** A prompt, and unless it is delivered into a response that is going on, the response it starts. */
    prompt: async (origin: object, text = 'hi', turnId?: string): Promise<string> => {
      await $.prompt.submit({ text, origin, ...(turnId !== undefined && { turnId }) } as never)
      const id = turnId ?? `t${++turns}`
      if (turnId === undefined) await $.turn.start({ text, turnId: id })
      await settle()
      return id
    },
    ends: async (turnId: string, reason: 'answer' | 'aborted' | 'error' = 'answer', agentId?: string): Promise<void> => {
      await $.turn.complete({ turnId, ...ended, reason, isAborted: reason === 'aborted', ...(agentId !== undefined && { agentId }) })
      await settle()
    },
    sends: async (to: string, more: object = {}): Promise<unknown> => {
      const done = await $.session.send({ to, text: 'x', origin: { kind: 'model' }, ...more } as never)
      await settle()
      return done
    },
    runs: async (tool: string, gives: object = { result: {} }, more: object = {}): Promise<unknown> => {
      result = gives
      const done = await $.tool.call({ tool, ...more } as never)
      await settle()
      return done
    },
  }
}
const PERSON = { kind: 'sdk' }
const PEER = { kind: 'peer' }
const LETTER = '<cross-session-message from="uds:x" from-name="y">\nhi\n</cross-session-message>'
const NOTE = '<agent-message from="bee">\nhi <cross-session-message from="z">\n</agent-message>'

test('a message that went through is one for his own agent, by id or by name, or else a letter', async ($, on) => {
  const { sends, prompt, lists, mail, last, answers } = session($, on)
  await prompt(PERSON)
  expect(last()?.act).toBe('ponder')
  await $.turn.start({ text: '', turnId: 'x', agentId: 'a1' })
  lists([{ id: 'a1', name: 'bee', status: 'running' }, { id: 'a2', name: 'ant', status: 'completed' }])
  expect(await sends('bee')).toEqual({ isDelivered: true })
  await sends('a1')
  // One that he has never seen at work gets a number then.
  await sends('ant')
  await sends('worker')
  await sends('local_1234')
  expect([mail(), last()?.act]).toEqual([['out 0', 'out 0', 'out 1', 'out', 'out'], 'think'])
  // Refused, by an agent of his, or by another mod.
  const refused = { isDelivered: false, reason: 'no' }
  answers(async () => refused)
  expect(await sends('bee')).toEqual(refused)
  await sends('worker')
  answers(async () => ({ isDelivered: true }))
  await sends('worker', { agentId: 'a1' })
  await sends('main', { agentId: 'a1' })
  await sends('worker', { origin: { kind: 'plugin', name: 'other' } })
  expect(mail().length).toBe(5)
})

test('an agent woken by a message is only there once the message has gone, and one that is refused holds nobody up', async ($, on) => {
  const { sends, prompt, lists, last, answers, seen, ends } = session($, on)
  await prompt(PERSON)
  const wakes = async (): Promise<void> => {
    await $.turn.start({ text: '', turnId: 'x', agentId: 'a1' })
    await settle()
  }
  await wakes()
  await ends('x', 'answer', 'a1')
  lists([{ id: 'a1', name: 'bee', status: 'idle' }])
  const from = seen.length
  answers(async () => {
    await wakes()
    expect(last()?.helpers).toEqual([])
    return { isDelivered: true }
  })
  await sends('bee')
  expect([last()?.helpers, last()?.mail]).toEqual([[0], [{ id: 1, way: 'out', to: 0 }]])
  expect(seen.slice(from).every(({ helpers, mail }) => helpers.length === 0 || mail !== undefined)).toBe(true)
  await ends('x', 'answer', 'a1')
  answers(async () => {
    await wakes()
    return { isDelivered: false, reason: 'no' }
  })
  await sends('bee')
  expect([last()?.helpers, last()?.mail?.length]).toEqual([[0], 1])
  // One already at work is never away.
  answers(async () => {
    expect(last()?.helpers).toEqual([0])
    return { isDelivered: true }
  })
  await sends('bee')
  expect(last()?.mail?.length).toBe(2)
})

test('the app\'s own tool for it is a letter too, but not starting a session, a mail, or a call that failed', async ($, on) => {
  const { runs, prompt, mail, last } = session($, on)
  await prompt(PERSON)
  const [app, says] = ['mcp__ccd_session_mgmt__send_message', (how: string): object => ({ result: [], text: `Message sent. (delivery: ${how}; message_id: 1)` })]
  expect(await runs(app, says('queued'))).toMatchObject(says('queued'))
  await runs(app, says('delivered'))
  expect([mail(), last()?.act]).toEqual([['out', 'out'], 'think'])
  await runs(app, says('undelivered'))
  await runs(app, { isError: true, result: 'no' })
  await runs(app, { deny: 'no' })
  await runs(app, says('delivered'), { agentId: 'a1' })
  await runs('mcp__ccd_session__start_session')
  await runs('mcp__gmail__send_message')
  expect(mail().length).toBe(2)
})

test('a letter from another session\'s Claude has him read it at his desk, and nothing else that comes in does', async ($, on) => {
  const { prompt, ends, waits, mail, last, seen } = session($, on)
  const t1 = await prompt(PEER, LETTER)
  // No thinking on his feet, not even for a moment.
  expect([mail(), last()?.act, seen.some(({ act }) => act === 'ponder')]).toEqual([['in'], 'think', false])
  await prompt(PEER, `Another Claude session sent a message:\n${LETTER}`, t1)
  await prompt({ kind: 'peer-send-message' }, 'hi', t1)
  expect(mail()).toEqual(['in', 'in', 'in'])
  const desk = last()?.computer
  await ends(t1)
  waits(60_000)
  // At another computer, as for any response.
  const t2 = await prompt(PEER, LETTER)
  expect([mail().length, last()?.act, last()?.computer === desk]).toEqual([4, 'think', false])
  await ends(t2)
  const others = ['composer', 'bridge', 'sdk', 'task-notification', 'scheduled-trigger', 'projects-relay', 'coordinator', 'observer', 'auto-continuation', 'unclassified', 'slack-ping'].map(kind => [{ kind }, LETTER] as const)
  for (const [origin, text] of [...others, [{ kind: 'channel', server: 'slack' }, LETTER], [{ kind: 'plugin', name: 'x' }, LETTER], [PEER, NOTE], [PEER, 'hi']] as const) {
    waits(60_000)
    const turn = await prompt(origin, text)
    await prompt(origin, text, turn)
    expect([origin.kind, mail().length]).toEqual([origin.kind, 4])
    await ends(turn)
  }
  // Turned away by another mod.
  waits(60_000)
  const t3 = await prompt(PERSON)
  await prompt(PEER, `${LETTER} drop me`, t3)
  expect([mail().length, last()?.act]).toEqual([4, 'ponder'])
})

test('out of usage or while compacting a letter is let be, and a stopped response has nothing more to show', async ($, on) => {
  const { prompt, ends, mail, last, waits, answers, sends } = session($, on)
  const t1 = await prompt(PERSON)
  await $.classic.StopFailure({ error: 'rate_limit' } as never)
  await ends(t1, 'error')
  expect(last()?.act).toBe('spent')
  const t2 = await prompt(PEER, LETTER)
  expect([mail(), last()?.act]).toEqual([[], 'ponder'])
  void $.session.compact({ trigger: 'auto', messages: [{ role: 'user', text: 'hi', toolUses: [] }] } as never).catch(() => undefined)
  await settle()
  await prompt(PEER, LETTER, t2)
  expect([mail(), last()?.act]).toEqual([[], 'compact'])
  await ends(t2)
  waits(60_000)
  const t3 = await prompt(PERSON)
  answers(async () => {
    await ends(t3, 'aborted')
    return { isDelivered: true }
  })
  await sends('worker')
  expect([mail(), last()?.act]).toEqual([[], 'idle'])
})

test('reloaded, he goes on counting from the last message, and it is really drawn on the message box', async ($, on) => {
  const { prompt, ends, mail, last } = session($, on, { mail: [{ id: 41, way: 'in' }] })
  await $.session.start({ cwd: 'C:/x', surface: 'desktop', isInteractive: true })
  await settle()
  const ui = await $.ui.mount({
    plugin: 'busy-clawd',
    component: 'BesidePrompt',
    requestId: 'site:beside-prompt',
    props: { maxColumns: 12, floatRows: 14, floatColumns: 150, isWorking: false, view: {} },
    surface: 'desktop',
  })
  const walls = async (): Promise<number> => (await ui.findAll({ type: 'Box', in: 'clawd-0' })).filter(box => (box as { props?: { backgroundColor?: unknown } }).props?.backgroundColor === WALL).length
  await ui.advance(1000)
  expect(await walls()).toBe(0)
  const turn = await prompt(PEER, LETTER)
  expect([mail(), last()?.mail?.at(-1)?.id]).toEqual([['in', 'in'], 42])
  await ui.redraw()
  await ui.advance(1500)
  expect((await walls()) > 0).toBe(true)
  // For as long as Claude takes it in, and no longer.
  await ui.advance(20_000)
  expect((await walls()) > 0).toBe(true)
  await ends(turn)
  await ui.redraw()
  await ui.advance(2000)
  expect(await walls()).toBe(0)
  await ui.unmount()
})
