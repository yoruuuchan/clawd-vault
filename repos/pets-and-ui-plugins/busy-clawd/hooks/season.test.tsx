import type { On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import type { Entry, Everyone } from '../types'
import { CREWS } from './crews'
import { test } from './patient'
import { EVERY_DAY, isInSeason, seasonEdge } from './schedule'
import { NOBODY } from './wardrobe'

// The hat that he has on in December for whoever never picked anything: when it comes and goes, and what ends it for good.

const at = (year: number, month: number, day: number, hour = 0, minute = 0): number => new Date(year, month - 1, day, hour, minute).getTime()
const crew = (id: string): Everyone => ({ him: CREWS[id]?.him ?? {}, minis: CREWS[id]?.minis ?? NOBODY.minis })
const him = (look: Everyone['him']): Everyone => ({ ...NOBODY, him: look })
const HAT = him({ hat: 'santa' })
const [PIRATES, BED] = [crew('pirates'), crew('sleepover')]
const NIGHTS: Entry = { id: 'nights', isOn: true, everyone: BED, crew: 'sleepover', from: 40, to: 12, days: EVERY_DAY }
const MIDDLE = at(2026, 12, 15, 12)

const START = { cwd: '/', surface: 'desktop', isInteractive: true } as const
const beside = (surface: 'desktop' | 'terminal' = 'desktop') =>
  ({ plugin: 'busy-clawd', component: 'BesidePrompt', requestId: 'site:beside-prompt', props: { maxColumns: 12, floatRows: 14, floatColumns: 150, isWorking: false, view: {} }, surface }) as const
const pane = (surface: 'desktop' | 'terminal') =>
  ({ plugin: 'busy-clawd', component: 'Pane', requestId: 'wardrobe', props: { title: 'Clawd’s wardrobe', isFocused: false, bodyColumns: 67, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} }, surface }) as const
/** A clock that is moved by hand, and says which timers were set on it. */
const clockOf = (on: On, from: number) => {
  let now = from
  let waits: { at: number; ring: () => void }[] = []
  const timers: number[] = []
  on('clock.now', () => ({ value: now }))
  on('clock.after', async (_, e) => {
    timers.push(e.ms)
    await new Promise<void>(ring => waits.push({ at: now + e.ms, ring }))
    return { value: undefined } as never
  })
  const settle = async (): Promise<void> => {
    for (let i = 0; i < 400; i++) await Promise.resolve()
  }
  const set = async (to: number): Promise<void> => {
    await settle()
    for (let next = waits.filter(one => one.at <= to).sort((a, b) => a.at - b.at)[0]; next !== undefined; next = waits.filter(one => one.at <= to).sort((a, b) => a.at - b.at)[0]) {
      const due = next
      waits = waits.filter(one => one !== due)
      now = due.at
      due.ring()
      await settle()
    }
    now = to
    await settle()
  }

  return { timers, settle, set, advance: (ms: number) => set(now + ms) }
}
/** What stands in for Claude Code, with a store that others write to as well, and that can break. */
const engine = (on: On, now: number, entries: Record<string, unknown> = {}) => {
  const store = new Map(Object.entries(entries))
  const is = { broken: false }
  const written: string[] = []
  on('agent.list', () => ({ value: [] }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  const theirs = ['outfit', 'schedule', 'arrival', 'company']
  on('store.get', { key: theirs }, (_, e) => (is.broken ? Promise.reject(new Error('no')) : ({ value: store.get(e.key) }) as never))
  on('store.set', { key: theirs }, (_, e) => {
    if (is.broken) throw new Error('no')
    written.push(e.key)
    store.set(e.key, e.value)
    return { value: { isSet: true, version: 1 } } as never
  })
  // The favourites are only written if nobody else has meanwhile, which this one knows about.
  on('store.set', { key: 'favourites' }, async (_, e, next) => {
    const done = await next(e)
    store.set(e.key, e.value)
    return done
  })
  mock.store(on)
  const clock = clockOf(on, now)

  return { clock, store, is, written, timers: clock.timers }
}
const wornIn = (drawn: unknown): unknown => {
  let found: unknown
  JSON.stringify(drawn, (key, value: unknown) => {
    if (key === 'everyone') found = value
    return value
  })
  return found
}
/** Starts a session and has him drawn in it, and answers how to see what he has on from then on. */
const begins = async ($: Engine, { clock }: ReturnType<typeof engine>) => {
  await $.session.start(START)
  const ui = await $.ui.mount(beside())
  await clock.settle()

  return { wears: async (): Promise<unknown> => wornIn(await ui.drawn()), ends: () => ui.unmount() }
}

test('it is on from the first of December until the last night but one of the year, every year', () => {
  for (const year of [2026, 2027, 2028]) {
    const days = [at(year, 11, 30, 23, 59), at(year, 12, 1), at(year, 12, 24), at(year, 12, 30, 23, 59), at(year, 12, 31), at(year + 1, 1, 1), at(year, 7, 1)]
    expect([year, days.map(day => isInSeason(day))]).toEqual([year, [false, true, true, true, false, false, false]])
    expect([at(year, 7, 1), at(year, 11, 30, 23, 59), at(year, 12, 1), at(year, 12, 30, 23, 59), at(year, 12, 31)].map(day => seasonEdge(day))).toEqual([at(year, 12, 1), at(year, 12, 1), at(year, 12, 31), at(year, 12, 31), at(year + 1, 12, 1)])
  }
})

test('whoever never picked anything sees him in it, and nothing of that is kept', async ($, on) => {
  const now = engine(on, MIDDLE)
  // Drawn before the session has even started, too.
  const first = await $.ui.mount(beside())
  expect(wornIn(await first.drawn())).toEqual(HAT)
  await first.unmount()
  const { wears, ends } = await begins($, now)
  await $.turn.start({ text: 'hi', turnId: 't1' })
  await now.clock.settle()
  expect(await wears()).toEqual(HAT)
  expect([now.store.has('outfit'), now.written.filter(key => key !== 'arrival')]).toEqual([false, []])
  await ends()
  // The same in a terminal.
  const other = await $.ui.mount({ ...beside('terminal'), props: { ...beside().props, floatColumns: 40, floatRows: 8 } })
  expect(wornIn(await other.drawn())).toEqual(HAT)
  await other.unmount()
})

test('not if anything was ever picked, or all of it taken off again, and then there is no timer for it', async ($, on) => {
  const now = engine(on, MIDDLE)
  const { wears, ends } = await begins($, now)
  // Whatever is there, if only that they have nothing on, or rubbish, was once a choice.
  for (const outfit of [PIRATES, NOBODY, him({ clothes: 'suit' }), {}, 'suit']) {
    now.store.set('outfit', outfit)
    await $.turn.start({ text: 'hi', turnId: 't' })
    await now.clock.settle()
    expect(await wears()).toEqual(typeof outfit === 'object' && 'him' in outfit ? outfit : NOBODY)
    now.timers.length = 0
    await $.turn.start({ text: 'hi', turnId: 't' })
    await now.clock.advance(3 * 60 * 60_000)
    expect(now.timers).toEqual([])
  }
  await ends()
})

for (const surface of ['desktop', 'terminal'] as const) {
  for (const [keys, wears] of [
    [['undress'], NOBODY],
    [['undress-all'], NOBODY],
    // The hat is on, so its card takes it off.
    [['tab-hat', 'hat-santa'], NOBODY],
    [['tab-hat', 'hat-crown'], him({ hat: 'crown' })],
    // It was never picked, so it doesn't stay with what is.
    [['tab-clothes', 'clothes-suit'], him({ clothes: 'suit' })],
    [['who-2', 'tab-hat', 'hat-crown'], { him: {}, minis: [{}, { hat: 'crown' }, {}, {}, {}] }],
    [['tab-crews', 'for-minis', 'crew-pirates'], { him: {}, minis: PIRATES.minis }],
    [['tab-crews', 'crew-pirates'], PIRATES],
    // One who has such a hat of his own keeps that.
    [['tab-crews', 'crew-workshop'], crew('workshop')],
  ] as const) {
    test(`${surface}: the first choice of all ends it for good: ${keys.join(', ')}`, async ($, on) => {
      const now = engine(on, MIDDLE)
      const { wears: worn, ends } = await begins($, now)
      const ui = await $.ui.mount(pane(surface))
      await ui.press({ key: 'tab-hat' })
      // He is shown in it, as in any other.
      const label = String((await ui.find({ key: 'hat-santa' }))?.props.label)
      expect(label).toBe(surface === 'desktop' ? 'Santa hat, on now' : 'Santa hat (on)')
      for (const key of keys) await ui.press({ key })
      await now.clock.settle()
      expect([await worn(), now.store.get('outfit')]).toEqual([wears, wears])
      now.timers.length = 0
      await now.clock.set(at(2027, 12, 5))
      expect([await worn(), now.timers]).toEqual([wears, []])
      await ui.unmount()
      await ends()
    })
  }
}

test('saved as a favourite it is one like any other, and that alone picks nothing', async ($, on) => {
  const now = engine(on, MIDDLE)
  const { wears, ends } = await begins($, now)
  const ui = await $.ui.mount(pane('desktop'))
  await ui.press({ key: 'star' })
  await now.clock.settle()
  expect([now.store.get('favourites'), now.store.has('outfit'), await wears()]).toEqual([[HAT], false, HAT])
  // Worn from there it was picked, and so it stays on after December.
  await ui.press({ key: 'tab-favourites' })
  await ui.press({ key: String((await ui.findAll({ type: 'Button' })).find(({ key }) => key?.startsWith('saved-'))?.key) })
  await now.clock.settle()
  await now.clock.set(at(2027, 1, 5))
  expect([now.store.get('outfit'), await wears()]).toEqual([HAT, HAT])
  await ui.unmount()
  await ends()
})

test('it comes and goes by itself on the night, in a session that is only left open', async ($, on) => {
  const now = engine(on, at(2026, 11, 20, 9))
  const { wears, ends } = await begins($, now)
  const seen: unknown[] = []
  for (const when of [at(2026, 11, 30, 23, 59), at(2026, 12, 1), at(2026, 12, 30, 23, 59), at(2026, 12, 31), at(2027, 11, 30, 23, 59), at(2027, 12, 1)]) {
    await now.clock.set(when)
    seen.push(await wears())
  }
  expect(seen).toEqual([NOBODY, HAT, HAT, NOBODY, NOBODY, HAT])
  // Until it is near, he looks at the clock no more than once a day: each time he gives the store a second and a half.
  expect(now.timers.filter(ms => ms === 1500).length < 600).toBe(true)
  await ends()
})

test('he is told of it at that very moment, with nothing else going on', async ($, on) => {
  const now = engine(on, at(2026, 12, 30, 23, 58))
  const rings: unknown[] = []
  on('state.set', { key: 'rings' }, (_, e, next) => {
    rings.push(e.value)
    return next(e)
  })
  const { wears, ends } = await begins($, now)
  await now.clock.advance(119_000)
  expect([await wears(), rings]).toEqual([HAT, ['season']])
  await now.clock.advance(1000)
  expect([rings, await wears()]).toEqual([['season', ''], NOBODY])
  await ends()
})

test('something scheduled goes over it, and then it is back, for as long as it is December', async ($, on) => {
  const now = engine(on, at(2026, 12, 29, 15), { schedule: { entries: [NIGHTS], skipped: [] } })
  const { wears, ends } = await begins($, now)
  const seen: unknown[] = []
  for (const when of [at(2026, 12, 29, 19, 59), at(2026, 12, 29, 20), at(2026, 12, 30, 6), at(2026, 12, 30, 20), at(2026, 12, 31), at(2026, 12, 31, 6)]) {
    await now.clock.set(when)
    seen.push(await wears())
  }
  expect(seen).toEqual([HAT, BED, HAT, BED, BED, NOBODY])
  await ends()
})

test('over something scheduled a single thing goes again with that, but to undress him is a choice', async ($, on) => {
  const now = engine(on, at(2026, 12, 15, 21), { schedule: { entries: [NIGHTS], skipped: [] } })
  const { wears, ends } = await begins($, now)
  const ui = await $.ui.mount(pane('desktop'))
  await ui.press({ key: 'tab-hat' })
  await ui.press({ key: 'hat-crown' })
  await now.clock.settle()
  expect([await wears(), now.store.has('outfit')]).toEqual([{ ...BED, him: { ...BED.him, hat: 'crown' } }, false])
  await now.clock.set(at(2026, 12, 16, 6))
  expect(await wears()).toEqual(HAT)
  await now.clock.set(at(2026, 12, 16, 20))
  await ui.press({ key: 'undress' })
  await now.clock.settle()
  expect([await wears(), now.store.get('outfit')]).toEqual([{ ...BED, him: {} }, NOBODY])
  await now.clock.set(at(2026, 12, 17, 6))
  expect(await wears()).toEqual(NOBODY)
  await ui.unmount()
  await ends()
})

test('something picked in another session ends it here with the next message, or before it would come on by itself', async ($, on) => {
  const now = engine(on, at(2026, 11, 30, 22))
  const { wears, ends } = await begins($, now)
  now.store.set('outfit', PIRATES)
  await now.clock.set(at(2026, 12, 1))
  expect(await wears()).toEqual(PIRATES)
  await ends()
})

test('the same in the middle of December', async ($, on) => {
  const now = engine(on, MIDDLE)
  const { wears, ends } = await begins($, now)
  expect(await wears()).toEqual(HAT)
  now.store.set('outfit', NOBODY)
  await $.turn.start({ text: 'hi', turnId: 't1' })
  await now.clock.settle()
  expect(await wears()).toEqual(NOBODY)
  now.timers.length = 0
  await now.clock.set(at(2026, 12, 31))
  expect(now.timers).toEqual([])
  await ends()
})

test('with a store that can not be read he has no hat, until it can, and keeps what he has if it breaks later', async ($, on) => {
  const now = engine(on, MIDDLE)
  now.is.broken = true
  const { wears, ends } = await begins($, now)
  expect(await wears()).toEqual(NOBODY)
  await $.turn.start({ text: 'hi', turnId: 't1' })
  await now.clock.advance(60 * 60_000)
  expect(await wears()).toEqual(NOBODY)
  now.is.broken = false
  await $.turn.start({ text: 'hi', turnId: 't2' })
  await now.clock.settle()
  expect(await wears()).toEqual(HAT)
  now.is.broken = true
  await $.turn.start({ text: 'hi', turnId: 't3' })
  await now.clock.settle()
  expect(await wears()).toEqual(HAT)
  // Broken or not, it is over when it is over.
  await now.clock.set(at(2026, 12, 31))
  expect(await wears()).toEqual(NOBODY)
  await ends()
})
