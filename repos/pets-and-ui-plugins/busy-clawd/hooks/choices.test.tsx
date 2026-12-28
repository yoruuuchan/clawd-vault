import type { EngineInterface, On } from 'claude-code'
import { expect } from 'claude-code/testing'

import type { Act, Doing, Mail } from '../types'
import { ARRIVE, ARRIVALS, nextArrival } from './arrivals'
import { choose, chosenHere } from './choices'
import { IDLE } from './idles'
import { LETTER, MESSAGE } from './mail'
import { begin, betweenOf, dropOf, hear, idleOf, isMoving, move, stillOf, tick, timeOf } from './motion'
import type { Live } from './motion'
import { test } from './patient'
import { CLAY } from './pixels'
import { deliver } from './post'
import { register } from './register'
import { isTicked, tick as flip, tickedOf, tickNone, tickOnly } from './repertoire'
import type { Chosen, Kind, Turn } from './repertoire'
import { CHEER, COMPUTER, COMPUTERS, frame, HEIGHT, HELPER_WIDTH, JUMP, WIDTH } from './scenes'
import type { Part } from './scenes'
import { SPENT } from './spent'
import { SILLIES, SILLY, sillyFor } from './thoughts'

// Which of the things he can do are ticked: what he does then, and how it is kept.

/** By their ids, which people's choices are kept by. One may be added, but none may ever go or be called something else. */
const THERE_WERE = {
  arrive: ['climb', 'drop', 'switch', 'lift', 'wave', 'spring', 'sprout', 'build', 'parcel'],
  computer: ['laptop', 'giant', 'big', 'small', 'behind'],
  silly: ['bonk', 'spin', 'juggle', 'tangle', 'blow', 'rain'],
  message: ['plane', 'call'],
  letter: ['jelly', 'walk'],
  done: ['hops'],
  idle: ['around', 'box', 'yawn', 'stretch', 'tap', 'sway', 'hum', 'wave', 'coffee', 'book', 'butterfly', 'sit', 'stroll', 'sneeze', 'balance', 'ball', 'sprout', 'music', 'leaf', 'peek', 'scratch', 'turn', 'bubble', 'sweep', 'moonwalk', 'trip'],
  spent: ['slump', 'nightcap', 'bar'],
}
const KINDS: readonly Kind[] = [ARRIVE, COMPUTER, SILLY, MESSAGE, LETTER, CHEER, IDLE, SPENT]
const turnOf = <T extends Turn>(kind: Kind<T>, id: string): T => {
  const turn = kind.turns.find(one => one.id === id)
  if (turn === undefined) throw new Error(`there is no ${id}`)
  return turn
}
const only = (kind: Kind, ...ids: string[]): Chosen => ids.slice(1).reduce((all, id) => flip(kind, turnOf(kind, id), all), tickOnly(kind, turnOf(kind, ids[0] ?? ''), {}))

test('nothing is ever called something else, no two are the same, and all of it is ticked to begin with', () => {
  expect(KINDS.map(({ id }) => id)).toEqual(Object.keys(THERE_WERE))
  for (const kind of KINDS) {
    const ids = kind.turns.map(({ id }) => id)
    for (const id of THERE_WERE[kind.id as keyof typeof THERE_WERE]) expect([kind.id, ids]).toEqual([kind.id, expect.arrayContaining([id])])
    expect([kind.id, new Set(ids).size, ids.every(id => /^[a-z]+$/.test(id))]).toEqual([kind.id, ids.length, true])
    expect(new Set(kind.turns.map(({ name }) => name)).size).toBe(ids.length)
    expect(tickedOf(kind, {})).toEqual(kind.turns.filter(({ isExtra }) => isExtra !== true))
    // What happens without any of them is said wherever there may be none.
    expect([kind.id, kind.without !== undefined]).toEqual([kind.id, kind.mayBeNone === true])
  }
})

// ---- What he does ----

type Film = { live: Live; tell: (now: Partial<Doing>) => void; play: (frames: number, see?: (parts: Part[]) => void) => Part[] }
/** Plays him as `clawd.tsx` does, with somebody looking. */
const film = (start: Partial<Doing> & { act: Act }, chosen: Chosen = {}, room = 0, isStill = false): Film => {
  let doing: Doing = { task: 'code', computer: 2, helpers: [], born: 9, ...start }
  const live = begin(doing, undefined, undefined, undefined, chosen)
  let i = 0
  const draw = (): Part[] => frame(live.scene, isStill ? 18 : timeOf(live), live.computer, live.shown, { helpers: live.helpers, room, most: live.most }, dropOf(live), idleOf(live), false, isStill ? stillOf(live) : betweenOf(live))

  return {
    live,
    tell: now => hear(live, (doing = { ...doing, ...now })),
    play: (frames, see) => {
      for (const end = i + frames; i < end; i++) {
        if (i % 3 === 0) tick(live, true, room)
        // He never falls asleep over it.
        if (live.scene === 'idle') live.since = Math.min(live.since, 100)
        deliver(live, room, isStill)
        move(live, room, isStill)
        see?.(draw())
      }
      return draw()
    },
  }
}
/** The idles he does one after the other. */
const idles = ({ live, play }: Film, many: number): string[] => {
  const did: string[] = []
  let was: Live['idle']
  for (let i = 0; i < 120_000 && did.length < many; i++) {
    // Nobody needs to see him wait.
    if (live.idle === undefined) live.untilIdle = Math.min(live.untilIdle, 1)
    play(3)
    if (live.idle !== undefined && live.idle !== was) did.push(IDLE.turns[live.idle.which]?.id ?? '')
    was = live.idle
  }
  return did
}

test('he passes the time with what is ticked, and with nothing else', () => {
  expect(idles(film({ act: 'idle' }, only(IDLE, 'coffee')), 5)).toEqual(Array.from({ length: 5 }, () => 'coffee'))
  const two = idles(film({ act: 'idle' }, only(IDLE, 'coffee', 'wave')), 8)
  two.slice(1).forEach((id, i) => expect([id === two[i], ['coffee', 'wave'].includes(id)]).toEqual([false, true]))
  const five = ['coffee', 'wave', 'tap', 'yawn', 'sway']
  const some = idles(film({ act: 'idle' }, only(IDLE, ...five)), 60)
  expect([...new Set(some)].sort()).toEqual([...five].sort())
  some.slice(2).forEach((id, i) => expect(some.slice(i, i + 2).includes(id)).toBe(false))
  // Not in the same order over and over.
  expect(new Set(Array.from({ length: 12 }, (_, i) => some.slice(i * 5, i * 5 + 5).join())).size > 1).toBe(true)
  // As it comes, never again within twelve others.
  const all = idles(film({ act: 'idle' }), 60)
  all.forEach((id, i) => expect(all.slice(Math.max(0, i - 12), i).includes(id)).toBe(false))
})
test('with none ticked he just stands there, and as soon as one is he does it', () => {
  const quiet = film({ act: 'idle' }, tickNone(IDLE, {}))
  quiet.live.untilIdle = 1
  const still = JSON.stringify(quiet.play(1))
  quiet.live.lids.next = 1e9
  quiet.play(600, parts => expect(JSON.stringify(parts)).toBe(still))
  quiet.live.chosen = only(IDLE, 'sit')
  quiet.play(4)
  expect(IDLE.turns[quiet.live.idle?.which ?? -1]?.id).toBe('sit')
})
test('what he is in the middle of goes on to its end when it is unticked', () => {
  const { live, play } = film({ act: 'idle' }, only(IDLE, 'coffee'))
  live.untilIdle = 0
  play(60)
  const which = live.idle?.which
  live.chosen = only(IDLE, 'wave')
  play(150)
  expect([IDLE.turns[which ?? -1]?.id, live.idle?.which, live.idle?.away]).toEqual(['coffee', which, undefined])
  play(60)
  expect(live.idle).toBe(undefined)
  live.untilIdle = 0
  play(3)
  expect(IDLE.turns[live.idle?.which ?? -1]?.id).toBe('wave')
})

test('he does a silly think only if it is ticked, also if it is unticked before he gets to it', () => {
  const at = (silly: number, chosen: Chosen): Film => film({ act: 'think', silly }, chosen)
  SILLIES.forEach((one, silly) => {
    const doesIt = at(silly, only(SILLY, one.id))
    doesIt.play(180)
    expect([one.id, doesIt.live.silly?.which]).toEqual([one.id, silly])
    const another = at(silly, flip(SILLY, one, {}))
    another.play(300)
    expect([one.id, another.live.silly]).toEqual([one.id, undefined])
  })
})
test('the working word has the one that goes with it, if that is ticked, and otherwise one that is', () => {
  const ids = (word: string | undefined, chosen: Chosen, act: Act = 'think'): string[] => [...new Set(Array.from({ length: 200 }, () => SILLIES[sillyFor(act, word, chosen) ?? -1]?.id ?? 'none'))].sort()
  expect(ids('Noodling', {})).toEqual(['tangle'])
  expect(ids('Noodling', only(SILLY, 'tangle', 'rain'))).toEqual(['tangle'])
  expect(ids('Noodling', only(SILLY, 'spin', 'rain'))).toEqual(['rain', 'spin'])
  expect(ids(undefined, only(SILLY, 'spin'))).toEqual(['spin'])
  expect([ids('Noodling', tickNone(SILLY, {})), ids(undefined, tickNone(SILLY, {}))]).toEqual([['none'], ['none']])
  // On his feet there is no desk for his forehead.
  expect(ids(undefined, only(SILLY, 'bonk'), 'ponder')).toEqual(['none'])
})

test('he turns up as is ticked, or is simply there', () => {
  for (const { id } of ARRIVALS) for (let i = 0; i < 20; i++) expect(ARRIVALS[nextArrival(id, only(ARRIVE, id)) ?? -1]?.id).toBe(id)
  const two = Array.from({ length: 200 }, () => ARRIVALS[nextArrival('climb', only(ARRIVE, 'climb', 'lift')) ?? -1]?.id)
  expect(new Set(two)).toEqual(new Set(['lift']))
  expect(nextArrival(undefined, tickNone(ARRIVE, {}))).toBe(undefined)
})

test('without his small celebration he only smiles, and gets on with things no later', () => {
  const how = (chosen: Chosen, isStill = false): { highest: number; colors: number; smiles: boolean; frames: number } => {
    const { live, tell, play } = film({ act: 'reply' }, chosen, 0, isStill)
    play(60)
    tell({ act: 'done' })
    let [highest, smiles, frames] = [0, false, 0]
    const colors = new Set<string>()
    for (let i = 0; i < 400 && live.scene !== 'idle'; i++) {
      const parts = play(1)
      if (live.scene !== 'done' || live.swap !== undefined) continue
      frames += 1
      const body = parts.find(([, , w, , color]) => w === 24 && color === CLAY)
      highest = Math.max(highest, 28 - (body?.[1] ?? 28))
      parts.forEach(([, , , , color]) => colors.add(color))
      smiles ||= parts.some(([, , w, h, color]) => color === '#1f1e1d' && w === 2 && h === 2)
    }
    return { highest, colors: colors.size, smiles, frames }
  }
  const [hops, smiles] = [how({}), how(tickNone(CHEER, {}))]
  expect([hops.highest >= 6, hops.colors > 3, hops.smiles]).toEqual([true, true, true])
  expect([smiles.highest, smiles.colors, smiles.smiles, smiles.frames]).toEqual([0, 2, true, hops.frames])
  // With motion turned down it is the same picture either way.
  expect(how(tickNone(CHEER, {}), true)).toEqual(how({}, true))
  // Called away he goes at once: there is nothing to land from.
  const quick = film({ act: 'idle' }, tickNone(CHEER, {}))
  Object.assign(quick.live, { scene: 'done', wanted: 'done', since: JUMP })
  expect(isMoving(quick.live)).toBe(false)
})

test('messages and letters go the way that is ticked, and without a mini to be seen a plane still can not fly', () => {
  const ways = (chosen: Chosen, room: number, to?: number): string[] => {
    const all: Mail[] = [{ id: 1, way: 'out' }]
    const { live, tell, play } = film({ act: 'code', helpers: [0, 1], mail: all }, chosen, room)
    play(45)
    return Array.from({ length: 4 }, (_, i) => {
      all.push({ id: 10 + i, way: 'out', ...(to !== undefined && { to }) })
      tell({ mail: [...all] })
      let way = ''
      play(170, () => (way ||= live.show?.way ?? ''))
      return way
    })
  }
  expect(ways({}, 2, 0).sort()).toEqual(['call', 'call', 'plane', 'plane'])
  expect(ways(only(MESSAGE, 'plane'), 2, 0)).toEqual(['plane', 'plane', 'plane', 'plane'])
  expect(ways(only(MESSAGE, 'call'), 2, 0)).toEqual(['call', 'call', 'call', 'call'])
  expect(ways(only(MESSAGE, 'plane'), 0, 0)).toEqual(['call', 'call', 'call', 'call'])
  expect(ways({}, 0).sort()).toEqual(['jelly', 'jelly', 'walk', 'walk'])
  for (const { id } of LETTER.turns) expect(ways(only(LETTER, id), 0)).toEqual([id, id, id, id])
})

// Arrivals, idles, silly thinks and computers have tests of their own that go through all there are. These go through the rest.
test('every celebration there is stays inside his space, and ends with him just standing there and smiling', () => {
  const standing = (cheer: number, t: number): string => JSON.stringify(frame('done', t, 0, undefined, undefined, 0, undefined, false, { cheer }))
  CHEER.turns.forEach(({ id, lasts }, cheer) => {
    for (let t = 0; t <= lasts; t += 1 / 3) {
      const parts = frame('done', t, 0, undefined, undefined, 0, undefined, false, { cheer })
      expect([id, t, parts.length < 600, parts.every(([x, y, w, h]) => x >= 0 && y >= 0 && x + w <= WIDTH && y + h <= HEIGHT)]).toEqual([id, t, true, true])
    }
    for (const t of [lasts, lasts + 1, 22]) expect([id, t, standing(cheer, t)]).toEqual([id, t, standing(-1, t)])
  })
})
test('every way a message or a letter can go plays to its end at every computer, inside his space, and then his work goes on', () => {
  const ways = [...MESSAGE.turns.map(({ id }) => ({ kind: MESSAGE as Kind, id, to: 0, way: 'out' as const })), ...LETTER.turns.flatMap(({ id }) => (['out', 'in'] as const).map(way => ({ kind: LETTER as Kind, id, to: undefined, way })))]
  for (const { kind, id, to, way } of ways) {
    for (let computer = 0; computer < COMPUTERS; computer++) {
      const { live, tell, play } = film({ act: 'code', computer, helpers: [0], mail: [{ id: 1, way: 'out' }] }, only(kind, id), 1)
      play(45)
      tell({ mail: [{ id: 1, way: 'out' }, { id: 2, way, ...(to !== undefined && { to }) }] })
      let went = ''
      play(200, parts => {
        went ||= live.show?.way ?? ''
        if (parts.length < 600 && parts.every(([x, y, w, h]) => x >= 0 && y >= 0 && x + w <= WIDTH + HELPER_WIDTH && y + h <= HEIGHT)) return
        expect([id, way, computer, live.show?.age]).toBe('inside')
      })
      expect([id, way, computer, went, live.show, live.planes, live.helpers[0]?.reads, live.scene]).toEqual([id, way, computer, id, undefined, [], undefined, 'code'])
    }
  }
})

// ---- Keeping it ----

/** What all sessions share, and how often each thing in it was written. */
class Store extends Map<string, unknown> {
  versions = new Map<string, number>()
  override set(key: string, value: unknown): this {
    this.versions.set(key, (this.versions.get(key) ?? 0) + 1)
    return super.set(key, value)
  }
}
const stored = (choices?: unknown): Store => {
  const store = new Store()
  if (choices !== undefined) store.set('choices', choices)

  return store
}
/** A minute goes by whenever anyone looks at the clock, so that no answer interrupts the one before. It is the same for all of them, as he remembers when he was last done. */
let at = 1_000_000
type Hook = ($: EngineInterface, e: object, next: (e: object) => unknown) => unknown
/** One session, with a store that others can write to in the meantime. */
const session = (store: Store) => {
  const hooks = new Map<string, Hook>()
  const held = new Map<string, { value: unknown; version: number }>()
  register(((event: string, ...rest: unknown[]) => void hooks.set(event, rest.at(-1) as Hook)) as unknown as On, {} as never)
  const is = { unread: false, unwritten: false }
  const meanwhile: (() => void)[] = []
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
    clock: { now: async () => (at += 60_000), after: () => ({ cancel: () => undefined }) },
    agent: { list: async () => [] },
    store: {
      get: async (key: string, { isVersioned }: { isVersioned?: true } = {}) => {
        if (is.unread) throw new Error('it could not be read')
        const [value, version] = [store.get(key), store.versions.get(key) ?? 0]
        if (isVersioned && key === 'choices') meanwhile.shift()?.()
        return isVersioned ? { value, version } : value
      },
      set: async (key: string, value: unknown, { ifVersion }: { ifVersion?: number } = {}) => {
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
    for (let i = 0; i < 300; i++) await Promise.resolve()
  }
  const call = async (event: string, e: object = {}): Promise<unknown> => {
    const done = await hooks.get(event)?.($, e, () => ({}))
    await rest()
    return done
  }
  let turns = 0

  return {
    is,
    held,
    meanwhile,
    crew: () => held.get('crew')?.value as Doing,
    start: () => call('session.start'),
    /** A response from its first thought to its end, and the computer he had for it. `meanwhile` is what happens while he is still on his feet, and `later` once he is at work. */
    answer: async (onHisFeet?: () => Promise<unknown>, later?: () => Promise<unknown>): Promise<number> => {
      await call('turn.start', { turnId: `t${++turns}`, text: '' })
      await onHisFeet?.()
      const step = hooks.get('turn.step')?.($, { turnId: `t${turns}` }, async function* () { yield { kind: 'text', index: 0, text: 'x' } } as never) as AsyncIterable<unknown>
      for await (const _ of step) await rest()
      const { computer } = (await rest(), held.get('crew')?.value) as Doing
      await later?.()
      expect((held.get('crew')?.value as Doing).computer).toBe(computer)
      await call('turn.complete', { turnId: `t${turns}`, reason: 'answer', answer: '' })
      return computer
    },
    pick: async (how: (now: Chosen) => Chosen): Promise<void> => {
      await choose($, how)
      await rest()
    },
    /** What his drawing is given. */
    given: async (): Promise<{ chosen?: Chosen; arrives?: number }> => {
      let props: object | undefined
      const find = (node: unknown): void => {
        if (Array.isArray(node)) return node.forEach(find)
        if (typeof node !== 'object' || node === null) return
        if ('module' in node && 'props' in node) props = node.props as object
        Object.values(node).forEach(find)
      }
      find(await call('ui.render', { surface: 'desktop', component: 'BesidePrompt', props: { floatColumns: 150, maxColumns: 12 } }))
      return props ?? {}
    },
  }
}
const place = (id: string): number => COMPUTER.turns.findIndex(one => one.id === id)

// What he knows by himself is there for as long as this file runs, so these come one after the other.
test('loaded afresh he goes on with what was ticked, though the store can not be read just then', async () => {
  const here = session(stored())
  // All that is left of the time before is what the engine holds.
  const only = { 'computer/*': false, 'computer/small': true }
  here.held.set('choices', { value: only, version: 3 })
  here.is.unread = true
  await here.start()
  expect((await here.given()).chosen).toEqual(only)
  expect(await here.answer()).toBe(place('small'))
})
test('whoever never picked anything has nothing kept, and his drawing is told nothing of it', async () => {
  const store = stored()
  const here = session(store)
  await here.start()
  const had = [await here.answer(), await here.answer(), await here.answer()]
  had.slice(1).forEach((computer, i) => expect(computer === had[i]).toBe(false))
  expect(['chosen' in (await here.given()), here.held.has('choices'), store.has('choices')]).toEqual([false, false, false])
})
test('rubbish in the store, or a store that fails, is as if nothing had been picked', async () => {
  for (const rubbish of ['x', 7, null, [true], { 'computer/laptop': 'no', x: {} }]) {
    const here = session(stored(rubbish))
    await here.start()
    expect([rubbish, (await here.given()).chosen, chosenHere()]).toEqual([rubbish, undefined, {}])
  }
  const here = session(stored({ 'computer/*': false, 'computer/laptop': true }))
  here.is.unread = true
  await here.start()
  await here.answer()
  expect((await here.given()).chosen).toBe(undefined)
})
test('only one computer is ticked and he has it for every answer, and one that is unticked he keeps until he is done at it', async () => {
  const store = stored()
  const here = session(store)
  await here.start()
  const small = turnOf(COMPUTER, 'small')
  // Told of it while he is still on his feet, he sits down at that one, and told of it at another he stays there for now.
  expect(await here.answer(() => here.pick(now => tickOnly(COMPUTER, small, now)))).toBe(place('small'))
  for (let i = 0; i < 3; i++) expect(await here.answer()).toBe(place('small'))
  await here.answer(undefined, () => here.pick(now => tickOnly(COMPUTER, turnOf(COMPUTER, 'giant'), now)))
  expect(await here.answer()).toBe(place('giant'))
  expect(store.get('choices')).toEqual({ 'computer/*': false, 'computer/giant': true })
  await here.pick(() => ({}))
  expect(store.get('choices')).toEqual({})
  const all = new Set<number>()
  for (let i = 0; i < 60; i++) all.add(await here.answer())
  expect(all.size).toBe(COMPUTERS)
})
test('picked in another session, it is there with the next message, even for the computer he gets then', async () => {
  const store = stored()
  const here = session(store)
  await here.start()
  store.set('choices', { 'computer/*': false, 'computer/big': true, 'idle/coffee': false })
  expect(await here.answer()).toBe(place('big'))
  expect((await here.given()).chosen).toEqual({ 'computer/*': false, 'computer/big': true, 'idle/coffee': false })
  store.set('choices', {})
  await here.answer()
  expect((await here.given()).chosen).toBe(undefined)
})
test('two sessions that tick different things at once lose neither, and what a newer version has stays', async () => {
  const store = stored({ 'idle/juggling': false, 'dance/waltz': true })
  const here = session(store)
  await here.start()
  // The other one gets in between this one's look at the store and its write, twice over.
  here.meanwhile.push(
    () => store.set('choices', { ...(store.get('choices') as Chosen), 'idle/wave': false }),
    () => store.set('choices', { ...(store.get('choices') as Chosen), 'done/*': false }),
  )
  await here.pick(now => flip(IDLE, turnOf(IDLE, 'coffee'), now))
  const both = { 'idle/juggling': false, 'dance/waltz': true, 'idle/wave': false, 'done/*': false, 'idle/coffee': false }
  expect([store.get('choices'), (await here.given()).chosen]).toEqual([both, both])
  // Only one of a kind here, while something else is unticked there.
  here.meanwhile.push(() => store.set('choices', { ...both, 'arrive/lift': false }))
  await here.pick(now => tickOnly(IDLE, turnOf(IDLE, 'yawn'), now))
  expect(store.get('choices')).toEqual({ 'dance/waltz': true, 'done/*': false, 'arrive/lift': false, 'idle/*': false, 'idle/yawn': true })
  await here.pick(() => ({}))
})
test('what can not be written counts here all the same, and is written with the next message once it can be', async () => {
  const store = stored()
  const here = session(store)
  await here.start()
  here.is.unwritten = true
  await here.pick(now => tickNone(IDLE, now))
  expect([(await here.given()).chosen, store.has('choices'), isTicked(IDLE, turnOf(IDLE, 'yawn'), chosenHere())]).toEqual([{ 'idle/*': false }, false, false])
  await here.answer()
  expect((await here.given()).chosen).toEqual({ 'idle/*': false })
  here.is.unwritten = false
  await here.answer()
  expect(store.get('choices')).toEqual({ 'idle/*': false })
  await here.pick(() => ({}))
})
