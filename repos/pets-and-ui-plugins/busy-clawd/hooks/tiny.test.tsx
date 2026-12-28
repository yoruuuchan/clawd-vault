import type { EngineInterface, On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'

import type { Doing, Everyone, Look } from '../types'
import { ACCESSORIES, CLOTHES, HATS } from './costumes'
import { CREWS } from './crews'
import { begin, betweenOf, DUCK, dropOf, hear, isMoving, move, stillOf, tick, timeOf } from './motion'
import type { Live } from './motion'
import { test } from './patient'
import { CLAY, INK, INSET, LEFT } from './pixels'
import { deliver } from './post'
import { register } from './register'
import { computerAt, COMPUTERS, frame, HEIGHT, HELPER_WIDTH, MOST_HELPERS, PER_COLUMN, PER_ROW, WIDTH } from './scenes'
import type { Part } from './scenes'
import type { Tiny } from './tiny'

// The agents of an agent: tiny ones on the laptop of its mini. How they look, how they come and go, and whose they are.

const at = (now: Partial<Doing> = {}): Doing => ({ act: 'team', task: 'code', computer: 2, helpers: [0], born: 9, ...now })
const of = (host: number, ...ids: number[]): { id: number; of: number }[] => ids.map(id => ({ id, of: host }))
const step = (live: Live, i: number, room = 2, isStill = false): Part[] => {
  if (i % 3 === 0) tick(live)
  deliver(live, room, isStill)
  move(live, room, isStill)

  return frame(live.scene, isStill ? 18 : timeOf(live), live.computer, live.shown, { helpers: live.helpers, room, most: live.most, tiny: live.tiny }, dropOf(live), undefined, false, isStill ? stillOf(live) : betweenOf(live))
}
const isInside = (parts: readonly Part[], width: number): boolean => parts.every(([x, y, w, h]) => x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= width && y + h <= HEIGHT)
const isSharp = (parts: readonly Part[]): boolean => parts.every(part => part.slice(0, 4).every(n => Number.isInteger(Number(n) * 2)))
/** Those that are up on a laptop, by number, whatever they are doing there. */
const seen = (live: Live): number[] => live.tiny.filter(({ seat, drop = 0, of }) => seat !== undefined && drop < 9 && live.helpers.some(({ id, isHidden }) => id === of && isHidden !== true)).map(({ id }) => id)
/** Plays him for a while. Nobody tiny ever jumps, or is anywhere but behind or on a laptop, and everyone has just one bar. */
const play = (live: Live, frames: number, room = 2, see: (parts: Part[]) => void = () => undefined): void => {
  const last = new Map<number, number>()
  for (let i = 1; i <= frames; i++) {
    const parts = step(live, i, room)
    const wrong: unknown[] = []
    if (!isInside(parts, WIDTH + room * HELPER_WIDTH) || !isSharp(parts)) wrong.push('outside or blurred')
    for (const { id, of, seat, drop = 0 } of live.tiny) {
      const [now, before] = [seat === undefined ? undefined : drop, last.get(id)]
      if (now !== undefined && i > 1 && Math.abs(now - (before ?? 9)) > 4) wrong.push(['jumps', id, before, now])
      if (now === undefined && before !== undefined && before < 8 && live.helpers.some(helper => helper.id === of && helper.isHidden !== true)) wrong.push(['is gone all at once', id])
      if (now === undefined) last.delete(id)
      else last.set(id, now)
    }
    for (const id of live.helpers.map(({ id }) => id)) if (live.tiny.filter(one => one.of === id && one.seat !== undefined).length > 2) wrong.push(['more than two with', id])
    if (wrong.length > 0) expect([i, wrong]).toEqual([i, []])
    see(parts)
  }
}
const barsOf = (parts: readonly Part[], room = 2): number => parts.filter(([x, , , , color]) => x >= room * HELPER_WIDTH + WIDTH - 42 && color === '#3a4742').length

// ---- How they look ----

/** What a mini is drawn with when somebody tiny is with it, and what that adds. */
const withTiny = (tiny: readonly Tiny[], wears?: Look): { parts: Part[]; added: Part[] } => {
  const draw = (tiny: readonly Tiny[]): Part[] => frame('idle', 0, 0, undefined, { helpers: [{ id: 0, age: 0, place: 0, ...(wears && { wears }) }], room: 1, tiny })
  const [parts, bare] = [draw(tiny), draw([])]
  let next = 0
  return { parts, added: parts.filter(part => JSON.stringify(part) !== JSON.stringify(bare[next]) || ++next < 0) }
}
const TWO: readonly Tiny[] = [{ id: 1, of: 0, age: 1, seat: 0 }, { id: 2, of: 0, age: 1, seat: 1 }]

test('each is a little Clawd with a hat of its own color, clear of the other, in its mini’s own space', () => {
  const { added } = withTiny(TWO)
  const bodies = added.filter(([, , w, h, color]) => w === 6 && h > 3 && color === CLAY)
  expect(bodies).toHaveLength(2)
  const [left = 0, right = 0] = bodies.map(([x]) => x)
  // A whole pixel between the arm of one and that of the other.
  expect(right - 0.5 - (left + 6.5)).toBe(1)
  expect(added.filter(([, , w, , color]) => w === 1 && color === INK)).toHaveLength(4)
  expect(new Set(added.filter(([, , w, h]) => w === 4 && h === 1).map(([, , , , color]) => color)).size).toBe(2)
  // They sit on the laptop's upper edge, with only their feet over it.
  for (const [, y, , h, color] of added) expect(y + h <= (color === CLAY ? 33.5 : 32)).toBe(true)
  expect(isInside(added, HELPER_WIDTH) && isSharp(added)).toBe(true)
})

test('nothing its mini may wear covers their faces', () => {
  const looks: Look[] = [...Object.keys(HATS).map(hat => ({ hat })), ...Object.keys(CLOTHES).map(clothes => ({ clothes })), ...Object.keys(ACCESSORIES).map(accessory => ({ accessory })), ...Object.values(CREWS).flatMap(({ minis }) => [...minis])]
  const covered = looks.filter(wears => {
    const { parts, added } = withTiny(TWO, wears)
    return added.some(eye => {
      if (eye[4] !== INK) return false
      const after = parts.slice(parts.findIndex(part => JSON.stringify(part) === JSON.stringify(eye)) + 1)
      return after.some(([x, y, w, h]) => x < eye[0] + eye[2] && x + w > eye[0] && y < eye[1] + eye[3] && y + h > eye[1])
    })
  })
  expect(covered).toEqual([])
})

test('with two on every laptop there is still little enough to draw, and every agent has its bar', () => {
  const helpers = [0, 1, 2, 3, 4]
  const everyone: Everyone = { him: CREWS.pirates?.him ?? {}, minis: CREWS.pirates?.minis ?? [{}, {}, {}, {}, {}] }
  for (let computer = 0; computer < COMPUTERS; computer++) {
    const live = begin(at({ computer, helpers, tiny: helpers.flatMap(id => of(id, 10 + id * 2, 11 + id * 2)) }), everyone)
    expect(seen(live)).toHaveLength(10)
    play(live, 90, MOST_HELPERS, parts => {
      expect([parts.length < 600, JSON.stringify(parts).length < 40_000]).toEqual([true, true])
      expect(barsOf(parts, MOST_HELPERS)).toBe(15)
    })
  }
})

test('a workflow’s sixteen all have their bar at every computer, inside the screen and clear of each other', () => {
  for (let computer = 0; computer < COMPUTERS; computer++) {
    const [left = 0, top = 0, wide = 0, high = 0] = computerAt(computer).place.glass
    for (let many = 1; many <= 16; many++) {
      const helpers = Array.from({ length: many }, (_, id) => ({ id, age: 50, place: id, isHidden: true }))
      const bars = frame('team', 0, computer, undefined, { helpers, room: 0, most: 0 }).filter(([, , , , color]) => color === '#3a4742')
      expect([computer, many, bars.length]).toEqual([computer, many, many])
      for (const [i, [x, y, w, h]] of bars.entries()) {
        const at = x - LEFT
        expect([computer, many, at > left && at + w < left + wide && y > top && y + h < top + high]).toEqual([computer, many, true])
        expect([computer, many, bars.every(([x2, y2, w2, h2], j) => i === j || x + w < x2 || x2 + w2 < x || y + h < y2 || y2 + h2 < y)]).toEqual([computer, many, true])
      }
    }
  }
})

// ---- How they come and go ----

test('they come up one after the other once their mini is there, two at a time, and the next as one leaves', () => {
  const live = begin(at({ helpers: [] }))
  play(live, 10)
  hear(live, at({ tiny: of(0, 1, 2, 3) }))
  let isEarly = false
  play(live, 60, 2, parts => {
    isEarly ||= seen(live).length > 0 && (live.helpers[0]?.drop ?? 1) !== 0
    if (live.helpers.length === 1) expect(barsOf(parts)).toBe(4)
  })
  expect([isEarly, seen(live), isMoving(live)]).toEqual([false, [1, 2], false])
  // One is done: it hops and goes, and the third has its place.
  hear(live, at({ tiny: of(0, 2, 3) }))
  let hopped = Infinity
  play(live, 75, 2, parts => {
    hopped = Math.min(hopped, ...parts.filter(([, , w, h, color]) => w === 6 && h > 3 && color === CLAY).map(([, y]) => y))
  })
  expect([seen(live).sort(), hopped < 25, live.tiny.length]).toEqual([[2, 3], true, 2])
  // One fails and one is stopped, and neither has anything to hop about.
  hear(live, at({ tiny: [], cut: [{ id: 2, how: 'failed' }, { id: 3, how: 'stopped' }] }))
  hopped = Infinity
  play(live, 60, 2, parts => {
    hopped = Math.min(hopped, ...parts.filter(([, , w, h, color]) => w === 6 && h > 3 && color === CLAY).map(([, y]) => y))
  })
  expect([live.tiny, hopped >= 27, isMoving(live)]).toEqual([[], true, false])
})

test('whenever its mini leaves before it, nothing breaks: it goes too, and comes up as a mini if it is still at work', () => {
  for (const cut of [undefined, 'failed', 'stopped'] as const) {
    for (let after = 0; after < 50; after += 1) {
      const live = begin(at({ helpers: [] }))
      play(live, 5)
      hear(live, at({ tiny: of(0, 1, 2) }))
      play(live, after)
      const age = live.tiny[0]?.age ?? 0
      hear(live, at({ helpers: [1, 2], tiny: [], ...(cut && { cut: [{ id: 0, how: cut }] }) }))
      play(live, 8, 2, parts => expect(barsOf(parts)).toBe(3))
      // They are off its laptop long before that shuts or goes down.
      expect([after, seen(live)]).toEqual([after, []])
      play(live, 150)
      expect([cut, after, live.tiny, live.helpers.map(({ id, isHidden }) => [id, isHidden])]).toEqual([cut, after, [], [[1, false], [2, false]]])
      // Its bar goes on from where it was.
      expect((live.helpers[0]?.age ?? 0) >= age).toBe(true)
    }
  }
  // Or both end at the same moment, as when it is stopped.
  const live = begin(at({ tiny: of(0, 1, 2) }))
  play(live, 30)
  hear(live, at({ helpers: [], tiny: [], cut: [{ id: 1, how: 'stopped' }, { id: 2, how: 'stopped' }, { id: 0, how: 'stopped' }] }))
  play(live, 120)
  expect([live.tiny, live.helpers]).toEqual([[], []])
})

test('they go up and down with their mini: dressed anew, out of sight, with less room or fewer about', () => {
  const live = begin(at({ helpers: [0, 5], tiny: [...of(0, 1), ...of(5, 6, 7)] }))
  play(live, 30)
  expect(seen(live)).toEqual([1, 6, 7])
  // Whatever it changes into, no hat or foot of theirs is left sticking out as it is down.
  live.wants = { him: {}, minis: [{ hat: 'crown' }, {}, {}, {}, {}] }
  let deepest: Part[] = []
  play(live, 60, 2, parts => {
    if (live.helpers[0]?.changing === DUCK) deepest = parts
  })
  expect(deepest.filter(([x]) => x >= HELPER_WIDTH && x < 2 * HELPER_WIDTH)).toEqual([])
  expect(live.helpers[0]?.wears).toEqual({ hat: 'crown' })
  live.most = 1
  play(live, 60)
  expect([seen(live), live.tiny.map(({ id }) => id)]).toEqual([[1], [1, 6, 7]])
  live.most = MOST_HELPERS
  play(live, 90)
  expect(seen(live).sort()).toEqual([1, 6, 7])
  play(live, 30, 0)
  expect(seen(live)).toEqual([])
  play(live, 90)
  expect(seen(live).sort()).toEqual([1, 6, 7])
})

test('a mini with company reads its messages, and one that is woken again gets its own back', () => {
  for (const before of [2, 3]) {
    const mail = [{ id: before, way: 'out' as const }]
    const live = begin(at({ mail, tiny: of(0, 1, 2) }))
    play(live, 30)
    hear(live, at({ mail: [...mail, { id: before + 1, way: 'out', to: 0 }], tiny: of(0, 1, 2) }))
    let isRead = false
    play(live, 200, 2, () => void (isRead ||= live.helpers[0]?.reads !== undefined))
    expect([before, isRead, seen(live)]).toEqual([before, true, [1, 2]])
  }
  for (let after = 1; after < 40; after++) {
    const live = begin(at({ tiny: of(0, 1) }))
    play(live, 30)
    hear(live, at())
    play(live, after)
    hear(live, at({ tiny: of(0, 1) }))
    play(live, 90)
    expect([after, seen(live), live.tiny.length]).toEqual([after, [1], 1])
  }
})

test('drawn anew they are all in their places, and with motion turned down they simply come and go', () => {
  const live = begin(at({ tiny: of(0, 1, 2, 3) }))
  expect([seen(live), isMoving(live)]).toEqual([[1, 2], false])
  // One whose mini isn't there, or not yet, breaks nothing.
  const lost = begin(at({ tiny: of(8, 1) }))
  play(lost, 30, 2, parts => expect(barsOf(parts)).toBe(2))
  expect(seen(lost)).toEqual([])
  const still = begin(at())
  step(still, 1, 2, true)
  hear(still, at({ tiny: of(0, 1, 2) }))
  step(still, 2, 2, true)
  expect(seen(still)).toEqual([1, 2])
  hear(still, at({ tiny: [] }))
  for (let i = 3; i < 60; i++) step(still, i, 2, true)
  expect(still.tiny).toEqual([])
})

// ---- Whose they are ----

type Hook = ($: EngineInterface, e: object, next: (e: object) => unknown) => unknown
type Listed = { id: string; status: string; name?: string; parentId?: string }
/** Who has which number. What he knows by himself is there for as long as this file runs, so every test has agents of its own. */
const names: string[] = []
/** His hooks with just enough of an engine around them. It keeps everything he is told. */
const engine = async () => {
  const hooks = new Map<string, Hook>()
  register(((event: string, ...rest: unknown[]) => void hooks.set(event, rest.at(-1) as Hook)) as unknown as On, {} as never)
  const held = new Map<string, { value: unknown; version: number }>()
  const told: Doing[] = []
  const is = { listed: [] as Listed[], broken: false }
  const $ = {
    state: {
      get: async ({ key }: { key: string }) => held.get(key) ?? { value: undefined, version: 0 },
      set: async ({ key }: { key: string }, value: unknown) => {
        if (key === 'crew') told.push(value as Doing)
        held.set(key, { value, version: (held.get(key)?.version ?? 0) + 1 })
        return { isSet: true, version: 1 }
      },
    },
    clock: { now: async () => 1_000_000, after: () => ({ cancel: () => undefined }) },
    agent: {
      list: async () => {
        if (is.broken) throw new Error('it could not be read')
        return is.listed
      },
    },
    store: { get: async () => undefined, set: async () => undefined },
  } as unknown as EngineInterface
  const rest = async (): Promise<void> => {
    for (let i = 0; i < 200; i++) await Promise.resolve()
  }
  const call = async (event: string, e: object = {}, beneath: () => unknown = () => ({})): Promise<void> => {
    await hooks.get(event)?.($, e, beneath)
    await rest()
  }

  await call('session.load', { door: 'clear' })
  const nameOf = (number: number): string => names[number] ?? `nobody ${number}`

  return {
    is,
    told,
    call,
    nameOf,
    /** An agent starts, as Claude Code does it: it is on the list by then, with the one that started it. */
    starts: async (id: string, parentId?: string): Promise<void> => {
      if (parentId !== undefined) await call('tool.call', { tool: 'Agent', tool_use_id: `for ${id}`, agentId: parentId })
      is.listed = [...is.listed.filter(one => one.id !== id), { id, status: 'running', ...(parentId !== undefined && { parentId }) }]
      if (!names.includes(id)) names.push(id)
      await call('turn.start', { turnId: id, agentId: id, text: '' })
    },
    ends: async (id: string, reason = 'answer'): Promise<void> => {
      is.listed = is.listed.map(one => (one.id === id ? { ...one, status: reason === 'answer' ? 'completed' : 'killed' } : one))
      await call('turn.complete', { turnId: id, agentId: id, reason, answer: '' })
    },
    /** Who is there, and who sits with whom. */
    now: (): [minis: string, tiny: string] => [(told.at(-1)?.helpers ?? []).map(nameOf).join(' '), (told.at(-1)?.tiny ?? []).map(({ id, of }) => `${nameOf(id)} with ${nameOf(of)}`).join(', ')],
    /** Whom the last message went to. */
    to: (): string => nameOf(told.at(-1)?.mail?.at(-1)?.to ?? -1),
  }
}

test('an agent of an agent sits with it from the first, and so does one of its own again', async () => {
  const { call, starts, ends, now, told, nameOf } = await engine()
  await call('turn.start', { turnId: 't', text: '' })
  await starts('a')
  await starts('b')
  expect(now()).toEqual(['a b', ''])
  await starts('a1', 'a')
  await starts('a2', 'a')
  await starts('b1', 'b')
  await starts('a1x', 'a1')
  expect(now()).toEqual(['a b', 'a1 with a, a2 with a, b1 with b, a1x with a'])
  // None of them was ever said to have a mini.
  expect(told.filter(({ helpers }) => helpers.some(id => nameOf(id).length > 1))).toEqual([])
  // They don't take the looks of the minis: the next one still has the third.
  await starts('c')
  expect([now()[0], told.at(-1)?.looks?.map(({ id, look }) => [nameOf(id), look])]).toEqual(['a b c', [['a', 0], ['b', 1], ['c', 2]]])
  await ends('a1x')
  await ends('a1')
  await ends('b1', 'aborted')
  expect([now(), told.at(-1)?.cut?.map(({ id, how }) => [nameOf(id), how])]).toEqual([['a b c', 'a2 with a'], [['b1', 'stopped']]])
  // It counts as at work, as every agent does.
  await call('turn.complete', { turnId: 't', reason: 'answer', answer: '' })
  for (const id of ['a', 'b', 'c']) await ends(id)
  expect([told.at(-1)?.act, now()]).toEqual(['team', ['a2', '']])
  await ends('a2')
  expect([told.at(-1)?.act, now()]).toEqual(['done', ['', '']])
})

test('if the one it sits with is done first it gets a mini of its own, or goes on up to the next', async () => {
  const { starts, ends, now, call } = await engine()
  await call('turn.start', { turnId: 't', text: '' })
  await starts('d')
  await starts('e', 'd')
  await starts('f', 'e')
  expect(now()).toEqual(['d', 'e with d, f with d'])
  await ends('e')
  expect(now()).toEqual(['d', 'f with d'])
  await starts('e', 'd')
  expect(now()).toEqual(['d', 'f with d, e with d'])
  await ends('d')
  expect(now()).toEqual(['f e', ''])
  // They keep those, even if the other is woken again, and one that is started now sits with the one that did.
  await starts('d')
  expect(now()).toEqual(['f e d', ''])
  await starts('g', 'f')
  expect(now()).toEqual(['f e d', 'g with f'])
  // One that is woken with nobody it comes from at work has a mini as well.
  for (const id of ['d', 'e', 'f', 'g']) await ends(id)
  await starts('g', 'f')
  expect(now()).toEqual(['g', ''])
  await ends('g')
})

test('after a reload, or a `/clear` that agents outlive, everyone is with whom they belong', async () => {
  const { is, call, now, starts } = await engine()
  names.push('h', 'i')
  is.listed = [{ id: 'h', status: 'waiting' }, { id: 'i', status: 'running', parentId: 'h' }, { id: 'over', status: 'completed', parentId: 'h' }]
  await call('session.start')
  expect(now()).toEqual(['h', 'i with h'])
  // And so is one it was only just about to start then, which nobody has heard of.
  names.push('j')
  is.listed = [...is.listed, { id: 'j', status: 'running', parentId: 'h' }]
  await call('turn.start', { turnId: 'j', agentId: 'j', text: '' })
  expect(now()).toEqual(['h', 'i with h, j with h'])
  await call('session.load', { door: 'clear' }, () => ({ id: 'new' }))
  expect(now()).toEqual(['h', 'i with h, j with h'])
  is.listed = []
  await call('session.load', { door: 'clear' }, () => ({ id: 'newer' }))
  expect(now()).toEqual(['', ''])
  await starts('k')
  expect(now()).toEqual(['k', ''])
})

test('when it can’t be looked up, or the list knows nothing of it, it has a mini as ever', async () => {
  const { is, call, starts, ends, now, told, nameOf } = await engine()
  await call('turn.start', { turnId: 't', text: '' })
  await starts('l')
  is.broken = true
  await starts('m', 'l')
  expect(now()).toEqual(['l m', ''])
  is.broken = false
  names.push('n')
  await call('turn.start', { turnId: 'n', agentId: 'n', text: '' })
  expect(now()).toEqual(['l m n', ''])
  // One that is over before he knows whose it was is not shown at all.
  names.push('o')
  is.listed = [...is.listed, { id: 'o', status: 'running', parentId: 'l' }]
  void call('turn.start', { turnId: 'o', agentId: 'o', text: '' })
  await call('turn.complete', { turnId: 'o', agentId: 'o', reason: 'answer', answer: '' })
  expect([now(), told.some(({ helpers, tiny = [] }) => [...helpers, ...tiny.map(({ id }) => id)].map(nameOf).includes('o'))]).toEqual([['l m n', ''], false])
  for (const id of ['l', 'm', 'n']) await ends(id)
  expect(now()).toEqual(['', ''])
})

test('a message to one of them goes to the mini it sits with', async () => {
  const { call, starts, ends, to } = await engine()
  await call('turn.start', { turnId: 't', text: '' })
  await starts('p')
  await starts('q', 'p')
  const send = (to: string): Promise<void> => call('session.send', { to, origin: { kind: 'model' } }, () => ({ isDelivered: true }))
  await send('q')
  expect(to()).toBe('p')
  await send('p')
  expect(to()).toBe('p')
  // Also when it has nothing to do just now. Once the other is done as well, a mini of its own comes for it.
  await ends('q')
  await send('q')
  expect(to()).toBe('p')
  await ends('p')
  await send('q')
  expect(to()).toBe('q')
})

test('with motion turned down one that is done just goes, and doesn’t hop', async ($, on) => {
  mock.clock(on, { now: 1_000_000 })
  on('agent.list', () => ({ value: [] }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  // He is only told of the tiny one here.
  let has = true
  on('state.set', { key: 'crew' }, (_, e, next) => {
    const value = e.value as Doing
    const [mini] = value.helpers
    return next({ ...e, value: { ...value, ...(has && mini !== undefined && { tiny: [{ id: 91, of: mini }] }) } } as never)
  })
  const ui = await $.ui.mount({ plugin: 'busy-clawd', component: 'BesidePrompt', requestId: 'site:beside-prompt', props: { maxColumns: 12, floatRows: 14, floatColumns: 150, isWorking: false, view: {} }, surface: 'desktop' })
  await ui.setMotionReduced(true)
  await $.turn.start({ text: 'hi', turnId: 't1' })
  await $.turn.start({ text: '', turnId: 'still-1', agentId: 'still-1' })
  await ui.advance(2000)
  /** How far up its body is, if it is there. */
  const top = async (): Promise<number | undefined> => {
    const one = (await ui.findAll({ type: 'Box', in: 'clawd-0' })).find(({ props }) => props.backgroundColor === '#d97757' && Math.abs(Number(props.width) - 6 / PER_COLUMN) < 0.02 && Math.abs(Number(props.height) - 5 / PER_ROW) < 0.01)
    return one && Math.round(Number(one.props.top) * PER_ROW * 2) / 2
  }
  const sits = await top()
  expect(sits).toBe(27)
  has = false
  await $.turn.start({ text: 'and then', turnId: 't2' })
  const seen = new Set<number | undefined>()
  for (let i = 0; i < 60; i++) {
    await ui.advance(33)
    seen.add(await top())
  }
  expect([...seen]).toEqual([sits, undefined])
  await ui.unmount()
})
