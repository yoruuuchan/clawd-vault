import type { EngineInterface } from 'claude-code'
import { expect } from 'claude-code/testing'

import { choose, chosenHere } from './choices'
import { classicNow, keepClassic } from './classic'
import { favouritesNow, pickedNow, saveLook, wearOn } from './closet'
import { companyNow } from './company'
import { holds, keeper, oneOf } from './keeper'
import type { Access } from './keeper'
import { test } from './patient'
import { materialNow } from './style'
import { movementNow } from './movement'
import { lookAtFirst, lookAtPicked, settingsNow } from './settings'
import { terminal } from './terminal'
import { NOBODY } from './wardrobe'

// The one way that everything is kept: what becomes of something picked when the store is slow or broken, after `/clear` and
// after a reload, and with several sessions at once.

/** What all sessions share. Whatever is written counts how often it was. */
type Store = Map<string, { value: unknown; version: number }>
type State = Map<string, { value: unknown; version: number }>
/** One session, with a store that can be slow or broken. */
const session = (store: Store = new Map(), state: State = new Map()) => {
  const is = { slow: false, unread: false, unwritten: false }
  let waiting: (() => void)[] = []
  const late = (): Promise<void> | undefined => (is.slow ? new Promise<void>(go => void waiting.push(go)) : undefined)
  const put = (all: State, key: string, value: unknown, ifVersion?: number): { isSet: boolean; version: number } => {
    const version = all.get(key)?.version ?? 0
    if (ifVersion !== undefined && ifVersion !== version) return { isSet: false, version }
    all.set(key, { value: JSON.parse(JSON.stringify(value)), version: version + 1 })
    return { isSet: true, version: version + 1 }
  }
  const $ = {
    state: {
      get: async ({ key }: { key: string }) => state.get(key) ?? { value: undefined, version: 0 },
      set: async ({ key }: { key: string }, value: unknown, { ifVersion }: { ifVersion?: number } = {}) => put(state, key, value, ifVersion),
    },
    clock: { now: async () => 1_000_000, after: () => ({ cancel: () => undefined }) },
    store: {
      get: async (key: string, { isVersioned }: { isVersioned?: true } = {}) => {
        const { value, version } = store.get(key) ?? { value: undefined, version: 0 }
        await late()
        if (is.unread) throw new Error('it could not be read')
        return isVersioned ? { value, version } : value
      },
      set: async (key: string, value: unknown, { ifVersion }: { ifVersion?: number } = {}) => {
        await late()
        if (is.unwritten) throw new Error('its lock was never free')
        return put(store, key, value, ifVersion)
      },
    },
  } as unknown as EngineInterface

  return {
    $,
    is,
    state,
    store,
    kept: (key: string): unknown => store.get(key)?.value,
    /** Everything that waits on the store is answered, the last of it first if it is to be the wrong way round. */
    answer: async (isBackwards = false): Promise<void> => {
      for (await rest(); waiting.length > 0; await rest()) {
        const now = isBackwards ? waiting.toReversed() : waiting
        waiting = []
        for (const go of now) {
          go()
          await rest()
        }
      }
    },
  }
}
const rest = async (): Promise<void> => {
  for (let i = 0; i < 200; i++) await Promise.resolve()
}
const SUIT = { ...NOBODY, him: { clothes: 'suit' } }
const HAT = { ...NOBODY, him: { hat: 'crown' } }

// In a terminal, where every setting is asked.
terminal.isHere = true

// He is as after a reload only in this first one: what he knows by himself is there for as long as this file runs.
test('nothing that was picked just before a reload is lost, whatever it is, though the store does not have it yet', async () => {
  const state = {
    company: 0,
    movement: 'always',
    style: 'quarters',
    classic: 'on',
    choices: { 'idle/wave': false, 'idle/coffee': false },
    outfit: HAT,
    favourites: [HAT, SUIT],
    unkept: { worn: HAT, changes: [{ is: 'saved', everyone: HAT }] },
    waiting: { company: [1, 0], movement: ['always'], style: ['quarters'], classic: ['on'], choices: [{ became: { 'idle/coffee': false, 'idle/tap': null } }] },
  }
  // Another session has changed the ticks since.
  const store = { company: 5, movement: 'system', style: 'auto', choices: { 'idle/tap': false, 'done/*': false }, outfit: SUIT, favourites: [SUIT] }
  const held = (all: object): State => new Map(Object.entries(all).map(([key, value]) => [key, { value, version: 1 }]))
  const { $, kept, state: now } = session(held(store), held(state))
  const drawn = async (): Promise<unknown[]> => [await companyNow($), await movementNow($), await materialNow($), await classicNow($), await pickedNow($), await favouritesNow($)]
  const picked = [0, 'always', 'quarters', 'on', HAT, [HAT, SUIT]]
  expect(await drawn()).toEqual(picked)
  await lookAtFirst($)
  await rest()
  expect(await drawn()).toEqual(picked)
  expect(['company', 'movement', 'style', 'classic', 'outfit', 'favourites'].map(kept)).toEqual(picked)
  const ticks = { 'done/*': false, 'idle/coffee': false }
  expect([kept('choices'), chosenHere()]).toEqual([ticks, ticks])
  expect([now.get('waiting')?.value, now.get('unkept')?.value]).toEqual([{}, { changes: [] }])
})

test('with a store that can not be read after `/clear`, everything stays as it was', async () => {
  const { $, is, state } = session()
  await lookAtPicked($)
  await keepClassic($, 'on')
  await wearOn($, SUIT)
  await saveLook($, SUIT)
  await choose($, () => ({ 'idle/yawn': false }))
  await rest()
  is.unread = true
  state.clear()
  await lookAtPicked($)
  await rest()
  expect([await classicNow($), await pickedNow($), await favouritesNow($), chosenHere()]).toEqual(['on', SUIT, [SUIT], { 'idle/yawn': false }])
  // And with one that takes its time nobody sees anything else until it has answered.
  Object.assign(is, { unread: false, slow: true })
  state.clear()
  void lookAtPicked($)
  await rest()
  expect([await classicNow($), await pickedNow($), await favouritesNow($), chosenHere()]).toEqual(['on', SUIT, [SUIT], { 'idle/yawn': false }])
})

test('that nobody ever picked anything to wear is known after a reload as well, or he would lose his hat for the season', async () => {
  const { $, state } = session()
  await lookAtFirst($)
  await rest()
  expect(state.get('outfit')?.value).toEqual({ ...NOBODY, isUnpicked: true })
  // But where there is nothing to say, nothing is written.
  expect(['choices', 'favourites', 'schedule', 'waiting', 'unkept'].filter(key => state.has(key))).toEqual([])
})

test('every setting in the list is taken over from another session, and each of its choices has a key of its own', async () => {
  const { $, store } = session()
  const chosen = async (isTerminal: boolean): Promise<string[]> => (await settingsNow($, isTerminal)).map(({ choices }) => choices.filter(({ isChosen }) => isChosen).map(({ key }) => key).join())
  await lookAtFirst($)
  expect(await chosen(true)).toEqual(['company-5', 'movement-system', 'style-auto', 'classic-off'])
  for (const [key, value] of Object.entries({ company: 1, movement: 'always', style: 'blocks', classic: 'on' })) store.set(key, { value, version: 1 })
  await lookAtPicked($)
  expect(await chosen(true)).toEqual(['company-1', 'movement-always', 'style-blocks', 'classic-on'])
  // Only a terminal asks for the last two.
  expect(await chosen(false)).toEqual(['company-1', 'movement-always'])
  const keys = (await settingsNow($, true)).flatMap(({ choices }) => choices.map(({ key }) => key))
  expect(new Set(keys).size).toBe(keys.length)
})

test('what he is made of in a terminal is only looked up there', async () => {
  const { $ } = session()
  const asked: string[] = []
  const store = { ...$.store, get: (key: string) => (asked.push(key), Promise.resolve(undefined)) }
  try {
    for (const isHere of [false, true]) {
      terminal.isHere = isHere
      asked.length = 0
      await lookAtPicked({ ...$, store } as unknown as EngineInterface)
      expect([isHere, asked.includes('style'), asked.includes('company')]).toEqual([isHere, isHere, true])
    }
  } finally {
    terminal.isHere = true
  }
})

// ---- One keeper after the other ----

const SIZES = [
  ['small', 'Small'],
  ['large', 'Large'],
] as const
type Size = (typeof SIZES)[number][0]
/** A session with something of its own to pick. A reload is a new keeper for the same session. */
const sizes = (store?: Store) => {
  const here = session(store)
  let copy = 0
  const held = (mine = copy): Access<Size> => {
    const all = holds(
      here.$,
      'size',
      async () => (here.state.get('size')?.value ?? null) as Size | null,
      async latest => void here.state.set('size', { value: latest(), version: 1 }),
    )
    // A copy that was replaced gets nothing done any more.
    const alive = <A extends unknown[], R>(does: (...what: A) => Promise<R>) => (...what: A): Promise<R> => (mine === copy ? does(...what) : Promise.reject(new Error('loaded afresh since')))
    return { ...all, put: alive(all.put), tell: alive(all.tell), writeDown: alive(all.writeDown) }
  }
  let own = keeper({ from: oneOf<Size>(SIZES) })

  return {
    ...here,
    pick: (size: Size) => own.keep(held(), size),
    look: () => own.lookAgain(held()),
    now: () => own.now(held()),
    soFar: () => own.soFar(held()),
    reload: () => {
      copy += 1
      own = keeper({ from: oneOf<Size>(SIZES) })
    },
  }
}

test('the last pick of several is the last to get there, however the store answers, and only one is under way at a time', async () => {
  for (const isBackwards of [false, true]) {
    const here = sizes()
    await here.look()
    here.is.slow = true
    for (const size of ['large', 'small', 'large', 'small', 'large'] as const) void here.pick(size)
    await here.answer(isBackwards)
    expect([isBackwards, await here.now(), here.kept('size')]).toEqual([isBackwards, 'large', 'large'])
  }
})

test('the store is waited for only the first time, also if it could not be read then, and not at all where nobody has to', async () => {
  const here = sizes(new Map([['size', { value: 'large', version: 1 }]]))
  here.is.slow = true
  expect(await here.soFar()).toBe('small')
  const first = here.now()
  here.is.unread = true
  await here.answer()
  expect(await first).toBe('small')
  // This would never end if it asked again.
  expect(await here.now()).toBe('small')
  Object.assign(here.is, { slow: false, unread: false })
  await here.look()
  expect([await here.now(), await here.soFar()]).toEqual(['large', 'large'])
})

test('a copy of him that is still busy after he was loaded afresh does not bring back what was picked before that', async () => {
  const here = session()
  const said: Size[] = []
  const held = holds<Size>(here.$, 'size', async () => said.at(-1) ?? null, async latest => void said.push(latest()))
  const [last, now] = [keeper({ from: oneOf<Size>(SIZES) }), keeper({ from: oneOf<Size>(SIZES) })]
  here.is.slow = true
  await last.keep(held, 'large')
  await now.keep(held, 'small')
  await here.answer()
  expect([said, here.kept('size')]).toEqual([['large', 'small'], 'small'])
})

test('as soon as the store takes anything, it gets whatever else it could not take before', async () => {
  const store: Store = new Map()
  const [one, other] = [sizes(store), sizes(store)]
  one.is.unwritten = true
  await one.pick('large')
  await rest()
  one.is.unwritten = false
  expect(one.kept('size')).toBe(undefined)
  const held = holds(other.$, 'other')
  await keeper({ from: kept => kept }).keep(held, 7)
  await rest()
  expect([other.kept('other'), one.kept('size')]).toEqual([7, 'large'])
})

test('whatever happens in whatever order, the last pick counts here, and is kept once all is well', async () => {
  let seed = 7
  const int = (n: number): number => (seed = (seed * 48271) % 2147483647) % n
  for (let round = 0; round < 150; round++) {
    const here = sizes()
    let last: Size = 'small'
    const did: string[] = []
    for (let i = 0; i < 25; i++) {
      const what = (['pick', 'pick', 'look', 'clear', 'reload', 'breaks', 'mends'] as const)[int(7)] ?? 'look'
      did.push(what)
      if (what === 'pick') await here.pick((last = SIZES[int(2)]?.[0] ?? 'small'))
      if (what === 'look' || what === 'clear') {
        if (what === 'clear') here.state.clear()
        await here.look()
      }
      // As the engine does it: he is loaded afresh, and his session begins again.
      if (what === 'reload') {
        here.reload()
        await here.look()
      }
      if (what === 'breaks') Object.assign(here.is, { unread: int(2) === 0, unwritten: int(2) === 0 })
      if (what === 'mends') Object.assign(here.is, { unread: false, unwritten: false })
      await rest()
      expect([did.join(' '), await here.soFar(), await here.now()]).toEqual([did.join(' '), last, last])
    }
    Object.assign(here.is, { unread: false, unwritten: false })
    await here.look()
    await rest()
    expect([did.join(' '), here.kept('size') ?? 'small', here.state.get('waiting')?.value ?? {}]).toEqual([did.join(' '), last, {}])
  }
})
