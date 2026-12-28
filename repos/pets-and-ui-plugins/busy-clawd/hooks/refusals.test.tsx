import type { On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'

import type { Act, Doing } from '../types'
import { shakeAt, SHAKES, STOPS_SHAKING } from './cases'
import { press } from './clicks'
import { begin, betweenOf, dropOf, hear, isMoving, isShaking, move, stillOf, tick, timeOf } from './motion'
import type { Live } from './motion'
import { test } from './patient'
import { CLAY, INK, LEFT } from './pixels'
import { deliver } from './post'
import { COMPUTERS, frame, HEIGHT, WIDTH } from './scenes'
import type { Part } from './scenes'

// Claude won't do something: he shakes his head, once and calmly, and then goes on as after any interruption.

const at = (now: Partial<Doing>): Doing => ({ act: 'reply', task: 'reply', computer: 0, helpers: [], born: 9, ...now })
const step = (live: Live, i: number, isStill = false): Part[] => {
  if (i % 3 === 0) tick(live)
  deliver(live, 0, isStill)
  move(live, 0, isStill)

  return frame(live.scene, isStill ? 18 : timeOf(live), live.computer, live.shown, { helpers: live.helpers, room: 0 }, dropOf(live), undefined, false, isStill ? stillOf(live) : betweenOf(live))
}
const play = (live: Live, frames: number, see: (parts: Part[], i: number) => void = () => undefined): void => {
  for (let i = 1; i <= frames; i++) see(step(live, i), i)
}
/** His left eye and his left side. Behind a laptop there is less of him. */
const faceOf = (parts: readonly Part[]): { eye: number; side: number } => {
  const side = parts.find(([, , w, h, color]) => w === 24 && h > 8 && color === CLAY)?.[0] ?? NaN
  return { eye: parts.find(([x, , w, h, color]) => w === 2 && h === 4 && color === INK && x > side)?.[0] ?? NaN, side }
}
/** Where he is when it is over, at his desk and on his feet. */
const WHERE: readonly (readonly [from: Act, to: Act])[] = [['reply', 'pause'], ['code', 'pause'], ['think', 'pause'], ['ponder', 'idle'], ['team', 'team']]

test('he shakes his head for a second and a half, twice each way, less and less, and ends where he began', () => {
  const turns = Array.from({ length: SHAKES + 1 }, (_, t) => shakeAt(t))
  expect([Math.abs(turns[0] ?? 1), Math.abs(turns.at(-1) ?? 1)]).toEqual([0, 0])
  // In thirtieths of a second.
  expect([SHAKES, Math.max(...turns.map(Math.abs)) <= 1]).toEqual([45, true])
  const sides = turns.map(turn => (turn > 0.2 ? 1 : turn < -0.2 ? -1 : 0)).filter((side, i, all) => side !== 0 && side !== all.slice(0, i).findLast(one => one !== 0))
  expect(sides).toEqual([-1, 1, -1, 1])
  // Never faster than an eye can follow.
  turns.slice(1).forEach((turn, i) => expect(Math.abs(turn - (turns[i] ?? 0)) < 0.4).toBe(true))
})

test('it comes soon, at any computer and on his feet, only once, and without a jump', () => {
  for (const [from, to] of WHERE) {
    for (let computer = 0; computer < COMPUTERS; computer++) {
      const helpers = to === 'team' ? [0] : []
      const live = begin(at({ act: from, computer, helpers }))
      play(live, 90)
      hear(live, at({ act: to, computer, helpers, refusals: 1 }))
      const shook: number[] = []
      let last: { eye: number; side: number } | undefined
      const eyes = new Set<number>()
      play(live, 240, (parts, i) => {
        expect(parts.every(([x, y, w, h]) => x >= 0 && y >= 0 && x + w <= WIDTH && y + h <= HEIGHT)).toBe(true)
        if (!isShaking(live)) return void (last = undefined)
        shook.push(i)
        const now = faceOf(parts)
        // His eyes stay on his face, and nothing of him goes more than two of his pixels in a frame.
        expect([from, computer, now.eye >= now.side + 1 && now.eye <= now.side + 10]).toEqual([from, computer, true])
        if (last !== undefined) expect([from, computer, Math.abs(now.eye - last.eye) <= 2 && Math.abs(now.side - last.side) <= 1]).toEqual([from, computer, true])
        eyes.add(now.eye)
        last = now
      })
      expect([from, computer, shook.length, (shook[0] ?? 99) <= 30, (shook.at(-1) ?? 0) - (shook[0] ?? 0), eyes.size >= 5]).toEqual([from, computer, SHAKES - 1, true, SHAKES - 2, true])
      expect([live.scene, live.shake]).toEqual([to, undefined])
    }
  }
})

test('afterwards he sits on at his desk for his half a minute, or stands about, just as after an interruption', () => {
  for (const [from, to] of WHERE) {
    const [refused, stopped] = [begin(at({ act: from })), begin(at({ act: from }))]
    for (const live of [refused, stopped]) {
      play(live, 90)
      live.lids.next = 1e9
      live.untilIdle = 1e9
    }
    hear(refused, at({ act: to, refusals: 1 }))
    hear(stopped, at({ act: to }))
    play(refused, 180)
    play(stopped, 180)
    for (let i = 1; i <= 900; i += 1) {
      // How far along a waiting cursor is may differ, and nothing else.
      const [one, other] = [step(refused, i), step(stopped, i)]
      expect([from, i, refused.scene, faceOf(one)]).toEqual([from, i, stopped.scene, faceOf(other)])
    }
  }
})

test('a new message in the middle of it waits for the end of it, or half a second at most', () => {
  for (const [from, to] of WHERE.slice(0, 4)) {
    const next: Act = to === 'pause' ? 'think' : 'ponder'
    for (let after = 1; after < SHAKES - 1; after++) {
      const live = begin(at({ act: from }))
      play(live, 90)
      hear(live, at({ act: to, refusals: 1 }))
      for (let i = 1; !isShaking(live); i++) step(live, i)
      play(live, after)
      hear(live, at({ act: next, refusals: 1 }))
      let last: { eye: number; side: number } | undefined
      let took = 0
      play(live, 40, parts => {
        if (live.scene === next) return
        took += 1
        const now = faceOf(parts)
        if (last !== undefined) expect([from, after, Math.abs(now.eye - last.eye) <= 2]).toEqual([from, after, true])
        last = now
      })
      expect([from, after, took <= 15, live.scene, live.shake]).toEqual([from, after, true, next, undefined])
    }
    expect(STOPS_SHAKING < 15).toBe(true)
  }
})

test('with something else to do before he could begin, he leaves it', () => {
  const live = begin(at({ act: 'reply' }))
  play(live, 2)
  hear(live, at({ act: 'pause', refusals: 1 }))
  play(live, 4)
  hear(live, at({ act: 'think', refusals: 1 }))
  play(live, 200, () => expect(isShaking(live)).toBe(false))
  expect(live.shake).toBe(undefined)
  // Nor does he start on it long after, once he has got something off his hands.
  const late = begin(at({ act: 'reply' }))
  play(late, 60)
  hear(late, at({ act: 'pause', refusals: 1 }))
  late.isLookingUp = true
  play(late, 120, () => expect(isShaking(late)).toBe(false))
  delete late.isLookingUp
  play(late, 60, () => expect(isShaking(late)).toBe(false))
})

test('drawn anew, told the same again, or with motion turned down, he doesn’t shake it again', () => {
  const live = begin(at({ act: 'pause', refusals: 3 }))
  play(live, 60, () => expect(isShaking(live)).toBe(false))
  hear(live, at({ act: 'pause', refusals: 3, helpers: [1] }))
  play(live, 60, () => expect(isShaking(live)).toBe(false))
  expect(isMoving(live)).toBe(false)
  const still = begin(at({ act: 'reply' }))
  const before = JSON.stringify(faceOf(step(still, 3, true)))
  hear(still, at({ act: 'pause', refusals: 1 }))
  for (let i = 1; i < 60; i++) expect([JSON.stringify(faceOf(step(still, i, true))), isShaking(still)]).toEqual([before, false])
  expect(still.shake).toBe(undefined)
})

test('clicked, or given something else to wear in the middle of it, he shakes it to the end first', () => {
  const live = begin(at({ act: 'ponder' }))
  play(live, 60)
  hear(live, at({ act: 'idle', refusals: 1 }))
  for (let i = 1; !isShaking(live); i++) step(live, i)
  const draw = (): Part[] => step(live, 1)
  press(live, 0, { type: 'down', button: 'left', x: 0, y: 0, fine: { x: (LEFT + 24) / (16 / 3), y: 40 / 12 } } as never, draw)
  live.wants = { ...live.wants, him: { hat: 'crown' } }
  let shook = 0
  play(live, 90, () => {
    shook += Number(isShaking(live))
    if (isShaking(live)) expect(live.swap).toBe(undefined)
  })
  expect([shook >= SHAKES - 5, live.outfit]).toEqual([true, { hat: 'crown' }])
})

test('he is told of every refusal of his own, and of nothing else, and goes on as before', async ($, on) => {
  const seen: Doing[] = []
  on('state.get', { key: 'crew' }, () => ({ value: { value: seen.at(-1), version: seen.length } }))
  on('state.set', { key: 'crew' }, (_, e) => {
    seen.push(e.value as Doing)
    return { value: { isSet: true, version: seen.length } }
  })
  const clock = engine(on)
  const last = (): [Act | undefined, number | undefined] => [seen.at(-1)?.act, seen.at(-1)?.refusals]
  const ends = async (turnId: string, reason: 'answer' | 'aborted' | 'error' | 'refusal', agentId?: string): Promise<void> => {
    await $.turn.complete({ turnId, answer: '', durationMs: 1, isAborted: reason === 'aborted', ...(agentId !== undefined && { agentId }), ...(reason === 'refusal' ? { reason, refusal: { category: null, explanation: null } } : { reason }) })
  }
  await $.turn.start({ text: 'hi', turnId: 't1' })
  await ends('t1', 'refusal')
  expect(last()).toEqual(['idle', 1])
  await clock.advance(60_000)
  for (const reason of ['answer', 'aborted', 'error'] as const) {
    await $.turn.start({ text: 'hi', turnId: reason })
    await ends(reason, reason)
    expect(last()[1]).toBe(1)
    await clock.advance(60_000)
  }
  // At his desk, and with an agent of his own that won't do something, which has a mini to say so.
  await $.turn.start({ text: 'hi', turnId: 't2' })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.turn.start({ text: '', turnId: 'a', agentId: 'a' })
  await ends('a', 'refusal', 'a')
  expect(last()[1]).toBe(1)
  await ends('t2', 'refusal')
  expect(last()).toEqual(['pause', 2])
})

function engine(on: On): ReturnType<typeof mock.clock> {
  on('agent.list', () => ({ value: [] }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('tool.call', () => ({ result: {} }))
  return mock.clock(on, { now: 1_000_000 })
}
