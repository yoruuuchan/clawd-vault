import type { EngineInterface, On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'

import type { Entry, Everyone, Held, Step } from '../types'
import { wearOn } from './closet'
import { CREWS } from './crews'
import { test } from './patient'
import { register } from './register'
import { EVERY_DAY, HERE, stepped, timetableFrom } from './schedule'
import { plan, planEntry, scheduleNow, skip } from './timetable'
import { NOBODY } from './wardrobe'

// When they change by the schedule, and what becomes of it between sessions, when the store is slow or broken, the computer
// sleeps, or its clock is set. The rules themselves are tried out in `schedule.test.tsx`.

/** A moment where this runs, wherever that is. */
const at = (year: number, month: number, day: number, hour = 0, minute = 0): number => new Date(year, month - 1, day, hour, minute).getTime()
const dayAt = (ms: number): number => HERE.at(ms).day
const HOUR = 3_600_000
const crew = (id: string): Everyone => ({ him: CREWS[id]?.him ?? {}, minis: CREWS[id]?.minis ?? NOBODY.minis })
const [BED, YEAR, PIRATES, BEES] = [crew('sleepover'), crew('newYear'), crew('pirates'), crew('bees')]
const NIGHTS: Entry = { id: 'nights', isOn: true, everyone: BED, crew: 'sleepover', from: 40, to: 12, days: EVERY_DAY }
const DATES: Entry = { id: 'dates', isOn: true, everyone: YEAR, crew: 'newYear', from: 0, to: 48, days: EVERY_DAY, dates: [[12, 31], [1, 1]] }
const kept = (...entries: Entry[]): { entries: Entry[]; skipped: [] } => ({ entries, skipped: [] })

// ---- In the engine ----

const beside = { plugin: 'busy-clawd', component: 'BesidePrompt', requestId: 'site:beside-prompt', props: { maxColumns: 12, floatRows: 14, floatColumns: 150, isWorking: false, view: {} }, surface: 'desktop' } as const
/** What stands in for Claude Code, and what was written: to the store, or to what a session holds. */
const engine = (on: On, now: number, entries: Record<string, unknown> = {}) => {
  const written: string[] = []
  const store = new Map(Object.entries(entries))
  on('agent.list', () => ({ value: [] }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('store.get', (_, e) => ({ value: store.get(e.key) }))
  on('store.set', (_, e) => {
    written.push(`store ${e.key}`)
    store.set(e.key, e.value)
    return { value: undefined }
  })
  const clock = mock.clock(on, { now })
  on('state.set', (_, e, next) => {
    written.push(`state ${e.key}`)
    return next(e)
  })

  return { clock, written, store }
}
const everyoneIn = (drawn: unknown): unknown => {
  let found: unknown
  JSON.stringify(drawn, (key, value: unknown) => {
    if (key === 'everyone') found = value
    return value
  })
  return found
}

test('they change as the time comes, with nothing else going on, and back into what was picked when it is over', async ($, on) => {
  const { clock } = engine(on, at(2026, 12, 27, 15), { outfit: PIRATES, schedule: kept(NIGHTS) })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount(beside)
  await clock.settle()
  const seen: unknown[] = []
  for (const when of [at(2026, 12, 27, 19, 59), at(2026, 12, 27, 20), at(2026, 12, 28, 5, 59), at(2026, 12, 28, 6), at(2026, 12, 28, 20), at(2026, 12, 29, 6)]) {
    await clock.set(when)
    seen.push(everyoneIn(await ui.drawn()))
  }
  expect(seen).toEqual([PIRATES, BED, BED, PIRATES, BED, PIRATES])
  await ui.unmount()
})

test('drawn for the first time in the middle of it he has it on already, before the session has even started', async ($, on) => {
  const { clock } = engine(on, at(2026, 12, 31, 23), { outfit: PIRATES, schedule: kept(NIGHTS, DATES) })
  const ui = await $.ui.mount(beside)
  expect(everyoneIn(await ui.drawn())).toEqual(YEAR)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.settle()
  expect(everyoneIn(await ui.drawn())).toEqual(YEAR)
  // The night of the first is under way as the dates are over.
  await clock.set(at(2027, 1, 2))
  expect(everyoneIn(await ui.drawn())).toEqual(BED)
  await ui.unmount()
})

test('without a schedule, or with all of it turned off, nothing at all is written for it', async ($, on) => {
  const { clock, written, store } = engine(on, at(2026, 12, 27, 15), { outfit: PIRATES })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount(beside)
  await clock.advance(5000)
  for (const schedule of [undefined, kept({ ...NIGHTS, isOn: false })]) {
    if (schedule !== undefined) {
      store.set('schedule', schedule)
      await $.turn.start({ text: 'hi', turnId: 't1' })
      await clock.settle()
    }
    written.length = 0
    await clock.advance(40 * 24 * HOUR)
    expect([written, everyoneIn(await ui.drawn())]).toEqual([[], PIRATES])
    await $.turn.start({ text: 'hi', turnId: 't2' })
    await clock.settle()
    expect(new Set(written)).toEqual(new Set(['state crew']))
  }
  await ui.unmount()
})

// ---- One hook after the other ----

/** What all sessions share, and how often each thing in it was written. */
class Store extends Map<string, unknown> {
  versions = new Map<string, number>()
  override set(key: string, value: unknown): this {
    this.versions?.set(key, (this.versions.get(key) ?? 0) + 1)
    return super.set(key, value)
  }
}
const stored = (schedule?: unknown, worn: unknown = PIRATES): Store => {
  const store = new Store()
  store.set('outfit', worn)
  if (schedule !== undefined) store.set('schedule', schedule)
  return store
}
type Hook = ($: EngineInterface, e: object, next: (e: object) => unknown) => unknown
/** One session on a computer whose clock can be set, and which can sleep: then its clock goes on, but its timers don't. */
const session = (store: Store, now: number, held = new Map<string, { value: unknown; version: number }>()) => {
  const hooks = new Map<string, Hook>()
  register(((event: string, ...rest: unknown[]) => void hooks.set(event, rest.at(-1) as Hook)) as unknown as On, {} as never)
  const is = { slow: false, unread: false, unwritten: false }
  const time = { now, up: 0 }
  let timers: { due: number; run: () => void }[] = []
  /** What another session does as soon as this one has looked at the schedule to change it. */
  const meanwhile: (() => void)[] = []
  let waiting: (() => void)[] = []
  const late = (): Promise<void> | undefined => (is.slow ? new Promise<void>(go => void waiting.push(go)) : undefined)
  const $ = {
    state: {
      get: async ({ key }: { key: string }) => held.get(key) ?? { value: undefined, version: 0 },
      set: async ({ key }: { key: string }, value: unknown, { ifVersion }: { ifVersion?: number } = {}) => {
        const version = held.get(key)?.version ?? 0
        if (ifVersion !== undefined && ifVersion !== version) return { isSet: false, version }
        held.set(key, { value: JSON.parse(JSON.stringify(value)), version: version + 1 })
        return { isSet: true, version: version + 1 }
      },
    },
    clock: {
      now: async () => time.now,
      after: (ms: number, run: () => void) => {
        const timer = { due: time.up + ms, run }
        timers.push(timer)
        return { cancel: () => void (timers = timers.filter(one => one !== timer)) }
      },
    },
    agent: { list: async () => [] },
    store: {
      get: async (key: string, { isVersioned }: { isVersioned?: true } = {}) => {
        if (is.unread) throw new Error('it could not be read')
        const [value, version] = [store.get(key), store.versions.get(key) ?? 0]
        await late()
        if (isVersioned && key === 'schedule') meanwhile.shift()?.()
        return isVersioned ? { value, version } : value
      },
      set: async (key: string, value: unknown, { ifVersion }: { ifVersion?: number } = {}) => {
        await late()
        if (is.unwritten) throw new Error('its lock was never free')
        const version = store.versions.get(key) ?? 0
        if (ifVersion !== undefined && ifVersion !== version) return { isSet: false, version }
        store.set(key, JSON.parse(JSON.stringify(value)))
        return { isSet: true, version: version + 1 }
      },
    },
    ui: { resolve: () => ({ Box: 'Box', Client: 'Client' }) },
  } as unknown as EngineInterface
  const rest = async (): Promise<void> => {
    for (let i = 0; i < 200; i++) await Promise.resolve()
  }
  const call = async (event: string, e: object = {}, beneath: () => unknown = () => ({})): Promise<unknown> => {
    const done = await hooks.get(event)?.($, e, beneath)
    await rest()
    return done
  }
  const settled = async (work: Promise<void>): Promise<void> => {
    await work
    await rest()
  }
  let turns = 0

  return {
    is,
    time,
    held,
    meanwhile,
    rest,
    timers: () => timers.map(({ due }) => due - time.up).sort((a, b) => a - b),
    start: () => call('session.start'),
    say: () => call('turn.start', { turnId: `t${turns++}`, text: '' }),
    /** What was held for this conversation goes with it. */
    clear: () => call('session.load', { door: 'clear' }, () => (held.clear(), { id: 'new' })),
    /** Time passes, awake. */
    pass: async (ms: number): Promise<void> => {
      const end = time.up + ms
      for (;;) {
        const next = timers.filter(({ due }) => due <= end).sort((a, b) => a.due - b.due)[0]
        const to = next?.due ?? end
        time.now += to - time.up
        time.up = to
        if (next === undefined) return
        timers = timers.filter(one => one !== next)
        next.run()
        await rest()
      }
    },
    /** Everything that waits on the store is answered. */
    answer: async (): Promise<void> => {
      is.slow = false
      await rest()
      while (waiting.length > 0) {
        const now = waiting
        waiting = []
        now.forEach(go => go())
        await rest()
      }
    },
    pick: (everyone: Everyone) => settled(wearOn($, everyone)),
    does: (step: Step) => settled(plan($, step)),
    schedules: (entry: Entry) => settled(planEntry($, { is: 'put', entry })),
    turns: (id: string, isOn: boolean) => settled(planEntry($, { is: 'switched', id, isOn })),
    skips: async (): Promise<void> => {
      const { span } = (await scheduleNow($)).plan?.now ?? {}
      if (span !== undefined) await settled(skip($, span))
    },
    wears: async (): Promise<unknown> => everyoneIn(await call('ui.render', { surface: 'desktop', component: 'BesidePrompt', props: { floatColumns: 150, maxColumns: 12 } })),
    /** What it says has changed for those who draw. */
    rings: (): unknown => held.get('rings')?.value,
    entries: async (): Promise<string[]> => (await scheduleNow($)).table.entries.map(({ id, isOn }) => (isOn ? id : `${id} off`)),
  }
}
const idsIn = (store: Store): string[] => timetableFrom(store.get('schedule')).entries.map(({ id, isOn }) => (isOn ? id : `${id} off`))
/** Done in another session, which has the same rules. */
const elsewhere = (store: Store, ...steps: Step[]): void => void store.set('schedule', steps.reduce<unknown>(stepped, store.get('schedule')))

// He is as after a reload only in the first of these: what he knows by himself is there for as long as this file runs.
test('what was scheduled just before a reload is not lost, though the store does not have it yet', async () => {
  const store = stored(kept(NIGHTS))
  const left: Held = { kept: kept(NIGHTS), steps: [{ is: 'put', entry: DATES }, { is: 'switched', id: 'nights', isOn: false }] }
  const here = session(store, at(2026, 12, 31, 21), new Map([['schedule', { value: left, version: 4 }]]))
  expect(await here.wears()).toEqual(YEAR)
  await here.start()
  expect([await here.wears(), await here.entries(), idsIn(store)]).toEqual([YEAR, ['dates', 'nights off'], ['dates', 'nights off']])
  expect((here.held.get('schedule')?.value as Held).steps).toEqual([])
})

test('without a schedule, or with all of it turned off, there is no timer for it', async () => {
  for (const schedule of [undefined, kept(), kept({ ...NIGHTS, isOn: false })]) {
    const here = session(stored(schedule), at(2026, 12, 27, 21))
    const timers: unknown[] = []
    await here.start()
    for (const what of ['wears', 'say', 'wears'] as const) {
      await here[what]()
      timers.push(...here.timers())
    }
    await here.pick(BEES)
    // The only one there may be is that of his arrival, which has nothing to do with it.
    expect([...timers, ...here.timers()].filter(ms => ms !== 2000)).toEqual([])
    expect(await here.wears()).toEqual(BEES)
  }
})

test('a computer that slept through the change catches up within half an hour, or as soon as he is drawn or spoken to', async () => {
  for (const what of ['wait', 'draw', 'say'] as const) {
    const here = session(stored(kept(NIGHTS)), at(2026, 12, 27, 21))
    await here.start()
    expect(await here.wears()).toEqual(BED)
    const before = here.rings()
    // Asleep from a quarter past nine until eight.
    await here.pass(HOUR / 4)
    here.time.now = at(2026, 12, 28, 8)
    if (what === 'wait') await here.pass(HOUR / 2)
    else if (what === 'draw') expect(await here.wears()).toEqual(PIRATES)
    else await here.say()
    await here.pass(10)
    expect([what, here.rings() !== before, await here.wears()]).toEqual([what, true, PIRATES])
    // And from then on it is on time again.
    await here.pass(at(2026, 12, 28, 20) - here.time.now)
    expect(await here.wears()).toEqual(BED)
  }
})

test('a clock that is set back or ahead is followed, and what was put on by hand that night still counts', async () => {
  const here = session(stored(kept(NIGHTS)), at(2026, 12, 27, 21))
  await here.start()
  await here.pick(BEES)
  expect(await here.wears()).toEqual(BEES)
  here.time.now = at(2026, 12, 27, 19)
  await here.pass(HOUR / 2)
  // Not yet eight by now: what they wear is what was picked, which is the same.
  expect([await here.wears(), await here.pick(PIRATES), await here.wears()]).toEqual([BEES, undefined, PIRATES])
  await here.pass(HOUR)
  expect(await here.wears()).toEqual(BEES)
  here.time.now = at(2026, 12, 28, 20, 5)
  await here.pass(HOUR / 2)
  expect(await here.wears()).toEqual(BED)
  here.time.now = at(2026, 12, 28, 9)
  expect(await here.wears()).toEqual(PIRATES)
})

test('a session that is left open for months is on time every night, with one timer at a time', async () => {
  const here = session(stored(kept(NIGHTS, DATES)), at(2026, 10, 1, 12))
  await here.start()
  for (let day = 0; day < 200; day++) {
    const isNewYear = dayAt(here.time.now) === dayAt(at(2026, 12, 31)) || dayAt(here.time.now) === dayAt(at(2027, 1, 1))
    const { year, month, date } = ((now: Date) => ({ year: now.getFullYear(), month: now.getMonth() + 1, date: now.getDate() }))(new Date(here.time.now))
    for (const [when, is] of [
      [at(year, month, date, 19, 59), isNewYear ? YEAR : PIRATES],
      [at(year, month, date, 20), isNewYear ? YEAR : BED],
      [at(year, month, date + 1, 12), dayAt(at(year, month, date + 1)) === dayAt(at(2026, 12, 31)) || dayAt(at(year, month, date + 1)) === dayAt(at(2027, 1, 1)) ? YEAR : PIRATES],
    ] as const) {
      await here.pass(when - here.time.now)
      // Only what the drawing was told: it is not asked.
      const { span } = { span: here.rings() }
      expect([day, String(span).split('/')[1] ?? '']).toEqual([day, is === YEAR ? 'dates' : is === BED ? 'nights' : ''])
    }
    expect(here.timers().length).toBe(1)
  }
  expect(Math.max(...here.timers()) <= HOUR / 2).toBe(true)
})

test('dressed by hand meanwhile, that is worn until it is over, and it stays what was picked', async () => {
  const store = stored(kept(NIGHTS))
  const here = session(store, at(2026, 12, 27, 21))
  await here.start()
  await here.pick(BEES)
  expect([await here.wears(), store.get('outfit')]).toEqual([BEES, BEES])
  await here.pass(at(2026, 12, 28, 12) - here.time.now)
  expect(await here.wears()).toEqual(BEES)
  await here.pass(at(2026, 12, 28, 21) - here.time.now)
  expect([await here.wears(), store.get('outfit')]).toEqual([BED, BEES])
  // Changed their mind: back to what is scheduled, without losing what was picked.
  await here.pick(PIRATES)
  await here.does({ is: 'undressed' })
  expect([await here.wears(), store.get('outfit')]).toEqual([BED, PIRATES])
  // Skipped, and dressed by hand after that, there is nothing it is put on over.
  await here.skips()
  expect(await here.wears()).toEqual(PIRATES)
  await here.pick(BEES)
  expect([await here.wears(), timetableFrom(store.get('schedule')).byHand]).toEqual([BEES, undefined])
  await here.pass(at(2026, 12, 29, 20) - here.time.now)
  expect(await here.wears()).toEqual(BED)
})

test('something new that is on now is put on at once, even after they were dressed by hand, and something for later is not', async () => {
  const store = stored(kept(NIGHTS))
  const here = session(store, at(2026, 12, 27, 21))
  await here.start()
  await here.pick(BEES)
  await here.schedules({ ...DATES })
  expect(await here.wears()).toEqual(BEES)
  await here.schedules({ ...DATES, dates: [[12, 27], [12, 27]] })
  expect(await here.wears()).toEqual(YEAR)
  await here.turns('dates', false)
  expect(await here.wears()).toEqual(BED)
  await here.turns('nights', false)
  expect([await here.wears(), here.timers()]).toEqual([BEES, []])
  await here.turns('nights', true)
  expect([await here.wears(), here.timers().length]).toEqual([BED, 1])
  await here.does({ is: 'gone', id: 'nights' })
  expect([await here.wears(), here.timers(), await here.entries()]).toEqual([BEES, [], ['dates off']])
})

test('changed in two sessions at the same time, nothing is lost', async () => {
  const [a, b, c] = ['a', 'b', 'c'].map(id => ({ ...NIGHTS, id, from: 20, to: 21 })) as [Entry, Entry, Entry]
  const store = stored(kept(NIGHTS))
  const here = session(store, at(2026, 12, 27, 21))
  await here.start()
  // The other session gets in between this one's look at the store and its write, three times over.
  for (const step of [{ is: 'put', entry: a }, { is: 'switched', id: 'nights', isOn: false }, { is: 'put', entry: b }] as const) here.meanwhile.push(() => elsewhere(store, step))
  here.is.slow = true
  void here.schedules(DATES)
  await here.rest()
  // It counts here at once, whatever the store says.
  expect([await here.entries(), idsIn(store)]).toEqual([['dates', 'nights'], ['nights']])
  void here.schedules(c)
  void here.does({ is: 'gone', id: 'a' })
  await here.rest()
  await here.answer()
  expect([await here.entries(), idsIn(store), here.meanwhile.length]).toEqual([['c', 'dates', 'b', 'nights off'], ['c', 'dates', 'b', 'nights off'], 0])
  // What is done over there counts here with the next message, or when he next looks at the clock.
  elsewhere(store, { is: 'gone', id: 'c' }, { is: 'switched', id: 'nights', isOn: true })
  expect(await here.wears()).toEqual(PIRATES)
  await here.say()
  expect([await here.wears(), await here.entries()]).toEqual([BED, ['dates', 'b', 'nights']])
  elsewhere(store, { is: 'dressed', byHand: { id: 'nights', day: dayAt(here.time.now), everyone: BEES } })
  await here.pass(HOUR / 2 + 10)
  expect(await here.wears()).toEqual(BEES)
})

test('after `/clear`, or with another conversation, it is all as it was', async () => {
  const here = session(stored(kept(DATES, NIGHTS)), at(2026, 12, 27, 21))
  await here.start()
  await here.pick(BEES)
  await here.clear()
  expect([await here.wears(), await here.entries(), here.timers().length]).toEqual([BEES, ['dates', 'nights'], 1])
  expect((here.held.get('schedule')?.value as Held).steps).toEqual([])
  await here.pass(at(2026, 12, 28, 20) - here.time.now)
  expect([await here.wears(), String(here.rings()).split('/')[1]]).toEqual([BED, 'nights'])
})

test('turned off in another session just before the time, he does not put it on here', async () => {
  const store = stored(kept(NIGHTS))
  const here = session(store, at(2026, 12, 27, 19, 45))
  await here.start()
  elsewhere(store, { is: 'switched', id: 'nights', isOn: false })
  const before = here.held.get('rings')?.version
  await here.pass(HOUR)
  expect([await here.wears(), here.timers()]).toEqual([PIRATES, []])
  // It never said that it was time.
  expect(here.held.get('rings')?.version).toBe((before ?? 0) + 1)
  expect(here.rings()).toBe('')
})

test('a store that never answers, cannot be read or cannot be written holds nothing up', async () => {
  const store = stored(kept(NIGHTS))
  const here = session(store, at(2026, 12, 27, 19, 45))
  await here.start()
  // It never answers, and it is time all the same, but for a moment.
  here.is.slow = true
  await here.pass(HOUR / 4 + 2000)
  expect(String(here.rings()).split('/')[1]).toBe('nights')
  expect(await here.wears()).toEqual(BED)
  await here.schedules({ ...DATES, dates: [[12, 27], [12, 27]] })
  expect(await here.wears()).toEqual(YEAR)
  await here.answer()
  expect(idsIn(store)).toEqual(['dates', 'nights'])
  for (const broken of [{ unread: true }, { unwritten: true }, { unread: true, unwritten: true }]) {
    Object.assign(here.is, { unread: false, unwritten: false }, broken)
    await here.does({ is: 'gone', id: 'dates' })
    expect([broken, await here.wears(), idsIn(store)]).toEqual([broken, BED, ['dates', 'nights']])
    await here.say()
    await here.start()
    await here.pass(HOUR)
    expect([broken, await here.wears()]).toEqual([broken, BED])
    // As soon as it is well again it has all of it, with what came from elsewhere.
    elsewhere(store, { is: 'put', entry: { ...NIGHTS, id: 'other', from: 20, to: 21 } })
    Object.assign(here.is, { unread: false, unwritten: false })
    await here.say()
    expect([broken, idsIn(store), await here.entries()]).toEqual([broken, ['other', 'nights'], ['other', 'nights']])
    await here.schedules({ ...DATES, dates: [[12, 27], [12, 27]] })
    await here.does({ is: 'gone', id: 'other' })
  }
})

test('rubbish in the store is no schedule, and gives way to the first thing that is scheduled', async () => {
  for (const rubbish of [null, 7, 'schedule', [], { entries: 'all' }, { entries: [{ id: 'x' }, null] }]) {
    const store = stored(rubbish)
    const here = session(store, at(2026, 12, 27, 21))
    await here.start()
    await here.say()
    expect([rubbish, await here.wears(), here.timers(), store.get('schedule')]).toEqual([rubbish, PIRATES, [], rubbish])
    await here.schedules(NIGHTS)
    expect([rubbish, await here.wears(), idsIn(store)]).toEqual([rubbish, BED, ['nights']])
    await here.does({ is: 'gone', id: 'nights' })
  }
})

test('once all of it is put away nothing is written again until something changes', async () => {
  const store = stored(kept(NIGHTS))
  const here = session(store, at(2026, 12, 27, 21))
  await here.start()
  await here.schedules(DATES)
  const versions = (): unknown => [...[...here.held].filter(([key]) => ['schedule', 'rings', 'outfit', 'unkept'].includes(key)).map(([key, { version }]) => [key, version]), ...store.versions]
  const before = versions()
  for (let i = 0; i < 3; i++) await here.say()
  await here.pass(2 * HOUR)
  expect(versions()).toEqual(before)
})
