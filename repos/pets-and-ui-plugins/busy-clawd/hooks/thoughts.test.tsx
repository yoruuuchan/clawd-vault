import type { On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'

import type { Act, Doing } from '../types'
import { greet, press, step as answer, typing } from './clicks'
import { begin, betweenOf, dropOf, hear, isMoving, move, stillOf, tick, timeOf } from './motion'
import type { Live } from './motion'
import { test } from './patient'
import { deliver } from './post'
import { COMPUTERS, frame, HEIGHT, PER_COLUMN, PER_ROW, WIDTH } from './scenes'
import type { Part } from './scenes'
import { maybeSilly, SILLIES, sillyFor } from './thoughts'
import { THERE_IS } from './wardrobe'

// What he does now and then instead of only thinking: how each goes, when it comes, and that it never keeps him.

const at = (now: Partial<Doing> = {}): Doing => ({ act: 'think', task: 'reply', computer: 0, helpers: [], born: 9, ...now })
let ticks = 0
const step = (live: Live, isWatched = true, isStill = false): Part[] => {
  if (ticks++ % 3 === 0) tick(live, isWatched)
  deliver(live, 0, isStill)
  move(live, 0, isStill)
  answer(live, isStill)
  const helpers = typing(live)
  greet(live, isStill)

  return frame(live.scene, isStill ? 18 : timeOf(live), live.computer, live.shown, { helpers, room: 0 }, dropOf(live), undefined, false, isStill ? stillOf(live) : betweenOf(live))
}
const play = (live: Live, frames: number, see: (parts: Part[]) => void = () => undefined, isWatched = true): void => {
  for (let i = 0; i < frames; i++) see(step(live, isWatched))
}
/** Him in the middle of a think, and as calm as he can be. */
const thinker = (now: Partial<Doing>): Live => {
  const live = begin(at(now))
  // Long enough for him to be free to go, and not long enough for anything silly.
  play(live, 60)
  live.lids.next = 1e9
  return live
}
const isWell = (parts: readonly Part[]): boolean =>
  parts.length < 160 && parts.every(([x, y, w, h]) => x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= WIDTH && y + h <= HEIGHT && [x, y, w, h].every(n => Number.isInteger(n * 2)))
/** How many of his pixels differ between two pictures. */
const inks = new Map<string, number>()
const gridOf = (parts: readonly Part[]): Int16Array => {
  const grid = new Int16Array(WIDTH * HEIGHT)
  for (const [x, y, w, h, color] of parts) {
    const ink = inks.get(color) ?? inks.size + 1
    inks.set(color, ink)
    for (let j = Math.round(y); j < Math.min(HEIGHT, Math.round(y + h)); j++) grid.fill(ink, j * WIDTH + Math.max(0, Math.round(x)), j * WIDTH + Math.min(WIDTH, Math.round(x + w)))
  }
  return grid
}
const differ = (one: Int16Array, other: Int16Array): number => one.reduce((n, ink, i) => (ink === other[i] ? n : n + 1), 0)
/** Everywhere each of them can come up. */
const EVERYWHERE = SILLIES.flatMap(({ isAtDesk }, which) => [...Array.from({ length: COMPUTERS }, (_, computer) => ({ act: 'think' as Act, computer, silly: which })), ...(isAtDesk === true ? [] : [{ act: 'ponder' as Act, computer: 0, silly: which }])])
/** A head that comes down, a step to the side, a page of dots: he moves no more than that from one frame to the next. */
const A_LITTLE = 190

test('there are six, each a few calm seconds long, that start from his plain thought and come back to it', () => {
  expect([SILLIES.length, new Set(SILLIES.map(({ name }) => name)).size]).toEqual([6, 6])
  for (const now of EVERYWHERE) {
    const { name, lasts } = SILLIES[now.silly] ?? { name: '', lasts: 0 }
    expect([name, lasts >= 40 && lasts <= 90]).toEqual([name, true])
    const live = thinker(now)
    const plain = gridOf(step(live))
    live.silly = { which: now.silly, t: 0 }
    let last = plain
    let most = 0
    let busiest = 0
    const isOff = (parts: readonly Part[]): boolean => {
      const [side = 0] = parts.findLast(([, , w, , color]) => w === 24 && color === '#d97757') ?? []
      return parts.some(([x, , w, h, color]) => color === '#1f1e1d' && w === 2 && h === 4 && x < side + 40 && (x < side + 1 || x + w > side + 23))
    }
    play(live, lasts * 3 + 3, parts => {
      if (!isWell(parts)) expect([name, now, live.silly?.t, parts.length]).toBe('inside, sharp and little enough to draw')
      // His eyes stay on his face.
      if (isOff(parts)) expect([name, now, live.silly?.t]).toBe('with both eyes on his face')
      const grid = gridOf(parts)
      most = Math.max(most, differ(last, grid))
      busiest = Math.max(busiest, differ(plain, grid))
      last = grid
    })
    // The bubble pops all at once, as they do.
    expect([name, now, most, most <= (name.includes('pops') ? 900 : A_LITTLE)]).toEqual([name, now, most, true])
    // There is something to see, and nothing is left of it but the dots, which come and go, and where he looks.
    expect([name, now, busiest > 60, live.silly, differ(plain, last) <= 9 * 3 + 32]).toEqual([name, now, true, undefined, true])
  }
})

test('with something else to do he puts it away within half a second, wherever he is in it, and without a jump', () => {
  for (const now of EVERYWHERE) {
    const lasts = SILLIES[now.silly]?.lasts ?? 0
    for (let t = 1; t < lasts; t += 3) {
      const live = thinker(now)
      live.silly = { which: now.silly, t }
      let last = gridOf(step(live))
      // A big bubble has far to go in that time, and it may just be popping.
      const isBig = SILLIES[now.silly]?.name.includes('pops') === true
      const isPopping = isBig && t > 38 && t < 48
      const next: Act = now.act === 'think' ? 'reply' : 'idle'
      hear(live, at({ ...now, act: next }))
      let took = 0
      play(live, 30, parts => {
        if (!isWell(parts)) expect([now, t]).toBe('inside and sharp')
        const grid = gridOf(parts)
        if (live.scene === now.act) {
          took += 1
          const by = differ(last, grid)
          if (by > (isPopping ? 900 : isBig ? 300 : 260)) expect([now, t, took, by]).toBe('no jump')
        }
        last = grid
      })
      expect([now, t, took <= 16, live.scene, live.silly]).toEqual([now, t, true, next, undefined])
    }
  }
})

test('the rain cloud is gray all over, also its two small ones beside a wide hat', () => {
  const rains = SILLIES.findIndex(({ name }) => name === 'Gets rained on')
  const PALE = '#c9d6ce'
  for (const hat of [undefined, ...THERE_IS.hat]) {
    for (let computer = 0; computer < COMPUTERS; computer++) {
      const parts = frame('think', 99, computer, undefined, { helpers: [], room: 0 }, 0, undefined, false, { silly: { which: rains, t: 40, into: 1 }, outfit: { ...(hat !== undefined && { hat }) } })
      const grid = gridOf(parts)
      const [side = 0, top = 0] = parts.findLast(([, , w, , color]) => w === 24 && color === '#d97757') ?? []
      const ink = inks.get(PALE)
      // Beside his head and over it, where nothing else is that color.
      const pale = Array.from({ length: top * 30 }, (_, i) => grid[Math.floor(i / 30) * WIDTH + side - 18 + (i % 30)]).filter(one => one === ink)
      // Some hats have a little of that color themselves.
      const own = frame('pause', 0, computer, undefined, { helpers: [], room: 0 }, 0, undefined, false, { isResting: true, beat: 0, outfit: { ...(hat !== undefined && { hat }) } })
      const has = gridOf(own)
      const its = Array.from({ length: top * 30 }, (_, i) => has[Math.floor(i / 30) * WIDTH + side - 18 + (i % 30)]).filter(one => one === ink)
      expect([hat, computer, pale.length <= its.length]).toEqual([hat, computer, true])
    }
  }
})

test('it only comes once he has thought for a few seconds, while somebody looks, if he is to, and again after a good while', () => {
  const when = (now: Partial<Doing>, isWatched = true): number[] => {
    const live = begin(at(now))
    const starts: number[] = []
    for (let i = 0, was = false; i < 1500; i++) {
      step(live, isWatched)
      const is = live.silly !== undefined
      if (is && !was) starts.push(Math.round(i / 3))
      was = is
    }
    return starts
  }
  for (const now of EVERYWHERE) {
    const [first = 0, second = 0] = when(now)
    expect([now, first >= 40 && first <= 45, second - first >= 200]).toEqual([now, true, true])
    // Never when nobody is there to see it, and not without being told to.
    expect(when(now, false)).toEqual([])
    expect(when({ act: now.act })).toEqual([])
  }
  // What takes a desk doesn't come up without one, nor something that another version knows.
  expect([when({ act: 'ponder', silly: 0 }), when({ silly: 99 }), when({ silly: -1 })]).toEqual([[], [], []])
  // Nor in a think that is soon over, or while he does anything else.
  const quick = begin(at({ silly: 2 }))
  for (let i = 0; i < 40; i++) {
    hear(quick, at({ act: i % 2 === 0 ? 'read' : 'think', silly: 2 }))
    play(quick, 60, () => expect(quick.silly).toBe(undefined))
  }
  for (const act of ['reply', 'pause', 'idle', 'team'] as const) expect(when({ act, silly: 1 })).toEqual([])
})

test('clicked in the middle of it, he puts it away and smiles, and nothing comes over his smile', () => {
  for (const now of EVERYWHERE.filter(({ computer }) => computer % 2 === 0)) {
    const live = thinker(now)
    live.silly = { which: now.silly, t: 20 }
    let parts = step(live)
    // Somewhere on him, wherever that is now.
    const [x = 0, y = 0, , h = 0] = parts.find(([, , w, , color]) => w === 24 && color === '#d97757') ?? []
    press(live, 0, { type: 'down', button: 'left', x: 0, y: 0, fine: { x: (x + 1) / PER_COLUMN, y: (y + h - 1) / PER_ROW } } as never, () => parts)
    live.untilSilly = Math.max(live.untilSilly, 0)
    let smiled = 0
    play(live, 90, drawn => {
      parts = drawn
      const isSmiling = drawn.filter(([, , w, tall, color]) => w === 2 && tall === 2 && color === '#1f1e1d').length >= 6
      smiled += Number(isSmiling)
      if (isSmiling) expect(live.silly).toBe(undefined)
    })
    expect([now, smiled > 15]).toEqual([now, true])
  }
})

test('a message, something else to wear, and motion turned down in the middle of it all just end it', () => {
  for (const which of [0, 1, 2, 3, 4, 5]) {
    const busy = thinker({ silly: which, mail: [{ id: 2, way: 'out' }] })
    busy.silly = { which, t: 20 }
    hear(busy, at({ silly: which, mail: [{ id: 2, way: 'out' }, { id: 3, way: 'in' }] }))
    let hasBoth = false
    play(busy, 60, () => void (hasBoth ||= busy.silly !== undefined && busy.show !== undefined && busy.show.t > 5))
    expect([hasBoth, busy.show !== undefined]).toEqual([false, true])

    const dressing = thinker({ silly: which })
    dressing.silly = { which, t: 20 }
    dressing.wants = { ...dressing.wants, him: { hat: 'crown' } }
    play(dressing, 60, () => {
      if (dressing.swap !== undefined) expect(dressing.silly).toBe(undefined)
    })
    expect(dressing.outfit).toEqual({ hat: 'crown' })

    const still = thinker({ silly: which })
    still.silly = { which, t: 20 }
    const parts = step(still, true, true)
    expect([still.silly, isWell(parts)]).toEqual([undefined, true])
    expect(isMoving(still)).toBe(false)
  }
})

// ---- Which one, and how often ----

const nameOf = (which = -1): string => SILLIES[which]?.name ?? 'none'

test('a working word of the terminal gets the one that goes with it, and any other word, or none, just any', () => {
  const wanted = { Flibbertigibbeting: 'Spins', Smooshing: 'Bonks', Bamboozling: 'Gets tangled', Noodling: 'Gets tangled', Juggling: 'Juggles', Marinating: 'Gets rained on', Percolating: 'Blows it up' }
  for (const [word, name] of Object.entries(wanted)) {
    for (let i = 0; i < 20; i++) expect([word, nameOf(sillyFor('think', word)).startsWith(name)]).toEqual([word, true])
    expect(sillyFor('think', word.toLowerCase())).toBe(sillyFor('think', word))
  }
  for (const word of ['Thinking', 'Creating notes.md', 'Working', '', undefined]) {
    const all = new Set(Array.from({ length: 300 }, () => sillyFor('think', word)))
    expect([word, [...all].sort()]).toEqual([word, [0, 1, 2, 3, 4, 5]])
  }
  // On his feet there is no desk to bonk, whatever the word.
  for (const word of ['Smooshing', undefined]) expect(new Set(Array.from({ length: 300 }, () => sillyFor('ponder', word))).has(0)).toBe(false)
})

test('about one think in six is a silly one', () => {
  const many = Array.from({ length: 6000 }, () => maybeSilly('think')).filter(which => which !== undefined).length
  expect(many > 800 && many < 1200).toBe(true)
})

test('each think is silly or not from beginning to end, nothing else ever is, and the desktop’s own words are not looked at', async ($, on) => {
  const seen: Doing[] = []
  on('state.get', { key: 'crew' }, () => ({ value: { value: seen.at(-1), version: seen.length } }))
  on('state.set', { key: 'crew' }, (_, e) => {
    seen.push(e.value as Doing)
    return { value: { isSet: true, version: seen.length } }
  })
  engine(on)
  let thinks = 0
  let sillies = 0
  for (let i = 0; i < 150; i++) {
    const from = seen.length
    await $.turn.start({ text: 'Juggling', turnId: `t${i}` })
    await $.tool.call({ tool: 'Bash', command: 'ls' })
    for await (const piece of $.turn.step({ turnId: `t${i}`, index: 0, model: 'm', messageCount: 1 })) void piece
    await $.turn.complete({ turnId: `t${i}`, answer: 'x', durationMs: 1, isAborted: false, reason: 'answer' })
    let before: Doing | undefined
    for (const now of seen.slice(from)) {
      const isThinking = now.act === 'think' || now.act === 'ponder'
      if (!isThinking) expect(now.silly).toBe(undefined)
      // Whatever he did in between may have been too quick to be told of, but then he thinks over something else.
      const isSame = before?.act === now.act && before.task === now.task
      if (isThinking && isSame) expect(now.silly).toBe(before?.silly)
      if (isThinking && !isSame) {
        thinks += 1
        sillies += Number(now.silly !== undefined)
      }
      before = now
    }
  }
  expect([thinks > 250, sillies > thinks / 12, sillies < thinks / 3]).toEqual([true, true, true])
})

function engine(on: On): void {
  mock.clock(on, { now: 1_000_000 })
  on('agent.list', () => ({ value: [] }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('tool.call', () => ({ result: {} }))
  on('turn.step', async function* (_, e) {
    yield { kind: 'text', index: 0, text: 'Hello' } as never
    return { turnId: e.turnId, index: e.index, answer: 'Hello', toolUses: [], stopReason: 'end_turn', usage: null } as const
  })
}
