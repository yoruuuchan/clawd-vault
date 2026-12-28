import type { On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'

import type { Act, Doing, Everyone, Look } from '../types'
import { ARRIVALS, nextArrival } from './arrivals'
import { press } from './clicks'
import { begin, betweenOf, dropOf, FRAMES_PER_TICK, hear, idleOf, isMoving, move, putsOffArriving, stillOf, tick, timeOf } from './motion'
import type { Live } from './motion'
import { test } from './patient'
import { CLAY } from './pixels'
import { frame, HEIGHT, WIDTH } from './scenes'
import type { Part } from './scenes'
import { CREWS } from './crews'
import { THERE_IS } from './wardrobe'

const doing = (act: Act): Doing => ({ act, task: null, computer: 0, helpers: [], born: 0 })
const alone = (him: Look): Everyone => ({ him, minis: [{}, {}, {}, {}, {}] })
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
const bodyOf = (parts: readonly Part[]): Part | undefined => parts.find(([, , w, , color]) => w === 24 && color === CLAY)
const draw = (live: Live, isStill = false): Part[] =>
  frame(live.scene, isStill ? 18 : timeOf(live), live.computer, live.shown, { helpers: [], room: 0 }, dropOf(live), isStill ? undefined : idleOf(live), false, isStill ? stillOf(live) : betweenOf(live))
/** Plays one from the start, as the app does, and gives every picture of it. */
const play = (live: Live, frames: number, isStill = false): Part[][] =>
  Array.from({ length: frames }, (_, i) => {
    if (i % FRAMES_PER_TICK === 0) tick(live, false)
    live.lids.shut = 0
    move(live, 0, isStill)
    return draw(live, isStill)
  })
const each = ARRIVALS.map(({ name, lasts }, which) => ({ name, lasts, which }))
const LOOKS: Look[] = [
  {},
  ...(['hat', 'clothes', 'accessory'] as const).flatMap(slot => THERE_IS[slot].map(id => ({ [slot]: id }))),
  ...Object.values(CREWS).map(({ him }) => him),
]

test('every one is short, stays inside his space whatever he has on, and ends with him just standing there', () => {
  expect(each.filter(({ lasts }) => lasts > 60)).toEqual([])
  expect(ARRIVALS.filter(({ share, lasts }) => share === undefined && lasts > 52)).toEqual([])
  for (const { name, which, lasts } of each) {
    for (const look of LOOKS) {
      const pictures = play(begin(doing('idle'), alone(look), which), lasts)
      const out = pictures.flat().filter(([x, y, w, h]) => x < 0 || y < 0 || w <= 0 || h <= 0 || x + w > WIDTH || y + h > HEIGHT)
      expect([name, look, out]).toEqual([name, look, []])
      const [last, standing] = [pictures.at(-1), draw(begin(doing('idle'), alone(look)))]
      expect([name, look, same(last, standing)]).toEqual([name, look, true])
    }
  }
})

test('none of him is there to begin with, and he never leaps from one frame to the next', () => {
  for (const { name, which, lasts } of each) {
    for (const look of [{}, { hat: 'top', clothes: 'suit' }, { hat: 'wizard', accessory: 'wings' }]) {
      const pictures = play(begin(doing('idle'), alone(look), which), lasts + 6)
      // A frame in, there may be a sliver of him.
      expect([name, (bodyOf(pictures[0] ?? [])?.[3] ?? 0) <= 4]).toEqual([name, true])
      let was: Part | undefined
      pictures.forEach((parts, i) => {
        const now = bodyOf(parts)
        // The foot of him while he is up, or the top while the rest is still hidden.
        if (now !== undefined && was !== undefined) expect([name, i, Math.abs(now[1] - was[1]) <= 14]).toEqual([name, i, true])
        was = now
      })
    }
  }
})

test('in the parcel nothing of him shows beside it or below its rim, and in the lift nothing past its doors', () => {
  const [parcel, lift] = ['Is delivered', 'Comes up in a lift'].map(name => each.find(one => one.name === name))
  if (parcel === undefined || lift === undefined) throw new Error('they are not there')
  const own = ['#c49a66', '#a5784a', '#8f6a41']
  for (const look of LOOKS) {
    play(begin(doing('idle'), alone(look), parcel.which), parcel.lasts).forEach((parts, i) => {
      const box = parts.find(([, , w, , color]) => w === 28 && color === '#c49a66')
      if (box === undefined) return
      const at = parts.indexOf(parts.find(([, , , , color]) => own.includes(color)) ?? box)
      expect([look, i, parts.slice(0, at).filter(([, y, , h]) => y + h > box[1])]).toEqual([look, i, []])
    })
    play(begin(doing('idle'), alone(look), lift.which), lift.lasts).forEach((parts, i) => {
      const doors = parts.filter(([, , w, h, color]) => color === '#c9d6ce' && h > 20 && w > 0)
      if (doors.length !== 2) return
      const [from, to] = [Math.min(...doors.map(([x]) => x)), Math.max(...doors.map(([x, , w]) => x + w))]
      expect([look, i, parts.slice(3).filter(([x, , w]) => x < from || x + w > to)]).toEqual([look, i, []])
    })
  }
})

test('once he has arrived he gets on with what there is to do, and nothing before that', () => {
  for (const { name, which, lasts } of each) {
    for (const act of ['ponder', 'command', 'reply', 'done'] as const) {
      const live = begin(doing(act), alone({}), which)
      expect([name, act, live.scene, isMoving(live)]).toEqual([name, act, 'idle', true])
      play(live, lasts - 1)
      expect([name, act, live.scene, live.swap, live.arriving?.which]).toEqual([name, act, 'idle', undefined, which])
      play(live, 40)
      expect([name, act, live.scene, live.arriving]).toEqual([name, act, act === 'done' ? 'idle' : act, undefined])
    }
    // Work that only comes in while he is on his way.
    const live = begin(doing('ponder'), alone({}), which)
    play(live, 8)
    hear(live, doing('code'))
    live.wants = alone({ hat: 'top' })
    play(live, lasts + 60)
    expect([name, live.scene, live.outfit]).toEqual([name, 'code', { hat: 'top' }])
  }
})

test('a click before he is there does nothing, and with motion turned down he is there at once', () => {
  for (const { name, which, lasts } of each) {
    const live = begin(doing('idle'), alone({}), which)
    play(live, lasts - 4)
    press(live, 0, { type: 'down', button: 'left', x: 0, y: 0, fine: { x: 24 / (16 / 3), y: 38 / 12 } } as never, () => draw(live))
    expect([name, isMoving(live), live.arriving === undefined]).toEqual([name, true, false])
    const still = begin(doing('ponder'), alone({}), which)
    expect([name, bodyOf(draw(still, true)) !== undefined]).toEqual([name, true])
    play(still, 6, true)
    expect([name, still.arriving, still.scene]).toEqual([name, undefined, 'ponder'])
  }
})

test('while the app can not keep up he puts it off so that it is seen, but not for long', () => {
  const live = begin(doing('ponder'), alone({}), 0)
  let frames = 0
  while (putsOffArriving(live)) frames += 1
  expect([frames >= 30, frames < 60, live.arriving]).toEqual([true, true, undefined])
  play(live, 30)
  expect(live.scene).toBe('ponder')
  // A number from a newer version is none of his.
  for (const which of [-1, 99, 0.5, Number.NaN]) expect([which, begin(doing('ponder'), alone({}), which).scene]).toEqual([which, 'ponder'])
})

test('it is never the same as the last time, all of them come round, and a long one about once in six', () => {
  const times = each.map(() => 0)
  let last: number | undefined
  let long = 0
  for (let i = 0; i < 12_000; i++) {
    const next: number = nextArrival(last) ?? -1
    expect(next === last || ARRIVALS[next] === undefined).toBe(false)
    times[next] = (times[next] ?? 0) + 1
    if (ARRIVALS[next]?.share !== undefined) long += 1
    last = next
  }
  expect(times.every(n => n > 400)).toBe(true)
  expect(Math.abs(long / 12_000 - 1 / 6) < 0.02).toBe(true)
  // Whatever was kept.
  for (const kept of [null, 'x', -3, 400, {}]) expect(ARRIVALS[nextArrival(kept) ?? -1] !== undefined).toBe(true)
})

const engine = (on: On, kept: Map<string, unknown>): { clock: ReturnType<typeof mock.clock> } => {
  const clock = mock.clock(on, { now: 5_000 })
  on('agent.list', () => ({ value: [] }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('store.get', (_, e) => ({ value: kept.get(e.key) }))
  on('store.set', (_, e) => {
    kept.set(e.key, e.value)
    return { value: undefined }
  })
  return { clock }
}
const spot = { plugin: 'busy-clawd', component: 'BesidePrompt', requestId: 'site:beside-prompt', props: { maxColumns: 12, floatRows: 14, floatColumns: 150, isWorking: false, view: {} }, surface: 'desktop' } as const

test('he arrives the first time he is drawn after his session was started, and not when he is drawn again later or reloaded', async ($, on) => {
  // By its place in the list, as an older version kept it.
  const kept = new Map<string, unknown>([['arrival', 2]])
  const { clock } = engine(on, kept)
  const arrives = async (): Promise<unknown> => {
    const ui = await $.ui.mount(spot)
    const client = await ui.find({ type: 'Client' })
    await ui.unmount()
    return (client?.props.props as { arrives?: number } | undefined)?.arrives
  }
  await $.session.start({ cwd: 'C:/x', surface: 'desktop', isInteractive: true })
  // Started long before it is looked at, as sessions in the background are.
  await clock.advance(60_000)
  const first = await arrives()
  const { id } = ARRIVALS[Number(first)] ?? {}
  expect([typeof first, first === 2, typeof id, kept.get('arrival')]).toEqual(['number', false, 'string', id])
  // The same again if he is drawn afresh right away, and by then he is there.
  await clock.advance(500)
  expect(await arrives()).toBe(first)
  await clock.advance(3_000)
  expect(await arrives()).toBe(undefined)
  // His code is loaded again: the session is still the same.
  await $.session.start({ cwd: 'C:/x', surface: 'desktop', isInteractive: true })
  expect(await arrives()).toBe(undefined)
  expect(kept.get('arrival')).toBe(id)
})

test('he arrives as well when nothing can be kept', async ($, on) => {
  mock.clock(on, { now: 5_000 })
  on('agent.list', () => ({ value: [] }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('store.get', () => Promise.reject(new Error('no')))
  on('store.set', () => Promise.reject(new Error('no')))
  await $.session.start({ cwd: 'C:/x', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount(spot)
  const client = await ui.find({ type: 'Client' })
  expect(typeof (client?.props.props as { arrives?: number }).arrives).toBe('number')
  await ui.unmount()
})
