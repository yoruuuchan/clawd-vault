import type { EngineInterface, On } from 'claude-code'
import { expect } from 'claude-code/testing'

import type { Everyone, Look, Unkept } from '../types'
import { forgetLook, saveLook, wearOn } from './closet'
import { test } from './patient'
import { register } from './register'
import { everyoneFrom, NOBODY } from './wardrobe'

// What becomes of what everyone wears, and of the favourites, between one session, conversation or message and the next,
// when the store is slow or broken or something else comes right in between: his hooks are called one by one here.

const on = (him: Look, first: Look = {}): Everyone => ({ him, minis: [first, {}, {}, {}, {}] })
const SUIT = on({ clothes: 'suit' })
const HAT = on({ hat: 'santa' }, { accessory: 'monocleChain' })
const ALL = on({ hat: 'santa', clothes: 'suit', accessory: 'monocleChain' }, { clothes: 'suit' })
const NONSENSE = [undefined, null, 0, 42, true, '', 'suit', [], ['suit'], { hat: 'nothing-like-it' }, { him: 'santa' }, { him: { hat: ['santa'] }, minis: 7 }, { minis: [[], null, 'suit'] }, { shoes: 'red' }]

/** What all sessions share. It counts how often each thing was written, whoever did it. */
class Store extends Map<string, unknown> {
  versions = new Map<string, number>()
  override set(key: string, value: unknown): this {
    // Made by `Map` itself, there is nothing to count yet.
    this.versions?.set(key, (this.versions.get(key) ?? 0) + 1)
    return super.set(key, value)
  }
}
const stored = (entries: { worn?: unknown; saved?: unknown } = {}): Store => {
  const kept = new Store()
  if ('worn' in entries) kept.set('outfit', entries.worn)
  if ('saved' in entries) kept.set('favourites', entries.saved)
  return kept
}
type Hook = ($: EngineInterface, e: object, next: (e: object) => unknown) => unknown
/** One session, whose hooks are called one by one, and the store it shares with the others, which can be slow, or broken. */
const session = (kept: Store, held = new Map<string, { value: unknown; version: number }>()) => {
  const hooks = new Map<string, Hook>()
  register(((event: string, ...rest: unknown[]) => void hooks.set(event, rest.at(-1) as Hook)) as unknown as On, {} as never)
  const is = { slow: false, unread: false, unwritten: false, refused: false }
  /** What another session does as soon as this one has looked at the store to change it. */
  const meanwhile: (() => void)[] = []
  let waiting: (() => void)[] = []
  const late = (): Promise<void> | undefined => (is.slow ? new Promise<void>(go => void waiting.push(go)) : undefined)
  const $ = {
    state: {
      get: async ({ key }: { key: string }) => held.get(key) ?? { value: undefined, version: 0 },
      set: async ({ key }: { key: string }, value: unknown, { ifVersion }: { ifVersion?: number } = {}) => {
        if (is.refused && key !== 'crew') throw new Error('the write did not get through')
        const version = held.get(key)?.version ?? 0
        if (ifVersion !== undefined && ifVersion !== version) return { isSet: false, version }
        held.set(key, { value: JSON.parse(JSON.stringify(value)), version: version + 1 })
        return { isSet: true, version: version + 1 }
      },
    },
    clock: { now: async () => 1_000_000, after: () => ({ cancel: () => undefined }) },
    agent: { list: async () => [] },
    store: {
      // Answered late, it still says what was there when it was asked, and what is written late only gets there then.
      get: async (key: string, { isVersioned }: { isVersioned?: true } = {}) => {
        if (is.unread) throw new Error('it could not be read')
        const value = kept.get(key)
        const version = kept.versions.get(key) ?? 0
        await late()
        if (isVersioned) meanwhile.shift()?.()
        return isVersioned ? { value, version } : value
      },
      set: async (key: string, value: unknown, { ifVersion }: { ifVersion?: number } = {}) => {
        await late()
        if (is.unwritten) throw new Error('its lock was never free')
        const version = kept.versions.get(key) ?? 0
        if (ifVersion !== undefined && ifVersion !== version) return { isSet: false, version }
        kept.set(key, JSON.parse(JSON.stringify(value)))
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
  /** As the window with everything there is to wear does it. */
  const does = (what: typeof wearOn) => async (everyone: unknown): Promise<void> => {
    await what($, everyone as Everyone)
    await rest()
  }
  let turns = 0

  return {
    is,
    held,
    meanwhile,
    call,
    start: () => call('session.start'),
    say: () => call('turn.start', { turnId: `t${turns++}`, text: '' }),
    pick: does(wearOn),
    save: does(saveLook),
    forget: does(forgetLook),
    /** What was kept for this conversation goes with it. */
    clear: () => call('session.load', { door: 'clear' }, () => (held.clear(), { id: 'new' })),
    /** Everything that waits on the store is answered, the first of it first, or the last. */
    answer: async (isBackwards = false): Promise<void> => {
      await rest()
      for (let i = 0; i < 40 && waiting.length > 0; i++) {
        const now = isBackwards ? waiting.toReversed() : waiting
        waiting = []
        now.forEach(go => go())
        await rest()
      }
    },
    /** What everyone is given to wear when he is drawn now. */
    wears: async (): Promise<unknown> => {
      let found: unknown
      JSON.stringify(await call('ui.render', { surface: 'desktop', component: 'BesidePrompt', props: { floatColumns: 150, maxColumns: 12 } }), (key, value: unknown) => {
        if (key === 'everyone') found = value
        return value
      })
      return found
    },
    favourites: (): unknown => held.get('favourites')?.value,
  }
}

// He is as after a reload only in the first of these: what he knows by himself is there for as long as this file runs.
test('what was picked just before a reload is not lost, though the store does not have it yet', async () => {
  const kept = stored({ worn: SUIT, saved: [HAT, SUIT] })
  // All that is left of the time before is what the engine holds.
  const here = session(
    kept,
    new Map<string, { value: unknown; version: number }>([
      ['outfit', { value: HAT, version: 3 }],
      ['favourites', { value: [ALL, SUIT], version: 2 }],
      ['unkept', { value: { worn: HAT, changes: [{ is: 'saved', everyone: ALL }, { is: 'forgotten', everyone: HAT }] } satisfies Unkept, version: 5 }],
    ]),
  )
  expect(await here.wears()).toEqual(HAT)
  await here.start()
  expect([await here.wears(), kept.get('outfit')]).toEqual([HAT, HAT])
  expect([here.favourites(), kept.get('favourites')]).toEqual([[ALL, SUIT], [ALL, SUIT]])
  // From then on another session counts again, at the next message or the next reload.
  kept.set('outfit', SUIT)
  await here.say()
  expect(await here.wears()).toEqual(SUIT)
  kept.set('outfit', HAT)
  await here.start()
  expect(await here.wears()).toEqual(HAT)
})

test('two quick picks end with the second, in the store too, however slow it is', async () => {
  for (const isBackwards of [false, true]) {
    const kept = stored()
    const here = session(kept)
    await here.start()
    here.is.slow = true
    void here.pick(SUIT)
    void here.pick(ALL)
    void here.pick(HAT)
    await here.answer(isBackwards)
    expect([isBackwards, await here.wears(), kept.get('outfit')]).toEqual([isBackwards, HAT, HAT])
  }
})

test('a message, `/clear` or a slow look at the store right around a pick does not undo it', async () => {
  for (const isBackwards of [false, true]) {
    for (const what of ['say', 'clear'] as const) {
      const kept = stored({ worn: SUIT })
      const here = session(kept)
      await here.start()
      // Still on its way to the store.
      here.is.slow = true
      void here.pick(HAT)
      await here.call('nothing')
      void here[what]()
      await here.call('nothing')
      expect([what, await here.wears()]).toEqual([what, HAT])
      await here.answer(isBackwards)
      expect([what, isBackwards, await here.wears(), kept.get('outfit')]).toEqual([what, isBackwards, HAT, HAT])
      // Picked, and even put away, while he was still being told of what was there before.
      const looked = here[what]()
      await here.call('nothing')
      void here.pick(ALL)
      await here.answer(isBackwards)
      await looked
      expect([what, isBackwards, await here.wears(), kept.get('outfit')]).toEqual([what, isBackwards, ALL, ALL])
    }
  }
})

test('with a store that cannot be written he keeps on what he was given here, and it is kept as soon as it can be', async () => {
  const kept = stored({ worn: SUIT })
  const here = session(kept)
  await here.start()
  expect(await here.wears()).toEqual(SUIT)
  here.is.unwritten = true
  await here.pick(HAT)
  expect(await here.wears()).toEqual(HAT)
  await here.say()
  expect(await here.wears()).toEqual(HAT)
  await here.clear()
  expect(await here.wears()).toEqual(HAT)
  expect(kept.get('outfit')).toEqual(SUIT)
  here.is.unwritten = false
  await here.say()
  expect([await here.wears(), kept.get('outfit')]).toEqual([HAT, HAT])
})

test('with a store that cannot be read he stays as he is, and what he is given still counts', async () => {
  const here = session(stored({ worn: SUIT }))
  await here.start()
  here.is.unread = true
  await here.say()
  expect(await here.wears()).toEqual(SUIT)
  await here.start()
  expect(await here.wears()).toEqual(SUIT)
  await here.pick(HAT)
  await here.say()
  expect(await here.wears()).toEqual(HAT)
  // Broken in every way from the very first.
  const poor = session(stored())
  Object.assign(poor.is, { unread: true, unwritten: true })
  await poor.start()
  expect(await poor.wears()).toEqual(NOBODY)
  await poor.pick(ALL)
  for (const what of ['say', 'clear', 'say', 'start'] as const) {
    await poor[what]()
    expect([what, await poor.wears()]).toEqual([what, ALL])
  }
  Object.assign(poor.is, { unread: false, unwritten: false })
  await poor.say()
  expect(await poor.wears()).toEqual(ALL)
})

test('a session starts without waiting for the store, however slow it is', async () => {
  const here = session(stored({ worn: SUIT }))
  here.is.slow = true
  let isOn = false
  void here.call('session.start', {}, () => (isOn = true))
  await here.call('nothing')
  expect(isOn).toBe(true)
  await here.answer()
  expect(await here.wears()).toEqual(SUIT)
})

test('nonsense in the store leaves only what there is to wear, and nonsense that is sent is not kept', async () => {
  const kept = stored()
  const here = session(kept)
  for (const one of NONSENSE) {
    kept.set('outfit', one)
    kept.set('favourites', one)
    await here.say()
    expect([one, await here.wears(), here.favourites() ?? []]).toEqual([one, NOBODY, []])
  }
  kept.set('outfit', SUIT)
  await here.say()
  // Something that is no outfit at all is not one with nothing on.
  for (const one of [undefined, null, 0, 42, true, '', 'suit']) await here.pick(one)
  for (const data of [undefined, null, 7, 'outfit', [], {}, { outfit: HAT }, { wardrobe: true }, { wardrobe: true, outfit: HAT }]) await here.call('ui.message', { data })
  expect([await here.wears(), kept.get('outfit')]).toEqual([SUIT, SUIT])
})

test('what another session picks is put on with the next message here, and the last pick of all is what stays', async () => {
  const kept = stored()
  const here = session(kept)
  await here.start()
  await here.pick(SUIT)
  // The other session.
  kept.set('outfit', HAT)
  expect(await here.wears()).toEqual(SUIT)
  await here.say()
  expect(await here.wears()).toEqual(HAT)
  kept.set('outfit', ALL)
  await here.pick(NOBODY)
  await here.say()
  expect([await here.wears(), kept.get('outfit')]).toEqual([NOBODY, NOBODY])
})

test('a pick whose news does not get through here is still kept, and comes with the next message', async () => {
  const kept = stored()
  const here = session(kept)
  await here.start()
  here.is.refused = true
  await here.pick(HAT)
  expect(kept.get('outfit')).toEqual(HAT)
  here.is.refused = false
  await here.say()
  expect(await here.wears()).toEqual(HAT)
})

test('what is picked is kept as plain data, with only what there is to wear, and what was kept for him alone is his', async () => {
  const kept = stored({ worn: { hat: 'santa', clothes: 'toga' } })
  const here = session(kept)
  await here.start()
  expect(await here.wears()).toEqual(on({ hat: 'santa' }))
  await here.pick({ him: { hat: undefined, clothes: 'suit', shoes: 'red' }, minis: [{ hat: 'nothing-like-it' }, { hat: 'santa' }] })
  const now = { him: { clothes: 'suit' }, minis: [{}, { hat: 'santa' }, {}, {}, {}] }
  expect([await here.wears(), kept.get('outfit')]).toEqual([now, now])
})

test('he is drawn without waiting for anything but his first look at the store, and a pick waits for no store at all', async () => {
  const kept = stored({ worn: SUIT })
  const here = session(kept)
  await here.start()
  here.is.slow = true
  // Neither of these ends while the store has not answered, if they wait for it.
  await here.pick(HAT)
  expect(await here.wears()).toEqual(HAT)
  await here.say()
  expect(await here.wears()).toEqual(HAT)
  await here.answer()
  expect(kept.get('outfit')).toEqual(HAT)
})

// ---- The favourites ----

const many = Array.from({ length: 40 }, (_, i) => ({ him: i % 2 === 0 ? {} : { hat: 'santa' }, minis: [1, 2, 4, 8, 16].map(bit => ((i >> 1) & bit ? { clothes: 'suit' } : i === 0 ? { accessory: 'monocleChain' } : {})) }) as unknown as Everyone)

test('a favourite comes first, is there once, and can be taken out again, here at once and in the store', async () => {
  const kept = stored()
  const here = session(kept)
  await here.start()
  for (const [what, everyone, then] of [
    ['save', SUIT, [SUIT]],
    ['save', HAT, [HAT, SUIT]],
    ['save', SUIT, [SUIT, HAT]],
    ['save', NOBODY, [SUIT, HAT]],
    ['save', { him: { hat: 'nothing-like-it' }, minis: [] }, [SUIT, HAT]],
    ['save', undefined, [SUIT, HAT]],
    ['forget', ALL, [SUIT, HAT]],
    ['forget', NOBODY, [SUIT, HAT]],
    ['forget', { ...HAT, him: { hat: 'santa', clothes: undefined } }, [SUIT]],
    ['save', { him: { hat: 'santa', shoes: 'red' }, minis: [{ accessory: 'monocleChain' }] }, [HAT, SUIT]],
  ] as const) {
    await here[what](everyone)
    expect([what, everyone, here.favourites(), kept.get('favourites')]).toEqual([what, everyone, then, then])
  }
  // What everyone wears has nothing to do with it.
  expect([await here.wears(), kept.get('outfit')]).toEqual([NOBODY, undefined])
  for (const one of [HAT, SUIT]) await here.forget(one)
  expect([here.favourites(), kept.get('favourites')]).toEqual([[], []])
})

test('there are twenty-four at most, and then the oldest goes', async () => {
  const kept = stored()
  const here = session(kept)
  await here.start()
  for (const everyone of many.slice(0, 30)) await here.save(everyone)
  const newest = many.slice(6, 30).toReversed()
  expect([here.favourites(), kept.get('favourites')]).toEqual([newest, newest])
  // One of them again only goes to the front.
  await here.save(newest[20])
  expect(kept.get('favourites')).toEqual([newest[20], ...newest.filter((_, i) => i !== 20)])
  await here.forget(newest[20])
  expect(kept.get('favourites')).toEqual(newest.filter((_, i) => i !== 20))
})

test('saved in two sessions at the same time, neither is lost', async () => {
  for (const isBackwards of [false, true]) {
    const kept = stored({ saved: [SUIT] })
    const here = session(kept)
    await here.start()
    // The other session gets in between this one's look at the store and its write, three times over.
    const [a, b, c] = many.slice(1, 4) as [Everyone, Everyone, Everyone]
    let there: unknown[] = [SUIT]
    for (const one of [a, b, c]) here.meanwhile.push(() => void kept.set('favourites', (there = [one, ...there])))
    here.is.slow = true
    void here.save(HAT)
    await here.call('nothing')
    // Shown here at once, whatever the store says.
    expect(here.favourites()).toEqual([HAT, SUIT])
    void here.save(ALL)
    void here.forget(SUIT)
    await here.answer(isBackwards)
    expect([here.favourites(), kept.get('favourites'), here.meanwhile.length]).toEqual([[ALL, HAT, c, b, a], [ALL, HAT, c, b, a], 0])
    // Taken out over there, it is gone here with the next message.
    here.is.slow = false
    kept.set('favourites', [ALL, a])
    await here.say()
    expect(here.favourites()).toEqual([ALL, a])
  }
})

test('with a store that never lets it write it gives up for now, rather than try for ever', async () => {
  const kept = stored()
  const here = session(kept)
  await here.start()
  let n = 0
  const inBetween = (): void => {
    n += 1
    kept.set('favourites', [many[1 + (n % 30)]])
    here.meanwhile.push(inBetween)
  }
  here.meanwhile.push(inBetween)
  await here.save(ALL)
  expect([n <= 25, (here.favourites() as Everyone[])[0]]).toEqual([true, ALL])
  here.meanwhile.length = 0
  await here.say()
  expect([(kept.get('favourites') as Everyone[]).length, (kept.get('favourites') as Everyone[])[0]]).toEqual([2, ALL])
})

test('favourites too are picked up at the start, with a message and after `/clear`, and are not lost while the store is broken', async () => {
  const kept = stored({ saved: [HAT, SUIT] })
  const here = session(kept)
  await here.start()
  expect(here.favourites()).toEqual([HAT, SUIT])
  kept.set('favourites', [SUIT, 'nonsense', HAT, SUIT, NOBODY, { him: { hat: 'nothing-like-it' } }])
  await here.say()
  expect(here.favourites()).toEqual([SUIT, HAT])
  await here.clear()
  expect(here.favourites()).toEqual([SUIT, HAT])
  // Nothing gets there, and then nothing comes from there either.
  here.is.unwritten = true
  await here.save(ALL)
  await here.forget(SUIT)
  for (const what of ['say', 'clear', 'start', 'say'] as const) {
    await here[what]()
    expect([what, here.favourites()]).toEqual([what, [ALL, HAT]])
  }
  here.is.unread = true
  for (const what of ['say', 'clear', 'start', 'say'] as const) {
    await here[what]()
    expect([what, here.favourites()]).toEqual([what, [ALL, HAT]])
  }
  // Meanwhile another session saved one, and in the end all of it comes together.
  kept.set('favourites', [many[3], HAT, SUIT])
  Object.assign(here.is, { unread: false, unwritten: false })
  await here.say()
  expect([here.favourites(), kept.get('favourites')]).toEqual([[ALL, many[3], HAT], [ALL, many[3], HAT]])
})

test('a favourite saved right around a message, `/clear` or a slow look at the store is not undone by it', async () => {
  for (const isBackwards of [false, true]) {
    for (const what of ['say', 'clear'] as const) {
      const kept = stored({ saved: [SUIT] })
      const here = session(kept)
      await here.start()
      here.is.slow = true
      const looked = here[what]()
      await here.call('nothing')
      void here.save(HAT)
      void here.pick(ALL)
      await here.answer(isBackwards)
      await looked
      expect([what, isBackwards, here.favourites(), kept.get('favourites'), await here.wears(), kept.get('outfit')]).toEqual([what, isBackwards, [HAT, SUIT], [HAT, SUIT], ALL, ALL])
    }
  }
})

test('once all of it is put away nothing is written again until something is picked', async () => {
  const kept = stored({ worn: SUIT, saved: [HAT] })
  const here = session(kept)
  await here.start()
  await here.pick(ALL)
  await here.save(ALL)
  const versions = (): unknown => [...here.held].filter(([key]) => key !== 'crew' && key !== 'stage').map(([key, { version }]) => [key, version])
  const before = [versions(), [...kept.versions]]
  for (let i = 0; i < 3; i++) await here.say()
  expect([versions(), [...kept.versions]]).toEqual(before)
  expect(here.held.get('unkept')?.value).toEqual({ changes: [] })
  expect(everyoneFrom(kept.get('outfit'))).toEqual(ALL)
})
