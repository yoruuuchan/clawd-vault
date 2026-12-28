import type { EngineInterface, On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'
import type { FoundElement, Mounted } from 'claude-code/testing'

import type { Everyone } from '../types'
import { CREWS } from './crews'
import { test } from './patient'
import { planner } from './planner'
import { timetableFrom } from './schedule'
import { NOBODY } from './wardrobe'

// The Schedule tab, by pressing what there is to press, with pictures and as a plain list.

const at = (year: number, month: number, day: number, hour = 0, minute = 0): number => new Date(year, month - 1, day, hour, minute).getTime()
const pane = <S extends 'desktop' | 'terminal' | 'vscode' | 'mobile'>(surface: S, bodyColumns = 67) =>
  ({
    plugin: 'busy-clawd',
    component: 'Pane',
    requestId: 'wardrobe',
    props: { title: 'Clawd’s wardrobe', isFocused: false, bodyColumns, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
    surface,
  }) as const
/** What stands in for Claude Code, and what is in its store: as it was given, and as it was written since. */
const engine = (on: On, now: number, entries: Record<string, unknown> = {}) => {
  const store = new Map(Object.entries(entries))
  on('agent.list', () => ({ value: [] }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  // Before the store, or it is not heard.
  on('store.set', { key: ['schedule', 'outfit'] }, async (_, e, next) => {
    const done = await next(e)
    if (done.value === undefined || done.value.isSet) store.set(e.key, e.value)
    return done
  })
  mock.store(on, entries)

  return { clock: mock.clock(on, { now }), store }
}
type Ui = Pick<Mounted<'desktop', 'Pane'>, 'find' | 'findAll' | 'press'> & { drawn: () => Promise<unknown>; unmount: () => Promise<void> }
const labelOf = ({ props }: FoundElement): string => String(props.label)
const keysOf = async (ui: Ui, start = 'plan-'): Promise<string[]> => (await ui.findAll({ type: 'Button' })).flatMap(({ key = '' }) => (key.startsWith(start) ? [key] : []))
const go = async (ui: Ui, ...keys: string[]): Promise<void> => {
  for (const key of keys) await ui.press({ key })
}
/** All that there is to read, in the order it is there: a button without anything in it says its label. */
const read = async (ui: Ui): Promise<string> => {
  const words: string[] = []
  const walk = (node: unknown): void => {
    if (typeof node === 'string' || typeof node === 'number') words.push(String(node))
    else if (Array.isArray(node)) node.forEach(walk)
    else if (typeof node === 'object' && node !== null) {
      const { type, props, children } = node as { type?: string; props?: { label?: string }; children?: unknown[] }
      if (type === 'Button' && (children === undefined || children.length === 0)) words.push(props?.label ?? '')
      else walk(children)
    }
  }
  walk(await ui.drawn())
  return words.join(' ').replace(/ +/g, ' ')
}
/** The one there is with this at the start of its key, whatever its number. */
const the = async (ui: Ui, start: string, which = 0): Promise<string> => (await keysOf(ui, start))[which] ?? `nothing like ${start}`
const chosen = async (ui: Ui): Promise<string[]> => (await ui.findAll({ type: 'Button' })).map(labelOf).flatMap(label => (/^(.*)(?:, chosen| \(on\))$/.exec(label)?.[1] ?? []))
const crew = (id: string): Everyone => ({ him: CREWS[id]?.him ?? {}, minis: CREWS[id]?.minis ?? NOBODY.minis })
const entriesIn = (store: Map<string, unknown>) => timetableFrom(store.get('schedule')).entries
const SURFACES = ['desktop', 'terminal', 'vscode'] as const
/** On a Sunday, at three in the afternoon. */
const SUNDAY = at(2026, 12, 27, 15)

for (const surface of SURFACES) {
  test(`${surface}: with nothing scheduled it says what it is for, and the pyjamas and New Year are one press each`, async ($, on) => {
    const { store } = engine(on, SUNDAY)
    const ui: Ui = await $.ui.mount(pane(surface))
    await go(ui, 'tab-schedule')
    expect(await read(ui)).toContain('Dress them by the clock or the calendar. When the time is over they change back.')
    expect(await keysOf(ui)).toEqual(['plan-offer-sleepover', 'plan-offer-newYear', 'plan-add'])
    expect((await ui.findAll({ type: 'Button' })).filter(({ key }) => key?.startsWith('plan-offer') === true).map(labelOf)).toEqual(['Sleepover, Every day, 20:00 to 06:00', 'New Year, 31 December to 1 January'])
    expect(store.has('schedule')).toBe(false)
    await go(ui, 'plan-offer-sleepover')
    expect(entriesIn(store)).toMatchObject([{ isOn: true, crew: 'sleepover', everyone: crew('sleepover'), from: 40, to: 12, days: [0, 1, 2, 3, 4, 5, 6] }])
    const says = await read(ui)
    for (const words of ['Sleepover', 'Every day, 20:00 to 06:00', 'Next: Sleepover at 20:00']) expect(says).toContain(words)
    expect(await keysOf(ui, 'plan-offer')).toEqual([])
    // Taken out again, both are there again.
    await go(ui, await the(ui, 'plan-remove'), 'plan-offer-newYear')
    expect(entriesIn(store)).toMatchObject([{ crew: 'newYear', from: 0, to: 48, dates: [[12, 31], [1, 1]] }])
    expect(await read(ui)).toContain('Next: New Year on Thursday')
    await ui.unmount()
  })

  test(`${surface}: a look and then a time is all it takes`, async ($, on) => {
    const { store } = engine(on, SUNDAY, { outfit: crew('bees'), favourites: [{ him: { hat: 'santa' }, minis: [] }] })
    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    const ui: Ui = await $.ui.mount(pane(surface))
    await go(ui, 'tab-schedule', 'plan-add')
    // What they wear now, the favourites and every team, each once.
    const looks = await keysOf(ui, 'look-')
    expect(looks).toEqual(['look-now', 'look-saved-0', ...Object.keys(CREWS).map(id => `look-${id}`)])
    await go(ui, 'look-pirates')
    expect(await read(ui)).toContain('Every day, 18:00 to 22:00')
    await go(ui, 'plan-hours-12-24', 'plan-save')
    expect(entriesIn(store)).toMatchObject([{ crew: 'pirates', everyone: crew('pirates'), from: 12, to: 24 }])
    // One that has a time of its own comes with it.
    await go(ui, 'plan-add', 'look-newYear')
    expect(await read(ui)).toContain('31 December to 1 January')
    await go(ui, 'plan-save', 'plan-add', 'look-saved-0', 'plan-which-week', 'plan-save', 'plan-add', 'look-now', 'plan-hours-0-48', 'plan-which-weekend', 'plan-save')
    expect(entriesIn(store).map(({ crew: team, everyone, from, to, days, dates }) => [team ?? everyone.him.hat, from, to, days.length, dates])).toEqual([
      ['crown', 0, 48, 2, undefined],
      ['santa', 36, 44, 5, undefined],
      ['newYear', 0, 48, 7, [[12, 31], [1, 1]]],
      ['pirates', 12, 24, 7, undefined],
    ])
    expect(entriesIn(store)[0]?.everyone).toEqual(crew('bees'))
    expect(new Set(entriesIn(store).map(({ id }) => id)).size).toBe(4)
    await ui.unmount()
  })

  test(`${surface}: every part of the time has its less and more, and its days are picked one by one`, async ($, on) => {
    const { store } = engine(on, SUNDAY)
    const ui: Ui = await $.ui.mount(pane(surface))
    await go(ui, 'tab-schedule', 'plan-add', 'look-pirates')
    const says = async (words: string): Promise<void> => expect([words, (await read(ui)).includes(words)]).toEqual([words, true])
    await go(ui, 'plan-from-more', 'plan-to-more', 'plan-to-more', 'plan-to-more')
    await says('Every day, 18:30 to 23:30')
    await go(ui, 'plan-to-more')
    await says('18:30 to midnight')
    await go(ui, 'plan-to-more', 'plan-from-less', 'plan-from-less')
    await says('17:30 to 00:30')
    // Out of every day it begins with only today, and one of them stays.
    await go(ui, 'plan-which-some')
    await says('Sundays, 17:30')
    await go(ui, 'plan-day-0')
    await says('Sundays, 17:30')
    await go(ui, 'plan-day-3', 'plan-day-0', 'plan-day-1')
    await says('Mon, Wed, 17:30')
    expect(await chosen(ui)).toEqual([...(surface === 'desktop' ? [] : ['Outfits', 'Clawd', 'Schedule']), 'Some days', 'Monday', 'Wednesday'])
    await go(ui, 'plan-which-weekend')
    await says('Weekends, 17:30')
    // Dates begin with today, all day, and the last goes along with the first.
    await go(ui, 'plan-which-dates')
    await says('27 December')
    expect(await keysOf(ui, 'plan-day-')).toEqual(['plan-day-0-less', 'plan-day-0-more', 'plan-day-1-less', 'plan-day-1-more'])
    await go(ui, 'plan-month-0-more', 'plan-month-0-more', 'plan-day-0-less', 'plan-day-1-more', 'plan-month-1-more', 'plan-month-1-less')
    await says('26 February to 27 February')
    await go(ui, 'plan-hours-36-44')
    await says('26 February to 27 February, 18:00 to 22:00')
    await go(ui, 'plan-save')
    expect(entriesIn(store)).toMatchObject([{ from: 36, to: 44, dates: [[2, 26], [2, 27]] }])
    await ui.unmount()
  })

  test(`${surface}: one that is there can be turned off, changed, given another look and taken out`, async ($, on) => {
    const { store } = engine(on, SUNDAY)
    const ui: Ui = await $.ui.mount(pane(surface))
    await go(ui, 'tab-schedule', 'plan-offer-sleepover', 'plan-add', 'look-pirates', 'plan-save')
    const [pirates, nights] = await keysOf(ui, 'plan-on-')
    await go(ui, nights ?? '')
    expect(entriesIn(store).map(({ isOn }) => isOn)).toEqual([true, false])
    // Changed while it is turned off, it stays off, in its place and with its number, and its time is as it was.
    const before = entriesIn(store)[1]
    await go(ui, (nights ?? '').replace('plan-on', 'plan-change'), 'plan-another', 'look-bees')
    expect(await read(ui)).toContain('Every day, 20:00 to 06:00')
    await go(ui, 'plan-from-more', 'plan-save')
    expect(entriesIn(store)[1]).toEqual({ ...before, crew: 'bees', everyone: crew('bees'), from: 41 })
    // Nothing comes of what is cancelled, whether it is the look or the time.
    await go(ui, (nights ?? '').replace('plan-on', 'plan-change'), 'plan-which-week', 'plan-another', 'plan-cancel', 'plan-cancel', 'plan-add', 'plan-cancel', 'plan-add', 'look-now', 'plan-cancel')
    expect(entriesIn(store)).toHaveLength(2)
    expect(entriesIn(store)[1]?.days).toHaveLength(7)
    // What is half done is still there after a look at another tab.
    await go(ui, 'plan-add', 'look-farm', 'tab-hat', 'tab-schedule')
    expect(await read(ui)).toContain('Farm')
    await go(ui, 'plan-cancel', (pirates ?? '').replace('plan-on', 'plan-remove'), nights ?? '')
    expect(entriesIn(store).map(({ crew: team, isOn }) => [team, isOn])).toEqual([['bees', true]])
    await ui.unmount()
  })

  test(`${surface}: it says what is on and until when, on every tab, and that can be skipped or undone`, async ($, on) => {
    const { clock, store } = engine(on, SUNDAY, { outfit: crew('pirates') })
    const ui: Ui = await $.ui.mount(pane(surface))
    const worn = async (): Promise<string> => {
      await go(ui, 'tab-crews')
      return (await ui.findAll({ type: 'Button' })).filter(({ key, props }) => key?.startsWith('crew-') === true && /, on now$| \(on\)$/.test(String(props.label))).map(({ key }) => key?.slice(5)).join()
    }
    await go(ui, 'tab-schedule', 'plan-offer-sleepover')
    expect([await worn(), await keysOf(ui)]).toEqual(['pirates', []])
    await clock.set(at(2026, 12, 27, 21))
    for (const tab of ['tab-hat', 'tab-schedule', 'tab-crews']) {
      await go(ui, tab)
      expect(await read(ui)).toContain('Sleepover until 06:00 Skip for today')
    }
    expect(await worn()).toBe('sleepover')
    await go(ui, 'plan-skip')
    expect([await worn(), (await read(ui)).includes('Sleepover skipped for today Undo')]).toEqual(['pirates', true])
    await go(ui, await the(ui, 'plan-unskip'))
    expect(await worn()).toBe('sleepover')
    // A single thing over it goes with it, and what was picked before is as it was.
    await go(ui, 'who-0', 'tab-hat', 'hat-crown')
    expect(await read(ui)).toContain('Dressed by hand until 06:00 Back to Sleepover')
    expect([store.get('outfit'), timetableFrom(store.get('schedule')).byHand?.everyone]).toEqual([crew('pirates'), { ...crew('sleepover'), him: { ...crew('sleepover').him, hat: 'crown' } }])
    await go(ui, 'plan-back')
    expect(await worn()).toBe('sleepover')
    // A whole look is what they are to wear from now on, and only those who were given one.
    await go(ui, 'for-him', 'crew-bees')
    expect(store.get('outfit')).toEqual({ him: crew('bees').him, minis: crew('pirates').minis })
    expect(timetableFrom(store.get('schedule')).byHand?.everyone).toEqual({ him: crew('bees').him, minis: crew('sleepover').minis })
    // On top of that a single thing is his own again.
    await go(ui, 'tab-hat', 'hat-santa')
    expect(store.get('outfit')).toEqual({ him: { ...crew('bees').him, hat: 'santa' }, minis: crew('pirates').minis })
    await go(ui, 'tab-crews', 'for-everyone', 'crew-farm')
    expect([await worn(), store.get('outfit')]).toEqual(['farm', crew('farm')])
    await clock.set(at(2026, 12, 28, 6))
    expect([await worn(), await keysOf(ui)]).toEqual(['farm', []])
    await clock.set(at(2026, 12, 28, 20))
    expect(await worn()).toBe('sleepover')
    await go(ui, 'undress-all')
    expect(store.get('outfit')).toEqual({ him: {}, minis: [{}, {}, {}, {}, {}] })
    await ui.unmount()
  })

  test(`${surface}: only while two are on at once does it say which of them counts, and why`, async ($, on) => {
    const { clock, store } = engine(on, SUNDAY)
    const ui: Ui = await $.ui.mount(pane(surface))
    await go(ui, 'tab-schedule', 'plan-offer-sleepover', 'plan-add', 'look-pirates', 'plan-hours-44-12', 'plan-save')
    expect(await read(ui)).not.toContain('is on now too')
    await clock.set(at(2026, 12, 27, 23))
    expect(await read(ui)).toContain('Sleepover is on now too, but Pirates is higher in the list. Put Sleepover first')
    await go(ui, 'plan-first')
    expect(await read(ui)).toContain('Pirates is on now too, but Sleepover is higher in the list.')
    expect(entriesIn(store).map(({ crew: team }) => team)).toEqual(['sleepover', 'pirates'])
    await go(ui, 'plan-add', 'look-newYear', 'plan-save')
    await clock.set(at(2026, 12, 31, 19))
    expect(await read(ui)).not.toContain('is on now too')
    await clock.set(at(2026, 12, 31, 21))
    // No order in the list would help there.
    expect([(await read(ui)).includes('Sleepover is on now too, but dates go before times of day.'), await ui.find({ key: 'plan-first' })]).toEqual([true, undefined])
    expect(await read(ui)).toContain('New Year until the end of tomorrow')
    await ui.unmount()
  })
}

test('pressed twice before it is drawn again, it is scheduled once', async ($, on) => {
  const { store } = engine(on, SUNDAY)
  const ui: Ui = await $.ui.mount(pane('desktop'))
  const twice = async (key: string): Promise<void> => void (await Promise.all([ui.press({ key }), ui.press({ key })]))
  await go(ui, 'tab-schedule')
  await twice('plan-offer-sleepover')
  expect(entriesIn(store).map(({ crew: team }) => team)).toEqual(['sleepover'])
  // Taken out, it can be had again.
  await go(ui, await the(ui, 'plan-remove'))
  await twice('plan-offer-sleepover')
  await go(ui, 'plan-add', 'look-pirates')
  await twice('plan-save')
  await go(ui, 'plan-add', 'look-pirates', 'plan-save')
  expect(entriesIn(store).map(({ crew: team }) => team)).toEqual(['pirates', 'pirates', 'sleepover'])
  await ui.unmount()
})
test('in a narrow window the words give way, and not the switch beside them', async ($, on) => {
  engine(on, SUNDAY)
  const ui: Ui = await $.ui.mount(pane('desktop', 30))
  await go(ui, 'tab-schedule', 'plan-offer-sleepover')
  const boxes = (await ui.findAll({ type: 'Box' })).filter(({ props }) => props.flexShrink === 0)
  expect(boxes.map(({ children }) => JSON.stringify(children).includes('"plan-on-'))).toEqual([true])
  await ui.unmount()
})
test('there is room for twelve, and then no more can be added', async ($, on) => {
  const many = Object.keys(CREWS).slice(0, 14)
  const { store } = engine(on, SUNDAY, { schedule: { entries: many.slice(0, 11).map((team, i) => ({ id: `e${i}`, isOn: i % 3 > 0, crew: team, from: i, to: i + 5, days: [i % 7] })) } })
  const ui: Ui = await $.ui.mount(pane('desktop'))
  await go(ui, 'tab-schedule', 'plan-add', 'look-now', 'plan-save')
  expect([entriesIn(store).length, await ui.find({ key: 'plan-add' }), (await read(ui)).includes('There is no room for more than 12.')]).toEqual([12, undefined, true])
  await go(ui, 'plan-remove-e0')
  expect(await ui.find({ key: 'plan-add' })).toBeDefined()
  await ui.unmount()
})

test('a team that went away is worn as it was, and its time can still be changed', async ($, on) => {
  const gone = { id: 'gone', isOn: true, crew: 'mermaids', everyone: { him: { hat: 'crown', clothes: 'suit' }, minis: [] }, from: 40, to: 12, days: [0] }
  const { store } = engine(on, at(2026, 12, 27, 21), { schedule: { entries: [gone] } })
  const ui: Ui = await $.ui.mount(pane('desktop'))
  await go(ui, 'tab-schedule')
  expect(await read(ui)).toContain('Crown, Suit until 06:00')
  await go(ui, 'plan-change-gone', 'plan-to-more', 'plan-save')
  expect(entriesIn(store)).toEqual([{ id: 'gone', isOn: true, everyone: { him: gone.everyone.him, minis: [{}, {}, {}, {}, {}] }, from: 40, to: 13, days: [0] }])
  await ui.unmount()
})

test('a team that is not there is not offered', async () => {
  const none = { state: { get: async () => ({ value: undefined, version: 0 }) }, store: { get: async () => undefined } } as unknown as EngineInterface
  const offered = async (): Promise<string[]> => (await planner(none, NOBODY, [], () => '')).offers.map(({ name }) => name)
  const { sleepover, newYear } = CREWS
  if (sleepover === undefined || newYear === undefined) throw new Error('both of them are needed')
  expect(await offered()).toEqual(['Sleepover', 'New Year'])
  try {
    delete CREWS.sleepover
    expect(await offered()).toEqual(['New Year'])
    delete CREWS.newYear
    expect(await offered()).toEqual([])
  } finally {
    Object.assign(CREWS, { newYear, sleepover })
  }
})

test('all of it can be drawn on every surface at any width, with a key and a name for everything there is to press', async ($, on) => {
  engine(on, at(2026, 12, 31, 23), { outfit: crew('bees') })
  for (const [surface, columns] of [
    ['desktop', 67],
    ['desktop', 39],
    ['desktop', 12],
    ['terminal', 67],
    ['vscode', 40],
    ['mobile', 30],
  ] as const) {
    const ui: Ui = await $.ui.mount(pane(surface, columns))
    const looksRight = async (what: string): Promise<void> => {
      const found = await ui.findAll({ type: 'Button' })
      const keys = found.map(({ key }) => key)
      expect([surface, columns, what, keys.length - new Set(keys).size, found.filter(one => labelOf(one).trim() === '')]).toEqual([surface, columns, what, 0, []])
      const drawn = JSON.stringify(await ui.drawn())
      expect([what, drawn.length < 400_000, /undefined|NaN/.test(drawn)]).toEqual([what, true, false])
      if (surface !== 'desktop') expect(await ui.findAll({ type: 'Svg' })).toEqual([])
      // Nothing here is typed or dragged.
      for (const type of ['Input', 'Select'] as const) expect(await ui.findAll({ type })).toEqual([])
    }
    await go(ui, 'tab-schedule')
    await looksRight('empty')
    await go(ui, 'plan-offer-newYear')
    await go(ui, 'plan-add')
    await looksRight('looks')
    await go(ui, 'look-sleepover', 'plan-which-some')
    await looksRight('days')
    await go(ui, 'plan-which-dates')
    await looksRight('dates')
    await go(ui, 'plan-which-every', 'plan-hours-36-44', 'plan-to-more', 'plan-to-more', 'plan-to-more', 'plan-save')
    await looksRight('two at once')
    for (const key of await keysOf(ui, 'plan-remove')) await go(ui, key)
    await ui.unmount()
  }
})
