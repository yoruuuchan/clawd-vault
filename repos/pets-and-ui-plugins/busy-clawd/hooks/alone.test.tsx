import type { EngineInterface, On } from 'claude-code'
import { expect } from 'claude-code/testing'

import type { Doing, Stage } from '../types'
import { test } from './patient'
import { register } from './register'

// What the test kit has no way to bring about: his hooks are called one by one here.

type Hook = ($: EngineInterface, e: object, next: (e: object) => unknown) => unknown
const settle = async (): Promise<void> => {
  for (let i = 0; i < 300; i++) await Promise.resolve()
}
/** What the engine keeps for him, from one load of him to the next. */
const kept = new Map<string, { value: unknown; version: number }>()
let at = 1_000_000
let waits: { due: number; run: () => void }[] = []
let refuses = 0
let listed: { id: string; status: string }[] = []
/** How full his account's window of usage is, in percent, or that it can't be had. */
let used: number | undefined = 0
const $ = {
  state: {
    get: async ({ key }: { key: string }) => kept.get(key) ?? { value: undefined, version: 0 },
    set: async ({ key }: { key: string }, value: unknown, { ifVersion }: { ifVersion?: number } = {}) => {
      if (refuses > 0) {
        refuses -= 1
        throw new Error('the write did not get through')
      }
      const version = kept.get(key)?.version ?? 0
      if (ifVersion !== undefined && ifVersion !== version) return { isSet: false, version }
      kept.set(key, { value, version: version + 1 })
      return { isSet: true, version: version + 1 }
    },
  },
  clock: {
    now: async () => at,
    after: (ms: number, run: () => void) => {
      const wait = { due: at + ms, run }
      waits.push(wait)
      return { cancel: () => void (waits = waits.filter(one => one !== wait)) }
    },
  },
  agent: { list: async () => listed },
  store: { get: async () => undefined, set: async () => undefined },
  session: {
    usage: async () => {
      if (used === undefined) throw new Error('no')
      return { rateLimits: [{ kind: 'five_hour', percentUsed: used }] }
    },
  },
} as unknown as EngineInterface
const pass = async (ms: number): Promise<void> => {
  at += ms
  const due = waits.filter(wait => wait.due <= at)
  waits = waits.filter(wait => wait.due > at)
  due.forEach(({ run }) => run())
  await settle()
}
const hooksOf = (from: typeof register): Map<string, { matcher: unknown; hook: Hook }> => {
  const hooks = new Map<string, { matcher: unknown; hook: Hook }>()
  from(((event: string, ...rest: unknown[]) => void hooks.set(event, { matcher: rest.length > 1 ? rest[0] : undefined, hook: rest.at(-1) as Hook })) as unknown as On, {} as never)
  return hooks
}
const his = hooksOf(register)
const call = async (event: string, e: object, beneath: () => unknown = () => ({}), hooks = his): Promise<void> => {
  await hooks.get(event)?.hook($, e, beneath)
  await settle()
}
const crew = (): Doing | undefined => kept.get('crew')?.value as Doing | undefined
const stage = (): Stage | undefined => kept.get('stage')?.value as Stage | undefined
const ends = (turnId: string, reason = 'answer'): Promise<void> => call('turn.complete', { turnId, reason, answer: '' })

test('told by two windows at once that his drawing failed, he counts it once', async () => {
  await call('session.start', {})
  const e = { element: 'clawd-0', phase: 'render', reason: 'did not answer a render within 2000ms' }
  await Promise.all([call('ui.fault', e), call('ui.fault', e)])
  expect(stage()?.isOff).toBe(true)
  await pass(1600)
  expect(stage()).toEqual({ take: 1, isOff: false })
})

test('a last piece that arrives after a response was stopped does not set him writing', async () => {
  await call('turn.start', { turnId: 't1', text: '' })
  let push: (piece?: object) => void = () => undefined
  const pieces = async function* (): AsyncGenerator<object> {
    for (;;) {
      const piece = await new Promise<object | undefined>(done => (push = done))
      if (piece === undefined) return
      yield piece
    }
  }
  const step = (async () => {
    for await (const piece of his.get('turn.step')?.hook($, { turnId: 't1', index: 0 }, pieces) as AsyncIterable<object>) void piece
  })()
  await settle()
  push({ kind: 'text', index: 0, text: 'He' })
  await settle()
  await ends('t1', 'aborted')
  push({ kind: 'text', index: 0, text: 'llo' })
  await settle()
  push()
  await step
  await pass(60 * 60_000)
  expect(crew()?.act).toBe('pause')
})

test('one write that does not get through is made up for', async () => {
  await call('turn.start', { turnId: 't2', text: '' })
  refuses = 1
  await ends('t2')
  await pass(60 * 60_000)
  expect(crew()?.act).toBe('done')
})

test('he only listens to the few tools he has to follow, and leaves all others exactly as they are', () => {
  // `tool.run`'s notes: "As at `tool.call`, a hook that may match a tool, even one that only passes `next(e)` on, turns off
  // for that tool a web fetch's or web search's move to the background, a served call's live output", and so on.
  const matcher = his.get('tool.call')?.matcher as { tool: RegExp }
  const hears = (tool: string): boolean => matcher.tool.test(tool)
  expect(['Bash', 'PowerShell', 'TaskStop', 'Agent', 'Workflow', 'mcp__ccd_session_mgmt__send_message'].every(hears)).toBe(true)
  expect(['WebFetch', 'WebSearch', 'Read', 'Edit', 'Write', 'Skill', 'REPL', 'BashOutput', 'mcp__x__Bash', 'mcp__x__Agent', 'mcp__ccd_session_mgmt__send_message_2'].some(hears)).toBe(false)
  expect(his.has('tool.run') || his.has('tool.check')).toBe(false)
})

test('after `/clear` he starts over, with only the agents that are still on the list', async () => {
  await call('turn.start', { turnId: 't4', text: '' })
  for (const id of ['x', 'y']) await call('turn.start', { turnId: id, text: '', agentId: id })
  await ends('t4')
  expect([crew()?.act, crew()?.helpers.length]).toEqual(['team', 2])
  // Not when it is called off.
  await call('session.load', { door: 'clear' }, async () => ({ skip: 'on hold' }))
  expect([crew()?.act, crew()?.helpers.length]).toEqual(['team', 2])
  listed = [{ id: 'y', status: 'running' }]
  // What was kept for him goes with the last conversation.
  await call('session.load', { door: 'clear' }, async () => {
    kept.clear()
    return { id: 'new' }
  })
  expect([crew()?.act, crew()?.helpers.length]).toEqual(['team', 1])
  listed = []
  await call('session.load', { door: 'clear' }, async () => {
    kept.clear()
    return { id: 'newer' }
  })
  expect([crew()?.act, crew()?.helpers]).toEqual(['idle', []])
})

test('gone when the conversation is swapped, he is back at once in the next, and can fail and come back there as well', async () => {
  const fails = (element: string): Promise<void> => call('ui.fault', { element, phase: 'render', reason: 'did not answer a render within 2000ms' })
  await pass(10 * 60_000)
  const { take } = stage() ?? { take: 0 }
  await fails(`clawd-${take}`)
  expect(stage()?.isOff).toBe(true)
  await call('session.load', { door: 'clear' }, async () => {
    kept.clear()
    return { id: 'newest' }
  })
  expect(stage()?.isOff ?? false).toBe(false)
  await fails('clawd-0')
  expect(stage()?.isOff).toBe(true)
  await pass(5000)
  expect(stage()).toEqual({ take: 1, isOff: false })
})

test('out of usage he is still so after `/clear`, unless there is some again by then', async () => {
  const clears = (): Promise<void> =>
    call('session.load', { door: 'clear' }, async () => {
      kept.clear()
      return { id: 'next' }
    })
  const runsOut = async (): Promise<void> => {
    used = 100
    await call('turn.start', { turnId: 'u', text: '' })
    await call('classic.StopFailure', { error: 'rate_limit' })
    await ends('u', 'error')
    expect(crew()?.act).toBe('spent')
  }
  await runsOut()
  await clears()
  expect(crew()?.act).toBe('spent')
  // If there is no telling he keeps his nightcap on, and the next message takes it off as ever.
  used = undefined
  await clears()
  expect(crew()?.act).toBe('spent')
  await call('turn.start', { turnId: 'v', text: '' })
  expect(crew()?.act).toBe('ponder')
  await ends('v')
  await runsOut()
  used = 3
  await clears()
  expect(crew()?.act).toBe('idle')
  // Nobody asks as long as none has run out.
  used = 100
  await clears()
  expect(crew()?.act).toBe('idle')
})

test('he turns up once, whatever becomes of what the engine keeps for him, and not again after a reload', async () => {
  /** How he is to turn up if he is drawn afresh now. */
  const arrives = async (): Promise<unknown> => {
    let props: { arrives?: number } | undefined
    const drawn = { ui: { resolve: () => ({ Box: 'Box', Client: 'Client' }) } }
    const e = { surface: 'desktop', component: 'BesidePrompt', props: { maxColumns: 12, floatRows: 14, floatColumns: 150, isWorking: false, view: {} } }
    const find = (node: unknown): void => {
      if (Array.isArray(node)) return node.forEach(find)
      const { type, props: its, children } = Object(node) as { type?: unknown; props?: { props?: object; children?: unknown }; children?: unknown }
      if (type === 'Client') props = its?.props
      ;[children, its?.children].forEach(one => one !== undefined && find(one))
    }
    find(await his.get('ui.render')?.hook({ ...$, ...drawn } as unknown as EngineInterface, e, () => undefined))
    await settle()
    expect(props === undefined).toBe(false)
    return props?.arrives
  }
  const clears = (): Promise<void> =>
    call('session.load', { door: 'clear' }, async () => {
      kept.clear()
      return { id: 'next' }
    })
  // Cleared before he was ever drawn, he still has that to come.
  await clears()
  expect(typeof (await arrives())).toBe('number')
  await pass(3000)
  expect(await arrives()).toBe(undefined)
  await clears()
  expect([await arrives(), await arrives()]).toEqual([undefined, undefined])
  // Loaded again after that, he only has what is kept with the new conversation to go by.
  expect(kept.get('isHere')?.value).toBe(true)
})
