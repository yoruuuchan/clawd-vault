import type { EngineInterface, On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'

import type { Doing } from '../types'
import { companyFrom, companyNow, keepCompany, lookAtCompany } from './company'
import { begin, betweenOf, DUCK, dropOf, hear, isMoving, move, stillOf, tick, timeOf } from './motion'
import type { Live } from './motion'
import { paced, test } from './patient'
import { CLAY, INK, INSET, LEFT } from './pixels'
import { deliver } from './post'
import { register } from './register'
import { frame, HEIGHT, HELPER_WIDTH, MOST_HELPERS, WIDTH } from './scenes'
import type { Part } from './scenes'

// How many minis he may have beside him: how the others come and go, what his screen shows instead, and how it is kept.

const FIVE = [0, 1, 2, 3, 4]
const at = (now: Partial<Doing> = {}): Doing => ({ act: 'team', task: 'code', computer: 2, helpers: FIVE, born: 9, ...now })
/** One frame of him, the `i`th since something began, as `clawd.tsx` has it. */
const step = (live: Live, i: number, room = MOST_HELPERS, isStill = false): Part[] => {
  if (i % 3 === 0) tick(live)
  deliver(live, room, isStill)
  move(live, room, isStill)

  return frame(live.scene, isStill ? 18 : timeOf(live), live.computer, live.shown, { helpers: live.helpers, room, most: live.most }, dropOf(live), undefined, false, isStill ? stillOf(live) : betweenOf(live))
}
const play = (live: Live, frames: number, see: (parts: Part[]) => void = () => undefined): Part[] => {
  let parts: Part[] = []
  for (let i = 1; i <= frames; i++) see((parts = step(live, i)))
  return parts
}
/** The minis that are to be seen, by their numbers, and how far down behind the message box each of them is. */
const seen = (live: Live): number[] => live.helpers.filter(({ isHidden }) => isHidden !== true).map(({ id }) => id)
/** Where a mini's body is drawn. */
const bodies = (parts: readonly Part[]): number[] => parts.filter(([, , w, , color]) => w === 12 && color === CLAY).map(([x]) => x)
/** The ends of the bars on his screen: a piece of the color of each hat, at the left. */
const barsOf = (parts: readonly Part[]): number => {
  const left = MOST_HELPERS * HELPER_WIDTH + WIDTH - 36
  return parts.filter(([x, , , , color]) => x >= left && color === '#3a4742').length
}

test('told to have one, the others duck down from the outside in, soon and in small steps, and work on', () => {
  const live = begin(at())
  play(live, 30)
  live.most = 1
  const went: number[] = []
  const drops = new Map<number, number>()
  let took = 0
  play(live, 90, parts => {
    took += seen(live).length > 1 ? 1 : 0
    for (const { id, drop = 0, isHidden, leaving, cut } of live.helpers) {
      // Nobody hops or smiles, as they do when they are done.
      expect([leaving, cut]).toEqual([undefined, undefined])
      if (isHidden === true) {
        if (!went.includes(id)) went.push(id)
        continue
      }
      expect(drop - (drops.get(id) ?? 0) <= 5).toBe(true)
      drops.set(id, drop)
    }
    // Every bar is there all along.
    expect(barsOf(parts)).toBe(5)
    expect(parts.every(([x, y, w, h]) => x >= 0 && y >= 0 && x + w <= WIDTH + MOST_HELPERS * HELPER_WIDTH && y + h <= HEIGHT)).toBe(true)
  })
  expect(went).toEqual([4, 3, 2, 1])
  expect(seen(live)).toEqual([0])
  // Under a second for all four.
  expect(took < 30).toBe(true)
  expect(isMoving(live)).toBe(false)
  // They aren't lost: their work goes on, and they are back as soon as they may be.
  const { age } = live.helpers[4] ?? { age: 0 }
  play(live, 30)
  expect((live.helpers[4]?.age ?? 0) > age).toBe(true)
  live.most = MOST_HELPERS
  play(live, 90)
  expect(seen(live)).toEqual(FIVE)
})

test('with one, the next steps up when it is done, and only one that is done says goodbye', () => {
  const live = begin(at(), undefined, undefined, 1)
  expect(seen(live)).toEqual([0])
  play(live, 30)
  hear(live, at({ helpers: [1, 2, 3, 4] }))
  let most = 0
  let hasHopped = false
  play(live, 120, () => {
    most = Math.max(most, seen(live).length)
    hasHopped ||= live.helpers.some(({ id, leaving = 0, isHidden }) => id === 0 && leaving > 5 && isHidden !== true)
    expect(live.helpers.some(({ id, leaving }) => id !== 0 && leaving !== undefined)).toBe(false)
  })
  expect([most, hasHopped]).toEqual([1, true])
  expect(seen(live)).toEqual([1])
})

test('with none, there is nobody beside him and he looks at nobody, but his screen has a bar for each', () => {
  const live = begin(at(), undefined, undefined, 0)
  const his = MOST_HELPERS * HELPER_WIDTH + LEFT
  let isAside = false
  play(live, 240, parts => {
    expect(bodies(parts)).toEqual([])
    expect(barsOf(parts)).toBe(5)
    isAside ||= parts.some(([x, , w, h, color]) => color === INK && w === 2 && h === 4 && x === his + 19 - 3)
  })
  expect(isAside).toBe(false)
  // In a narrow window as well, where the faces of two of them would be on it otherwise.
  const bars = (most: number): number => step(begin(at(), undefined, undefined, most), 1, 0).filter(([, , , , color]) => color === '#3a4742').length
  expect([bars(0), bars(1), bars(MOST_HELPERS)]).toEqual([5, 5, 0])
})

test('changed again at any moment, nobody is left halfway', () => {
  for (let after = 1; after < DUCK * 4; after++) {
    const live = begin(at())
    play(live, 30)
    live.most = 0
    play(live, after)
    live.most = MOST_HELPERS
    const last = new Map<number, number>()
    play(live, 120, () => live.helpers.forEach(({ id, drop = 0, isHidden }) => {
      if (isHidden !== true && last.has(id)) expect(Math.abs(drop - (last.get(id) ?? 0)) <= 5).toBe(true)
      if (isHidden === true) last.delete(id)
      else last.set(id, drop)
    }))
    expect([after, seen(live), live.helpers.map(({ drop }) => drop)]).toEqual([after, FIVE, [0, 0, 0, 0, 0]])
    expect(isMoving(live)).toBe(false)
  }
})

test('one that finishes on its way down goes for good, and one that reads a message reads it first', () => {
  const live = begin(at())
  play(live, 30)
  live.most = 1
  play(live, 3)
  hear(live, at({ helpers: [0, 1, 2, 3] }))
  play(live, 60)
  expect([live.helpers.map(({ id }) => id), seen(live)]).toEqual([[0, 1, 2, 3], [0]])

  const busy = begin(at({ mail: [{ id: 3, way: 'out' }] }))
  play(busy, 30)
  hear(busy, at({ mail: [{ id: 3, way: 'out' }, { id: 4, way: 'out', to: 2 }] }))
  let isRead = false
  for (let i = 1; i < 200 && !isRead; i++) {
    step(busy, i)
    isRead = busy.helpers[2]?.reads !== undefined
  }
  busy.most = 0
  let isHeld = false
  for (let i = 1; i < 90; i++) {
    step(busy, i)
    const reader = busy.helpers[2]
    if (reader?.reads === undefined) continue
    isHeld = true
    expect(reader.isHidden).toBe(false)
  }
  expect([isRead, isHeld, seen(busy)]).toEqual([true, true, []])
})

test('a message to one that is not beside him is a call on his screen, and to the one that is, a plane may go', () => {
  // The two take turns, so each is tried twice.
  for (const [most, to] of [[0, 0], [0, 3], [1, 3], [1, 0]] as const) {
    const ways = [2, 3].map(before => {
      const mail = [{ id: before, way: 'out' as const }]
      const live = begin(at({ mail }), undefined, undefined, most)
      play(live, 30)
      hear(live, at({ mail: [...mail, { id: before + 1, way: 'out', to }] }))
      let way: string | undefined
      let hasFace = false
      const popped = new Set<number>()
      play(live, 200, parts => {
        way ??= live.show?.way
        seen(live).forEach(id => popped.add(id))
        // Its face is in the middle of his screen, on its own wall.
        hasFace ||= live.show?.way === 'call' && live.show.over === 1 && parts.some(([, , , , color]) => color === '#33443c')
      })
      expect([most, to, hasFace, [...popped]]).toEqual([most, to, way === 'call', most === 0 ? [] : [0]])
      // Then he goes on with his work.
      expect([live.show, live.planes, live.helpers.map(({ id }) => id)]).toEqual([undefined, [], FIVE])
      return way
    })
    expect([most, to, ways.sort()]).toEqual([most, to, most === 1 && to === 0 ? ['call', 'plane'] : ['call', 'call']])
  }
})

test('with motion turned down the others are simply not there', () => {
  const live = begin(at())
  step(live, 1, MOST_HELPERS, true)
  live.most = 1
  const parts = step(live, 2, MOST_HELPERS, true)
  expect([bodies(parts), seen(live)]).toEqual([[4 * HELPER_WIDTH + INSET + 1], [0]])
  live.most = MOST_HELPERS
  expect(bodies(step(live, 3, MOST_HELPERS, true))).toHaveLength(5)
})

// ---- Picking it, and keeping it ----

const wardrobe = (surface: 'desktop' | 'vscode') =>
  ({
    plugin: 'busy-clawd',
    component: 'Pane',
    requestId: 'wardrobe',
    props: { title: 'Clawd’s wardrobe', isFocused: false, bodyColumns: 67, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
    surface,
  }) as const
const beside = { plugin: 'busy-clawd', component: 'BesidePrompt', requestId: 'site:beside-prompt', props: { maxColumns: 12, floatRows: 14, floatColumns: 150, isWorking: false, view: {} }, surface: 'desktop' } as const

/** Stands in for Claude Code, with a store that can be out of order. */
const engine = (on: On, kept = new Map<string, unknown>()): { kept: Map<string, unknown>; is: { broken: boolean } } => {
  const is = { broken: false }
  mock.clock(on, { now: 1_000_000 })
  on('agent.list', () => ({ value: [] }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('store.get', (_, e) => ({ value: kept.get(e.key) }))
  on('store.set', (_, e) => {
    if (is.broken && e.key === 'company') throw new Error('its lock was never free')
    kept.set(e.key, e.value)
    return { value: undefined }
  })

  return { kept, is }
}

for (const surface of ['desktop', 'vscode'] as const) {
  test(`it is picked in his wardrobe, counts at once, and is kept (${surface})`, async ($, on) => {
    const { kept, is } = engine(on)
    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    await $.turn.start({ text: 'hi', turnId: 't1' })
    const him = paced(await $.ui.mount(beside))
    const minis = async (): Promise<number> => (await him.findAll({ type: 'Box', in: 'clawd-0' })).filter(({ props }) => props.backgroundColor === CLAY && Math.abs(Number(props.width) - 12 / (16 / 3)) < 0.01).length
    for (const id of ['a', 'b', 'c']) await $.turn.start({ text: '', turnId: id, agentId: id })
    await him.advance(3000)
    expect(await minis()).toBe(3)

    const ui = await $.ui.mount(wardrobe(surface))
    const chosen = async (): Promise<string[]> => (await ui.findAll({ type: 'Button' })).filter(({ key, props }) => key?.startsWith('company-') === true && /chosen|\(on\)/.test(String(props.label))).map(({ key }) => key ?? '')
    await ui.press({ key: 'side-animations' })
    expect(await chosen()).toEqual(['company-5'])
    await ui.press({ key: 'company-1' })
    await him.advance(2000)
    expect([await chosen(), await minis(), kept.get('company')]).toEqual([['company-1'], 1, 1])
    await ui.press({ key: 'company-0' })
    await him.advance(2000)
    expect([await chosen(), await minis(), kept.get('company')]).toEqual([['company-0'], 0, 0])

    // While it can't be written it still counts here, and it is written as soon as it can be.
    is.broken = true
    await ui.press({ key: 'company-5' })
    await him.advance(3000)
    expect([await chosen(), await minis(), kept.get('company')]).toEqual([['company-5'], 3, 0])
    is.broken = false
    await $.turn.start({ text: 'again', turnId: 't2' })
    await him.advance(100)
    expect([await chosen(), kept.get('company')]).toEqual([['company-5'], 5])

    // Another session may pick something else, which comes with the next message.
    kept.set('company', 1)
    await $.turn.start({ text: 'and again', turnId: 't3' })
    // Told of it a moment later, they are gone in half a second.
    await him.advance(100)
    await him.advance(700)
    expect([await chosen(), await minis()]).toEqual([['company-1'], 1])
    await ui.unmount()
    await him.unmount()
  })
}

test('whatever nonsense is kept, he has as many as fit', () => {
  for (const kept of [undefined, null, -1, 2, 5, 6, '1', [], {}, NaN, true]) expect(companyFrom(kept)).toBe(MOST_HELPERS)
  expect([companyFrom(0), companyFrom(1)]).toEqual([0, 1])
})

test('something picked while he looks at a slow store is not undone by what it says', async () => {
  const held = new Map<string, { value: unknown; version: number }>()
  const answers: (() => void)[] = []
  const hooks = new Map<string, ($: EngineInterface, e: object, next: () => unknown) => unknown>()
  register(((event: string, ...rest: unknown[]) => void hooks.set(event, rest.at(-1) as never)) as unknown as On, {} as never)
  const $ = {
    state: {
      get: async ({ key }: { key: string }) => held.get(key) ?? { value: undefined, version: 0 },
      set: async ({ key }: { key: string }, value: unknown) => {
        const version = (held.get(key)?.version ?? 0) + 1
        held.set(key, { value, version })
        return { isSet: true, version }
      },
    },
    clock: { now: async () => 1_000_000, after: () => ({ cancel: () => undefined }) },
    agent: { list: async () => [] },
    store: { get: (key: string) => new Promise(answer => answers.push(() => answer(key === 'company' ? 1 : undefined))), set: async () => undefined },
  } as unknown as EngineInterface
  void hooks.get('turn.start')?.($, { turnId: 't', text: '' }, () => ({}))
  const rest = async (): Promise<void> => {
    for (let i = 0; i < 200; i++) await Promise.resolve()
  }
  await rest()
  await keepCompany($, 0)
  answers.forEach(answer => answer())
  await rest()
  expect(held.get('company')?.value).toBe(0)
})

test('what was picked still counts after `/clear`, though the store cannot take it yet', async () => {
  const held = new Map<string, { value: unknown; version: number }>()
  const hooks = new Map<string, ($: EngineInterface, e: object, next: () => unknown) => unknown>()
  register(((event: string, ...rest: unknown[]) => void hooks.set(event, rest.at(-1) as never)) as unknown as On, {} as never)
  const $ = {
    state: {
      get: async ({ key }: { key: string }) => held.get(key) ?? { value: undefined, version: 0 },
      set: async ({ key }: { key: string }, value: unknown) => {
        const version = (held.get(key)?.version ?? 0) + 1
        held.set(key, { value, version })
        return { isSet: true, version }
      },
    },
    clock: { now: async () => 1_000_000, after: () => ({ cancel: () => undefined }) },
    agent: { list: async () => [] },
    store: { get: async () => undefined, set: async () => Promise.reject(new Error('its lock was never free')) },
  } as unknown as EngineInterface
  const rest = async (): Promise<void> => {
    for (let i = 0; i < 200; i++) await Promise.resolve()
  }
  await keepCompany($, 1)
  await rest()
  // What was held for the conversation goes with it.
  await hooks.get('session.load')?.($, { messages: [] }, () => (held.clear(), { id: 'new' }))
  await rest()
  expect(held.get('company')?.value).toBe(1)
})

test('what can not be written counts in the next conversation as well', async () => {
  const held = new Map<string, { value: unknown; version: number }>()
  const is = { broken: true }
  const kept: unknown[] = []
  const $ = {
    state: {
      get: async ({ key }: { key: string }) => held.get(key) ?? { value: undefined, version: 0 },
      set: async ({ key }: { key: string }, value: unknown) => {
        const version = (held.get(key)?.version ?? 0) + 1
        held.set(key, { value, version })
        return { isSet: true, version }
      },
    },
    store: {
      get: async () => kept.at(-1),
      set: async (_: string, value: unknown) => {
        if (is.broken) throw new Error('its lock was never free')
        kept.push(value)
      },
    },
  } as unknown as EngineInterface
  await keepCompany($, 0)
  // `/clear` forgets what was held for this conversation.
  held.clear()
  await lookAtCompany($).catch(() => undefined)
  expect([await companyNow($), kept]).toEqual([0, []])
  is.broken = false
  await lookAtCompany($)
  expect([await companyNow($), kept]).toEqual([0, [0]])
})

test('with five minis he is drawn whatever they all wear, however much there is to it', async ($, on) => {
  const look = { hat: 'ball', clothes: 'lab', accessory: 'glasses' }
  engine(on, new Map<string, unknown>([['outfit', { him: look, minis: [look, look, look, look, look] }]]))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.turn.start({ text: 'hi', turnId: 't1' })
  const him = paced(await $.ui.mount(beside))
  for (const id of ['a', 'b', 'c', 'd', 'e']) await $.turn.start({ text: '', turnId: id, agentId: id })
  await him.advance(4000)
  const boxes = await him.findAll({ type: 'Box', in: 'clawd-0' })
  expect(boxes.filter(({ props }) => props.backgroundColor === CLAY && Math.abs(Number(props.width) - 12 / (16 / 3)) < 0.01)).toHaveLength(5)
  expect(boxes.length > 500).toBe(true)
  await him.unmount()
})
