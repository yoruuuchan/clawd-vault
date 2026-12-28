import type { EngineInterface, On } from 'claude-code'
import { expect } from 'claude-code/testing'

import type { Doing, Spent } from '../types'
import { choose } from './choices'
import { test } from './patient'
import { register } from './register'
import { asItCame, tick, tickOnly } from './repertoire'
import type { Chosen } from './repertoire'
import { SPENT } from './spent'
import { spentNow } from './usage'

// When he runs out of usage, what he does then, and when he looks whether there is some again. His hooks are called one by
// one here, with a clock that can be set and a computer that can sleep.

type Hook = ($: EngineInterface, e: object, next: (e: object) => unknown) => unknown
type Window = { kind: string; percentUsed: number; resetsAt?: string }
const settle = async (): Promise<void> => {
  for (let i = 0; i < 300; i++) await Promise.resolve()
}
const [MINUTE, HOUR] = [60_000, 3_600_000]
const kept = new Map<string, { value: unknown; version: number }>()
const store = new Map<string, unknown>()
/** What the clock says, and how long the computer has been running: a timer goes by that. */
let clock = Date.parse('2026-12-27T14:00:00Z')
let runs = 0
let waits: { due: number; run: () => void }[] = []
let windows: Window[] | undefined = []
let asked = 0
const $ = {
  state: {
    get: async ({ key }: { key: string }) => kept.get(key) ?? { value: undefined, version: 0 },
    set: async ({ key }: { key: string }, value: unknown) => {
      const version = (kept.get(key)?.version ?? 0) + 1
      kept.set(key, { value, version })
      return { isSet: true, version }
    },
  },
  clock: {
    now: async () => clock,
    after: (ms: number, run: () => void) => {
      const wait = { due: runs + ms, run }
      waits.push(wait)
      return { cancel: () => void (waits = waits.filter(one => one !== wait)) }
    },
  },
  agent: { list: async () => [] },
  store: {
    get: async (key: string, { isVersioned }: { isVersioned?: boolean } = {}) => (isVersioned === true ? { value: store.get(key), version: 1 } : store.get(key)),
    set: async (key: string, value: unknown) => {
      store.set(key, value)
      return { isSet: true, version: 1 }
    },
  },
  session: {
    usage: async () => {
      asked += 1
      if (windows === undefined) throw new Error('no')
      return { rateLimits: windows }
    },
  },
} as unknown as EngineInterface
/** Time goes by, a timer at a time. Asleep the computer's clock goes on, but no timer does. */
const pass = async (ms: number): Promise<void> => {
  for (const end = runs + ms; ; ) {
    const next = waits.reduce<(typeof waits)[0] | undefined>((one, other) => (other.due <= end && (one === undefined || other.due < one.due) ? other : one), undefined)
    const to = next?.due ?? end
    clock += to - runs
    runs = to
    if (next === undefined) return settle()
    waits = waits.filter(one => one !== next)
    next.run()
    await settle()
  }
}
const sleeps = (ms: number): void => void (clock += ms)

const hooks = new Map<string, Hook>()
register(((event: string, ...rest: unknown[]) => void hooks.set(event, rest.at(-1) as Hook)) as unknown as On, {} as never)
const call = async (event: string, e: object, beneath: () => unknown = () => ({})): Promise<void> => {
  await hooks.get(event)?.($, e, beneath)
  await settle()
}
const crew = (): Doing | undefined => kept.get('crew')?.value as Doing | undefined
const act = (): string | undefined => crew()?.act
const his = (): Spent | undefined => crew()?.spent
const iso = (inMs: number): string => new Date(clock + inMs).toISOString()
/** Ticks something in the window, which is where the choices come from. */
const ticks = async (how: (now: Chosen) => Chosen): Promise<void> => {
  await choose($, how)
  await settle()
}
const [SLUMP, NIGHTCAP, BAR] = SPENT.turns as [(typeof SPENT.turns)[0], (typeof SPENT.turns)[0], (typeof SPENT.turns)[0]]
let turns = 0
const starts = async (origin = 'sdk'): Promise<string> => {
  const turnId = `t${++turns}`
  await call('prompt.submit', { text: 'hi', origin: { kind: origin } })
  await call('turn.start', { turnId, text: 'hi' })
  return turnId
}
const ends = (turnId: string, reason = 'answer'): Promise<void> => call('turn.complete', { turnId, reason, answer: '' })
/** A message that is turned away, before he has sat down to it or after that. */
const runsOut = async (isAtDesk = false): Promise<void> => {
  const id = await starts()
  if (isAtDesk) await call('tool.call', { tool: 'Bash', tool_use_id: `u${turns}` })
  await call('classic.StopFailure', { error: 'rate_limit' })
  await ends(id, 'error')
}
/** Everything as it is at the start of a session, with usage left. */
const afresh = async (): Promise<void> => {
  windows = []
  await ticks(now => asItCame(SPENT, now))
  kept.delete('company')
  await ends(await starts())
  await pass(MINUTE)
  waits = []
}
const FIVE = (inMs: number, percentUsed = 100): Window => ({ kind: 'five_hour', percentUsed, resetsAt: iso(inMs) })

test('he sleeps until the last of the windows that are full starts over, and lies where he was', async () => {
  await call('session.start', {})
  await afresh()
  const week = { kind: 'seven_day', percentUsed: 100, resetsAt: iso(30 * HOUR) }
  windows = [FIVE(2 * HOUR), week, { kind: 'other', percentUsed: 20, resetsAt: iso(90 * HOUR) }]
  const now = clock
  await runsOut(true)
  expect([act(), his()?.isAtDesk, his()?.until, his()?.from]).toEqual(['spent', true, now + 30 * HOUR, now])
  // On his feet it is the message box, and tried again it is still the same wait.
  await pass(HOUR)
  await runsOut(false)
  expect([act(), his()?.isAtDesk, his()?.until, his()?.from]).toEqual(['spent', false, now + 30 * HOUR, now])
  // Without a time there is no clock, and nothing to look at one for.
  await afresh()
  windows = [{ kind: 'five_hour', percentUsed: 100 }]
  await runsOut()
  expect([act(), his()?.until]).toEqual(['spent', undefined])
  asked = 0
  await pass(20 * HOUR)
  expect([act(), asked]).toEqual(['spent', 0])
})

test('he gets up when the time comes, after looking whether there really is some again, and not before', async () => {
  await afresh()
  windows = [FIVE(2 * HOUR)]
  await runsOut(true)
  asked = 0
  await pass(2 * HOUR - 1000)
  expect([act(), asked]).toEqual(['spent', 0])
  windows = [FIVE(5 * HOUR, 3)]
  await pass(1000)
  expect([act(), asked, his(), spentNow()]).toEqual(['idle', 1, undefined, undefined])
  await pass(HOUR)
  expect([act(), asked]).toEqual(['idle', 1])
})

test('if there still is none he goes on with the new time, and if it cannot be looked up he tries again', async () => {
  await afresh()
  windows = [FIVE(HOUR)]
  await runsOut(true)
  const first = his()?.until ?? 0
  windows = undefined
  await pass(HOUR)
  expect([act(), his()?.until]).toEqual(['spent', first])
  windows = [FIVE(4 * HOUR)]
  await pass(MINUTE)
  expect([act(), his()?.until, his()?.how, his()?.isAtDesk, his()?.from]).toEqual(['spent', clock + 4 * HOUR - MINUTE, his()?.how, true, clock])
  windows = [FIVE(9 * HOUR, 0)]
  await pass(4 * HOUR)
  expect(act()).toBe('idle')
})

test('a computer that slept, a clock that was set back and one that was set forward do not keep him asleep, or wake him too soon', async () => {
  // Asleep past the time: he is up within a minute of its waking.
  await afresh()
  windows = [FIVE(2 * HOUR)]
  await runsOut()
  await pass(HOUR / 2)
  sleeps(8 * HOUR)
  await pass(MINUTE)
  expect(act()).toBe('idle')
  // Set back by three hours, he still gets up after the two he had to wait, whatever is left of that window by the clock.
  await afresh()
  windows = [FIVE(2 * HOUR)]
  await runsOut()
  await pass(HOUR)
  sleeps(-3 * HOUR)
  await pass(HOUR - 2 * MINUTE)
  expect(act()).toBe('spent')
  await pass(3 * MINUTE)
  expect(act()).toBe('idle')
})

test('reloaded he sleeps on, with the same time, and gets up when that comes', async () => {
  await afresh()
  windows = [FIVE(2 * HOUR)]
  await runsOut(true)
  const was = his()
  // Loaded afresh nothing is left of what he knew but what the engine kept. The timers of the last one are gone.
  const left = kept.get('crew')
  await afresh()
  if (left !== undefined) kept.set('crew', left)
  windows = []
  await call('session.start', {})
  expect([act(), his()]).toEqual(['spent', was])
  await pass(MINUTE)
  expect(act()).toBe('spent')
  windows = [{ kind: 'five_hour', percentUsed: 0 }]
  await pass(2 * HOUR)
  expect(act()).toBe('idle')
})

test('a message that is stopped before anything comes of it leaves him to sleep on, and one that is answered does not', async () => {
  await afresh()
  windows = [FIVE(2 * HOUR)]
  await runsOut(true)
  const from = his()?.from
  await pass(MINUTE)
  const id = await starts()
  expect([act(), his()]).toEqual(['ponder', undefined])
  await ends(id, 'aborted')
  expect([act(), his()?.from]).toEqual(['spent', from])
  // Without any left to look at he would have been stopped like that any other time.
  await afresh()
  windows = [FIVE(2 * HOUR)]
  asked = 0
  await ends(await starts(), 'aborted')
  expect([act(), asked]).toEqual(['idle', 0])
})

test('a loop that goes off meanwhile neither wakes him nor sends him to his computer', async () => {
  await afresh()
  windows = [FIVE(2 * HOUR)]
  await runsOut()
  const before = crew()
  expect([before?.act, before?.spent?.isAtDesk]).toEqual(['spent', false])
  await pass(MINUTE)
  const id = await starts('scheduled-trigger')
  expect(crew()).toEqual(before)
  await call('classic.StopFailure', { error: 'rate_limit' })
  await ends(id, 'error')
  expect(crew()).toEqual(before)
  // A message still does.
  await starts()
  expect(act()).toBe('ponder')
})

test('turned away with the next message already waiting, he falls asleep even if that is stopped before anything comes of it', async () => {
  await afresh()
  windows = [FIVE(2 * HOUR)]
  const id = await starts()
  await call('classic.StopFailure', { error: 'rate_limit' })
  // It begins before he has had time to look.
  await hooks.get('turn.complete')?.($, { turnId: id, reason: 'error', answer: '' }, () => ({}))
  await call('turn.start', { turnId: 'next', text: 'hi' })
  expect(act()).toBe('ponder')
  await ends('next', 'aborted')
  expect(act()).toBe('spent')
})

test('sleep and nightcap take turns, also from one session to the next, and he goes to the bar only once that is ticked', async () => {
  const seen: (string | undefined)[] = []
  for (let i = 0; i < 12; i++) {
    await afresh()
    windows = [FIVE(HOUR)]
    await runsOut()
    seen.push(his()?.how)
    expect(store.get('spent')).toBe(his()?.how)
  }
  expect([new Set(seen).size, seen.every((how, i) => how !== seen[i + 1])]).toEqual([2, true])
  expect(seen.includes('bar')).toBe(false)
  await afresh()
  await ticks(now => tickOnly(SPENT, BAR, now))
  windows = [FIVE(HOUR)]
  await runsOut()
  expect(his()?.how).toBe('bar')
})

/** Draws him, which is when he hears of what is ticked now. */
const draws = async (): Promise<void> => {
  const nothing = (): null => null
  const own = Object.assign({}, $, { ui: { resolve: () => ({ Box: nothing, Client: nothing }) } })
  await hooks.get('ui.render')?.(own as never, { surface: 'desktop', component: 'BesidePrompt', props: { floatColumns: 150, floatRows: 14, maxColumns: 12 } }, () => ({}))
  await pass(1)
}
test('unticked while he is at it he does something else as soon as he is drawn again, and what is ticked besides does not disturb him', async () => {
  await afresh()
  windows = [FIVE(HOUR)]
  await runsOut(true)
  const was = his()
  const [mine, other] = was?.how === 'slump' ? [SLUMP, NIGHTCAP] : [NIGHTCAP, SLUMP]
  await draws()
  await ticks(now => tick(SPENT, BAR, now))
  await draws()
  expect(his()).toEqual(was)
  await ticks(now => tick(SPENT, BAR, now))
  await ticks(now => tick(SPENT, mine, now))
  await draws()
  // The same wait goes on, in the same place.
  expect([act(), his()]).toEqual(['spent', { ...was, how: other.id }])
  // Ticked again it takes its turn the next time, and he stays at what he is at.
  await ticks(now => tick(SPENT, mine, now))
  await draws()
  expect(his()?.how).toBe(other.id)
  // The last one that is ticked can't be unticked.
  await ticks(now => tick(SPENT, mine, now))
  await ticks(now => tick(SPENT, other, now))
  await draws()
  expect(his()?.how).toBe(other.id)
})

test('only this one: he is at it at once, whichever it is, and every time after that', async () => {
  for (const turn of [BAR, NIGHTCAP, SLUMP, BAR, SLUMP, NIGHTCAP]) {
    await afresh()
    windows = [FIVE(HOUR)]
    await runsOut(true)
    await ticks(now => tickOnly(SPENT, turn, now))
    await draws()
    expect([turn.id, act(), his()?.how, his()?.isAtDesk]).toEqual([turn.id, 'spent', turn.id, true])
    for (let i = 0; i < 3; i++) {
      await runsOut()
      expect([turn.id, i, his()?.how]).toEqual([turn.id, i, turn.id])
    }
    // As it came, he stays at it if it is one of those, and otherwise not.
    await ticks(now => asItCame(SPENT, now))
    await draws()
    expect([turn.id, his()?.how === turn.id]).toEqual([turn.id, turn !== BAR])
  }
})

test('with only the bar ticked, but no room for the two, he sleeps on his keyboard, and goes there once there is', async () => {
  await afresh()
  await ticks(now => tickOnly(SPENT, BAR, now))
  windows = [FIVE(HOUR)]
  await runsOut()
  expect(his()?.how).toBe('bar')
  // He may have only one beside him now, so nothing that is ticked will do.
  kept.set('company', { value: 1, version: 1 })
  await draws()
  expect(his()?.how).toBe('slump')
  await draws()
  expect(his()?.how).toBe('slump')
  kept.set('company', { value: 5, version: 2 })
  await draws()
  expect(his()?.how).toBe('bar')
})
