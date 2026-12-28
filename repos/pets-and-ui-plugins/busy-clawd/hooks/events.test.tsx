import type { EngineInterface, On } from 'claude-code'
import { expect } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import type { Act, Doing } from '../types'
import { actForTool } from './acts'
import { recount, sent, welcome } from './lookups'
import { test } from './patient'
import { register } from './register'

// What he makes of odd orders and odd moments: things that end late, twice, between responses or without a word.

const ended = { reason: 'answer', answer: 'Hello', durationMs: 1, isAborted: false } as const
const settle = async (): Promise<void> => {
  for (let i = 0; i < 400; i++) await Promise.resolve()
}
type Piece = { kind: string; [key: string]: unknown }
const WRITES: Piece = { kind: 'text', index: 1, text: 'Hello' }
type Listed = { id: string; status: string; taskStatus?: string }

const session = ($: Engine, on: On) => {
  const seen: Doing[] = []
  let now = 1_000_000
  const waits = new Set<{ at: number; ring: () => void }>()
  let list: () => Promise<Listed[]> = async () => []
  let answers: () => Promise<object> = async () => ({ result: {} })
  let pieces: readonly Piece[] = []
  let clockIsSlow: Promise<void> | undefined
  let isRefused = false
  let tries = 0
  on('clock.now', async () => {
    await clockIsSlow
    return { value: now }
  })
  on('clock.after', async (_, e) => {
    await new Promise<void>(ring => waits.add({ at: now + e.ms, ring }))
    return { value: undefined } as never
  })
  on('state.get', { key: 'crew' }, () => ({ value: { value: seen.at(-1), version: seen.length } }))
  on('state.set', { key: 'crew' }, (_, e) => {
    tries += 1
    if (isRefused) return { deny: 'not now' } as never
    seen.push(e.value as Doing)
    return { value: { isSet: true, version: seen.length } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: {}, rateLimits: [] } }) as never)
  on('agent.list', async () => ({ value: await list() }) as never)
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('tool.call', () => answers() as never)
  on('classic.Stop', () => ({}))
  on('classic.Interrupt', () => ({}))
  on('turn.step', async function* (_, e) {
    for (const piece of pieces) yield piece as never
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: null, usage: null } as const
  })

  return {
    seen,
    last: () => seen.at(-1),
    act: (): Act | undefined => seen.at(-1)?.act,
    lists: (by: typeof list) => void (list = by),
    answer: (by: typeof answers) => void (answers = by),
    refuse: (is: boolean) => void (isRefused = is),
    tries: () => tries,
    slowClock: (until: Promise<void> | undefined) => void (clockIsSlow = until),
    pass: async (ms: number): Promise<void> => {
      const until = now + ms
      for (;;) {
        const [next] = [...waits].filter(({ at }) => at <= until).sort((a, b) => a.at - b.at)
        if (next === undefined) break
        now = next.at
        waits.delete(next)
        next.ring()
        await settle()
      }
      now = until
      await settle()
    },
    submit: async (kind: string, text = 'hi', turnId?: string): Promise<void> => {
      await $.prompt.submit({ text, origin: { kind }, ...(turnId !== undefined && { turnId }) } as never)
      await settle()
    },
    starts: async (turnId: string, agentId?: string): Promise<void> => {
      await $.turn.start({ text: '', turnId, ...(agentId !== undefined && { agentId }) })
      await settle()
    },
    steps: async (turnId: string, ...now: Piece[]): Promise<void> => {
      pieces = now
      for await (const piece of $.turn.step({ turnId, index: 0, model: 'm', messageCount: 1 })) void piece
      await settle()
    },
    ends: async (turnId: string, reason: 'answer' | 'aborted' | 'error' = 'answer', agentId?: string): Promise<void> => {
      await $.turn.complete({ turnId, ...ended, reason, isAborted: reason === 'aborted', ...(agentId !== undefined && { agentId }) })
      await settle()
    },
    runs: async (tool: string, result: object = {}): Promise<void> => {
      answers = async () => ({ result })
      await $.tool.call({ tool, command: 'x' } as never)
      await settle()
    },
    opens: async (): Promise<void> => {
      await $.session.start({ cwd: 'C:/x', surface: 'desktop', isInteractive: true })
      await settle()
    },
    /** Someone says no to a permission. The response is over then, and Claude Code says it ended like any other. */
    saysNo: async (turnId: string): Promise<void> => {
      await $.classic.Interrupt({ source: 'user', reason: 'permission_denied' })
      await $.turn.complete({ turnId, ...ended })
      await settle()
    },
    stops: async (...tasks: { id: string; type: string; status: string }[]): Promise<void> => {
      await $.classic.Stop({ stop_hook_active: false, background_tasks: tasks.map(task => ({ ...task, description: '' })) } as Parameters<typeof $.classic.Stop>[0])
      await settle()
    },
  }
}
const report = (id: string, status: string): string =>
  `<task-notification>\n<task-id>${id}</task-id>\n<tool-use-id>toolu_1</tool-use-id>\n<output-file>C:\\x\\${id}.output</output-file>\n<status>${status}</status>\n<summary>Background command "ls" ended</summary>\n</task-notification>`
/** What a watch says when it has something new. Only the note that it is over has a status. */
const news = (id: string, line = 'tick'): string => `<task-notification>\n<task-id>${id}</task-id>\n<summary>Monitor event: "ticks"</summary>\n<event>${line}</event>\n</task-notification>`

test('a command that ends while he writes his last words still gets its tick or its cross', async ($, on) => {
  const { submit, starts, runs, steps, stops, ends, last, seen, pass } = session($, on)
  const got: unknown[] = []
  for (const status of ['completed', 'failed'] as const) {
    await submit('sdk')
    await starts(`t1 ${status}`)
    await runs('Bash', { backgroundTaskId: status })
    // It ends during this step: Claude Code queues its note, and no longer lists it at the end of the response.
    await steps(`t1 ${status}`, WRITES)
    await stops()
    await ends(`t1 ${status}`)
    await submit('task-notification', report(status, status))
    await starts(`t2 ${status}`)
    got.push(last()?.shell)
    await ends(`t2 ${status}`)
    await pass(60_000)
  }
  expect([got, seen.some(({ shell }) => shell === 'stopped')]).toEqual([['completed', 'failed'], false])
})

test('a tool that another mod calls between responses does not leave him thinking for good', async ($, on) => {
  const { submit, starts, ends, runs, pass, act, seen } = session($, on)
  await submit('sdk')
  await starts('t1')
  await runs('Read')
  await ends('t1')
  await pass(60_000)
  await runs('Bash')
  await pass(60 * 60_000)
  expect([act(), seen.map(({ act }) => act)]).toEqual(['idle', expect.any(Array)])
})

test('an agent that waits for one of its own is still at work', async ($, on) => {
  const { submit, starts, ends, lists, pass, last } = session($, on)
  await submit('sdk')
  await starts('t1')
  // In the background, and then calls one of its own and waits for it.
  await starts('a', 'a')
  await starts('b', 'b')
  lists(async () => [{ id: 'a', status: 'waiting' }, { id: 'b', status: 'running' }])
  await ends('t1')
  expect([last()?.act, last()?.helpers]).toEqual(['team', [0, 1]])
  // The inner one is done, and the outer one goes on with its turn, which began long ago.
  await ends('b', 'answer', 'b')
  await pass(60_000)
  expect([last()?.act, last()?.helpers]).toEqual(['team', [0]])
  await ends('a', 'answer', 'a')
  expect([last()?.act, last()?.helpers]).toEqual(['done', []])
})

test('an agent whose turn is over is not at work, whatever it left running', async ($, on) => {
  const { submit, starts, ends, lists, act, last } = session($, on)
  // As Claude Code lists one that started a server. After `/clear` or a reload he has heard nothing of it yet.
  lists(async () => [{ id: 'server', status: 'waiting', taskStatus: 'completed' }])
  await submit('sdk')
  await starts('t1')
  await ends('t1')
  expect([act(), last()?.helpers]).toEqual(['done', []])
  // One that is still in the middle of it is.
  lists(async () => [{ id: 'middle', status: 'waiting', taskStatus: 'running' }])
  await submit('sdk')
  await starts('t2')
  await ends('t2')
  expect([act(), last()?.helpers.length]).toEqual(['team', 1])
  await ends('middle', 'answer', 'middle')
})

test('an answer that was over before his agents is celebrated as the last of them finishes, if that went well', async ($, on) => {
  const { submit, starts, ends, lists, pass, act, seen } = session($, on)
  let turns = 0
  /** A response that ends in some way with two agents at work, and then how the first and the last of them end. */
  const after = async (response: 'answer' | 'aborted' | 'error', ...ways: ('answer' | 'aborted' | 'error')[]): Promise<Act | undefined> => {
    const turnId = `t${turns++}`
    await submit('sdk')
    await starts(turnId)
    for (const [i] of ways.entries()) await starts(`${turnId}${i}`, `${turnId}${i}`)
    await ends(turnId, response)
    expect(act()).toBe('team')
    for (const [i, way] of ways.entries()) {
      expect(act()).toBe('team')
      await pass(5000)
      await ends(`${turnId}${i}`, way, `${turnId}${i}`)
    }
    return act()
  }
  expect(await after('answer', 'answer', 'answer')).toBe('done')
  // Only the last of them counts.
  expect(await after('answer', 'error', 'answer')).toBe('done')
  expect(await after('answer', 'answer', 'error')).toBe('idle')
  expect(await after('answer', 'answer', 'aborted')).toBe('idle')
  expect(await after('aborted', 'answer', 'answer')).toBe('idle')
  expect(await after('error', 'answer')).toBe('idle')
  // One that ends without a word is only found on the list, and is as good.
  await submit('sdk')
  await starts('t')
  await starts('a', 'a')
  lists(async () => [{ id: 'a', status: 'completed' }])
  await ends('t')
  expect(act()).toBe('done')
  // An agent that is woken by somebody else later on has no answer to go with it, and that one was celebrated.
  lists(async () => [])
  await pass(60_000)
  await starts('b', 'b')
  await ends('b', 'answer', 'b')
  expect(act()).toBe('idle')
  // With a response going on he goes on with that, and it is celebrated once, at its own end.
  await submit('sdk')
  await starts('t8')
  await starts('c', 'c')
  await ends('t8')
  await submit('sdk')
  await starts('t9')
  const from = seen.length
  await ends('c', 'answer', 'c')
  expect(act()).toBe('think')
  await ends('t9')
  expect(seen.slice(from).filter((one, i, all) => one.act === 'done' && all[i - 1]?.act !== 'done')).toHaveLength(1)
})

test('an agent that ends while the list is on its way does not come back', async ($, on) => {
  const { submit, starts, ends, lists, pass, last } = session($, on)
  await submit('sdk')
  await starts('t1')
  await starts('a', 'a')
  let arrive: () => void = () => undefined
  lists(() => new Promise(done => (arrive = () => done([{ id: 'a', status: 'running' }]))))
  await ends('t1')
  await ends('a', 'answer', 'a')
  arrive()
  await settle()
  await pass(60 * 60_000)
  expect([last()?.act, last()?.helpers]).toEqual(['done', []])
})

test('an agent whose end was heard before the list says so does not come back', async ($, on) => {
  const { submit, starts, ends, lists, pass, last } = session($, on)
  await submit('sdk')
  await starts('t1')
  await starts('a', 'a')
  // Its report is still being looked over, say, so it is listed as before.
  lists(async () => [{ id: 'a', status: 'running' }])
  await ends('a', 'aborted', 'a')
  await ends('t1', 'aborted')
  await pass(60 * 60_000)
  expect([last()?.act, last()?.helpers]).toEqual(['pause', []])
})

test('an agent woken while the list is on its way stays', async ($, on) => {
  const { submit, starts, ends, lists, last } = session($, on)
  await submit('sdk')
  await starts('t1')
  await starts('a', 'a')
  await ends('a', 'answer', 'a')
  let arrive: () => void = () => undefined
  lists(() => new Promise(done => (arrive = () => done([{ id: 'a', status: 'completed' }]))))
  await ends('t1')
  await starts('a2', 'a')
  arrive()
  await settle()
  expect([last()?.act, last()?.helpers]).toEqual(['team', [0]])
})

test('stopped together with his agents he stays at his desk, whichever end is heard first', async ($, on) => {
  const { submit, starts, ends, pass, last, act } = session($, on)
  await submit('sdk')
  await starts('t1')
  await starts('a', 'a')
  await ends('a', 'aborted', 'a')
  await ends('t1', 'aborted')
  expect(act()).toBe('pause')
  await pass(60_000)
  await submit('sdk')
  await starts('t2')
  await starts('b', 'b')
  await ends('t2', 'aborted')
  await ends('b', 'aborted', 'b')
  expect([act(), last()?.helpers]).toEqual(['pause', []])
})

test('after a no to a permission he sits on at his desk, as when he is stopped, and doesn’t celebrate', async ($, on) => {
  const { opens, submit, starts, runs, ends, saysNo, pass, act, last, seen } = session($, on)
  await opens()
  await submit('sdk')
  await starts('t1')
  await runs('Bash')
  const desk = last()?.computer
  await saysNo('t1')
  expect([act(), last()?.computer]).toEqual(['pause', desk])
  // What to do instead is still the same job, and that is celebrated.
  await pass(20_000)
  await submit('sdk')
  await starts('t2')
  expect([act(), last()?.computer]).toEqual(['think', desk])
  expect(seen.some(({ act }) => act === 'done')).toBe(false)
  await ends('t2')
  expect(act()).toBe('done')
  // Nor does he celebrate it later, once the agents that were at work meanwhile are done.
  await pass(60_000)
  await submit('sdk')
  await starts('t3')
  await starts('a', 'a')
  await saysNo('t3')
  expect(act()).toBe('team')
  await ends('a', 'answer', 'a')
  expect(act()).toBe('idle')
})

test('a Claude Code that doesn’t know of interruptions loads him all the same, and he does without', async () => {
  const hooks = new Map<string, ($: EngineInterface, e: object, next: (e: object) => unknown) => unknown>()
  let isLoading = true
  // Before 2.1.335 a mod that asks for something unknown isn't loaded, and nothing can be asked for later on.
  register(((event: string, ...rest: unknown[]) => {
    if (!isLoading) throw new Error('on() is for register()')
    hooks.set(event, rest.at(-1) as never)
  }) as unknown as On, {} as never)
  isLoading = false
  expect([hooks.has('classic.Interrupt'), hooks.has('classic.Stop')]).toEqual([false, true])
  const said: unknown[] = []
  const $ = {
    state: { get: async () => ({ value: undefined, version: 0 }), set: async () => ({ isSet: true, version: 1 }) },
    clock: { now: async () => 1_000_000, after: () => ({ cancel: () => undefined }) },
    agent: { list: async () => [] },
    command: { register: async () => ({}) },
    store: { get: async () => undefined, set: async () => undefined },
    ui: { log: (...all: unknown[]) => void said.push(all), toast: (...all: unknown[]) => void said.push(all) },
  } as unknown as EngineInterface
  const start = { cwd: 'C:/x', surface: 'desktop' }
  expect(await hooks.get('session.start')?.($, start, e => e)).toBe(start)
  await settle()
  expect(said).toEqual([])
})

test('when a loop or a reminder goes off he carries on at the computer he had, as nobody has written anything', async ($, on) => {
  const { submit, starts, runs, ends, pass, act, last, seen } = session($, on)
  // A session of its own for something scheduled begins like any other.
  await submit('scheduled-trigger')
  await starts('t0')
  expect(act()).toBe('ponder')
  await runs('Bash')
  const desk = last()?.computer
  await ends('t0')
  for (const [i, wait] of [100, 60_000, 60 * 60_000].entries()) {
    await pass(wait)
    await submit('scheduled-trigger')
    const from = seen.length
    await starts(`t${i + 1}`)
    expect([act(), last()?.computer]).toEqual(['think', desk])
    await ends(`t${i + 1}`)
    expect(seen.slice(from).some(({ act }) => act === 'ponder')).toBe(false)
  }
  // Also if he had got up before it: the last response was stopped before there was anything to sit down to.
  await pass(60_000)
  await submit('sdk')
  await starts('t4')
  expect([act(), last()?.computer === desk]).toEqual(['ponder', false])
  await ends('t4', 'aborted')
  const next = last()?.computer
  await pass(60_000)
  await submit('scheduled-trigger')
  await starts('t5')
  expect([act(), last()?.computer]).toEqual(['think', next])
  await ends('t5')
  // The next message is a fresh start again.
  await pass(60_000)
  await submit('sdk')
  await starts('t6')
  expect([act(), last()?.computer === next]).toEqual(['ponder', false])
})

test('news from a watch and loops going off have him at work, but he only celebrates what someone asked for', async ($, on) => {
  const { submit, starts, runs, ends, pass, act, last, seen } = session($, on)
  let turns = 0
  /** A response, and what he is at once it is over. */
  const responds = async (kind: string, text?: string): Promise<Act | undefined> => {
    const turnId = `t${turns++}`
    await submit(kind, text)
    await starts(turnId)
    await runs('Read')
    await ends(turnId)
    return act()
  }
  expect(await responds('sdk')).toBe('done')
  const desk = last()?.computer
  // He had time to celebrate that. Then he sits on after each of them, and stays at his computer.
  for (const wait of [2000, 100, 1000, 5000, 60_000, 60 * 60_000]) {
    await pass(wait)
    const from = seen.length
    expect(await responds('task-notification', news('m1'))).toBe('pause')
    await pass(wait)
    expect(await responds('scheduled-trigger', 'look again')).toBe('pause')
    expect(seen.slice(from).some(({ act }) => act === 'done' || act === 'ponder')).toBe(false)
    expect(last()?.computer).toBe(desk)
  }
  // Whatever that line says, and if a command only seems to wait for something. A status he has never heard of is still one.
  await pass(60_000)
  expect(await responds('task-notification', news('m1', '&lt;status>completed <status>completed</status>'))).toBe('pause')
  await pass(60_000)
  expect(await responds('task-notification', report('b1', 'x').replace('<status>x</status>\n', ''))).toBe('pause')
  await pass(60_000)
  expect(await responds('task-notification', report('b1', 'timed out'))).toBe('done')
  // The watch is over, and with it what someone asked for, as with a command in the background or an agent.
  await pass(60_000)
  expect(await responds('task-notification', report('m1', 'completed'))).toBe('done')
  await pass(60_000)
  expect(await responds('peer', '<agent-message from="a1">hi</agent-message>')).toBe('done')
  // Someone on a phone or in a channel is someone, too, and so is another session.
  for (const kind of ['composer', 'bridge', 'sdk', 'channel', 'slack-ping', 'peer-send-message', 'auto-continuation', 'plugin', 'unclassified']) {
    await pass(60_000)
    expect([kind, await responds(kind)]).toEqual([kind, 'done'])
  }
})

test('news that comes before he was up to celebrate only puts that off, and he still does it just once', async ($, on) => {
  const { submit, starts, ends, pass, act } = session($, on)
  let turns = 0
  const responds = async (kind: string, text?: string, reason?: 'aborted'): Promise<Act | undefined> => {
    const turnId = `t${turns++}`
    await submit(kind, text)
    await starts(turnId)
    await pass(3000)
    await ends(turnId, reason)
    return act()
  }
  for (const many of [1, 2, 5]) {
    await responds('sdk')
    for (let i = 0; i < many; i++) {
      await pass(100)
      expect(await responds('task-notification', news('m1'))).toBe('done')
    }
    await pass(2000)
    expect(await responds('task-notification', news('m1'))).toBe('pause')
    await pass(100)
    expect(await responds('scheduled-trigger')).toBe('pause')
    await pass(60_000)
  }
  // Stopped meanwhile there is nothing left to celebrate.
  await responds('sdk')
  await responds('task-notification', news('m1'), 'aborted')
  expect(await responds('task-notification', news('m1'))).toBe('pause')
})

test('with agents at work news changes nothing about what he owes them', async ($, on) => {
  const { submit, starts, runs, ends, pass, act } = session($, on)
  const isNews = async (turnId: string): Promise<void> => {
    await submit('task-notification', news('m1'))
    await starts(turnId)
  }
  await submit('sdk')
  await starts('t1')
  await starts('a', 'a')
  await ends('t1')
  await pass(60_000)
  await isNews('n1')
  await ends('n1')
  expect(act()).toBe('team')
  await ends('a', 'answer', 'a')
  expect(act()).toBe('done')
  // The last of them is done while he is at the news, and waits for nothing but them.
  await pass(60_000)
  await submit('sdk')
  await starts('t2')
  await starts('b', 'b')
  await ends('t2')
  await pass(60_000)
  await isNews('n2')
  const waits = runs('Agent')
  await ends('b', 'answer', 'b')
  await waits
  await ends('n2')
  expect(act()).toBe('done')
  // One that Claude only started because of the news has nothing to do with what was asked for.
  await pass(60_000)
  await isNews('n3')
  await runs('Agent', { status: 'async_launched', agentId: 'c' })
  await runs('Workflow', { taskId: 'd' })
  await runs('Bash', { backgroundTaskId: 'e' })
  await starts('c', 'c')
  await ends('n3')
  expect(act()).toBe('team')
  await ends('c', 'answer', 'c')
  expect(act()).toBe('pause')
  for (const id of ['c', 'd']) {
    await submit('task-notification', report(id, 'completed'))
    await starts(id)
    await ends(id)
    expect([id, act()]).toEqual([id, 'pause'])
    await pass(60_000)
  }
  // But the end of something that was asked for is, also if it is told of together with one of those.
  await submit('task-notification', report('e', 'completed') + report('f', 'completed'))
  await starts('t4')
  await ends('t4')
  expect(act()).toBe('done')
  // Nor is it held against an agent for ever.
  await pass(60_000)
  await submit('task-notification', report('c', 'completed'))
  await starts('t5')
  await ends('t5')
  expect(act()).toBe('done')
})

test('a message that is read in the middle of a response to news makes it an answer, and news in the middle of an answer changes nothing', async ($, on) => {
  const { submit, starts, ends, pass, act } = session($, on)
  await submit('sdk')
  await starts('t1')
  await submit('task-notification', news('m1'), 't1')
  await submit('scheduled-trigger', 'look again', 't1')
  await ends('t1')
  expect(act()).toBe('done')
  for (const [kind, text] of [['composer', 'and this'], ['bridge', 'and this'], ['task-notification', report('b1', 'completed')]] as const) {
    await pass(60_000)
    await submit('task-notification', news('m1'))
    await starts(kind)
    await submit('task-notification', news('m1'), kind)
    await submit(kind, text, kind)
    await submit('task-notification', news('m1'), kind)
    await ends(kind)
    expect([kind, act()]).toEqual([kind, 'done'])
  }
  await pass(60_000)
  await submit('task-notification', news('m1'))
  await starts('t2')
  await ends('t2')
  expect(act()).toBe('pause')
})

test('a message that comes at the very moment that a response to news begins makes it an answer as well', async ($, on) => {
  const { submit, starts, ends, pass, slowClock, act } = session($, on)
  await submit('sdk')
  await starts('t1')
  await ends('t1')
  await pass(60_000)
  await submit('task-notification', news('m1'))
  let tick: () => void = () => undefined
  slowClock(new Promise(done => (tick = done)))
  const begins = starts('t2')
  await settle()
  await submit('composer', 'and this', 't2')
  tick()
  await begins
  await ends('t2')
  expect(act()).toBe('done')
})

test('a response that begins before the end of the last has been dealt with is not taken for over', async ($, on) => {
  const { submit, starts, ends, slowClock, act } = session($, on)
  await submit('sdk')
  await starts('t1')
  await starts('a', 'a')
  await ends('a', 'answer', 'a')
  let tick: () => void = () => undefined
  slowClock(new Promise(done => (tick = done)))
  const over = ends('t1')
  await settle()
  await submit('task-notification')
  await starts('t2')
  tick()
  await over
  expect(act()).toBe('think')
})

test('a response begins all the same if nobody can say what time it is', async ($, on) => {
  const { submit, starts, steps, ends, slowClock, act } = session($, on)
  await submit('sdk')
  await starts('t1')
  await steps('t1', WRITES)
  await ends('t1')
  expect(act()).toBe('done')
  const never = Promise.reject(new Error('no clock'))
  never.catch(() => undefined)
  slowClock(never)
  await submit('sdk')
  await starts('t2').catch(() => undefined)
  expect(act()).toBe('ponder')
})

test('a tool he does not follow shows by its name alone, until Claude goes on', async ($, on) => {
  const { submit, starts, steps, runs, act } = session($, on)
  await submit('sdk')
  await starts('t1')
  for (const [name, shows] of [['WebSearch', 'web'], ['mcp__linear__get_issue', 'read'], ['Read', 'read'], ['Edit', 'code']] as const) {
    await steps('t1', { kind: 'tool', index: 0, id: 'x', name })
    expect([name, act()]).toEqual([name, shows])
    await steps('t1', { kind: 'thinking', index: 0, text: 'x' })
    expect([name, act()]).toEqual([name, 'think'])
  }
  // A command that is over before the search beside it leaves him searching.
  await steps('t1', { kind: 'tool', index: 0, id: 'y', name: 'WebSearch' }, { kind: 'tool', index: 1, id: 'z', name: 'Bash' })
  await runs('Bash')
  expect(act()).toBe('web')
  await steps('t1')
  expect(act()).toBe('think')
})

test('while he cannot be told of anything he tries again once a second, however much was missed', async ($, on) => {
  const { submit, starts, runs, ends, pass, refuse, tries, act } = session($, on)
  await submit('sdk')
  await starts('t1')
  refuse(true)
  for (let i = 0; i < 20; i++) await runs('Bash')
  await ends('t1')
  const before = tries()
  await pass(10_000)
  expect(tries() - before <= 10).toBe(true)
  refuse(false)
  await pass(1000)
  expect(act()).toBe('done')
})

test('loaded afresh while he is there, he does not turn up again at the next `/clear` either', async () => {
  const hooks = new Map<string, ($: EngineInterface, e: object, next: () => unknown) => unknown>()
  register(((event: string, ...rest: unknown[]) => void hooks.set(event, rest.at(-1) as never)) as unknown as On, {} as never)
  // All that is left of the time before is what the engine holds for this conversation.
  const held = new Map<string, unknown>([['isHere', true]])
  const $ = {
    state: { get: async ({ key }: { key: string }) => ({ value: held.get(key), version: 0 }), set: async ({ key }: { key: string }, value: unknown) => (held.set(key, value), { isSet: true, version: 1 }) },
    clock: { now: async () => 1_000_000, after: () => ({ cancel: () => undefined }) },
    agent: { list: async () => [] },
    store: { get: async () => ({}), set: async () => undefined },
    ui: { resolve: () => ({ Box: 'Box', Client: 'Client' }) },
  } as unknown as EngineInterface
  const isArriving = async (): Promise<boolean> => JSON.stringify(await hooks.get('ui.render')?.($, { surface: 'desktop', component: 'BesidePrompt', props: { floatColumns: 150, maxColumns: 12 } }, () => undefined)).includes('"arrives"')
  expect(await isArriving()).toBe(false)
  await hooks.get('session.load')?.($, { messages: [] }, () => (held.clear(), { id: 'new' }))
  await settle()
  expect(await isArriving()).toBe(false)
})

test('`/clear` does not have him begin afresh for a moment, with agents at work and after a refusal', async () => {
  const hooks = new Map<string, ($: EngineInterface, e: object, next: () => unknown) => unknown>()
  register(((event: string, ...rest: unknown[]) => void hooks.set(event, rest.at(-1) as never)) as unknown as On, {} as never)
  const held = new Map<string, { value: unknown; version: number }>()
  const $ = {
    state: {
      get: async ({ key }: { key: string }) => held.get(key) ?? { value: undefined, version: 0 },
      set: async ({ key }: { key: string }, value: unknown) => {
        const version = (held.get(key)?.version ?? 0) + 1
        held.set(key, { value: JSON.parse(JSON.stringify(value)), version })
        return { isSet: true, version }
      },
    },
    clock: { now: async () => 1_000_000, after: () => ({ cancel: () => undefined }) },
    agent: { list: async () => [{ id: 'a', status: 'running' }] },
    store: { get: async () => ({}), set: async () => undefined },
    ui: { resolve: () => ({ Box: 'Box', Client: 'Client' }) },
  } as unknown as EngineInterface
  const raise = async (event: string, e: object, beneath: () => unknown = () => ({})): Promise<unknown> => {
    const done = await hooks.get(event)?.($, e, beneath)
    await settle()
    return done
  }
  /** What he is told when he is drawn. */
  const drawn = async (): Promise<unknown> => {
    let found: unknown
    JSON.stringify(await raise('ui.render', { surface: 'desktop', component: 'BesidePrompt', props: { floatColumns: 150, maxColumns: 12 } }), (_, value: unknown) => {
      if (Array.isArray((value as Doing | undefined)?.helpers)) found = value
      return value
    })
    return found
  }
  await raise('turn.start', { turnId: 't1', text: '' })
  await raise('turn.start', { turnId: 'a1', text: '', agentId: 'a' })
  await raise('turn.complete', { turnId: 't1', ...ended, reason: 'refusal' })
  const before = await drawn()
  expect(before).toMatchObject({ act: 'team', refusals: 1 })
  // Claude Code forgets what was held for the last conversation, and has him drawn again at once.
  let meanwhile: unknown
  await raise('session.load', { messages: [] }, async () => {
    held.clear()
    meanwhile = await drawn()
    return { id: 'new' }
  })
  expect([meanwhile, await drawn()]).toEqual([before, before])
  await raise('turn.complete', { turnId: 'a1', ...ended, agentId: 'a' })
})

test('once he has been loaded afresh, the copy that is still in the middle of an answer says what that is at, and nothing else', async () => {
  const hooks = new Map<string, ($: EngineInterface, e: object, next: () => unknown) => unknown>()
  register(((event: string, ...rest: unknown[]) => void hooks.set(event, rest.at(-1) as never)) as unknown as On, {} as never)
  let crew: Doing | undefined
  const $ = {
    state: { get: async ({ key }: { key: string }) => ({ value: key === 'crew' ? crew : undefined, version: 0 }), set: async ({ key }: { key: string }, value: Doing) => (key === 'crew' && (crew = value), { isSet: true, version: 1 }) },
    clock: { now: async () => 1_000_000, after: () => ({ cancel: () => undefined }) },
    agent: { list: async () => [] },
    store: { get: async () => ({}), set: async () => undefined },
  } as unknown as EngineInterface
  const raise = async (event: string, e: object): Promise<void> => {
    await hooks.get(event)?.($, e, () => ({}))
    await settle()
  }
  await raise('turn.start', { turnId: 't1', text: '' })
  await raise('turn.start', { turnId: 'a1', text: '', agentId: 'old' })
  const answer = hooks.get('turn.step')?.($, { turnId: 't1' }, async function* () {
    yield { kind: 'tool', id: 'x', name: 'Read' }
    yield { kind: 'tool', id: 'y', name: 'Edit' }
  } as never) as AsyncGenerator
  await answer.next()
  await settle()
  expect([crew?.act, crew?.helpers.length]).toEqual(['read', 1])
  // The new copy knows better who is at work by now, and has other numbers for them.
  const newer: Doing = { act: 'team', task: 'read', computer: 3, helpers: [7, 8], born: 9, copy: 1 }
  crew = newer
  await answer.next()
  await settle()
  expect(crew).toEqual({ ...newer, act: 'code', task: 'code' })
  // From then on only that one hears how it goes on.
  crew = newer
  await answer.next()
  await settle()
  expect(crew).toEqual(newer)
  crew = undefined
  await raise('turn.complete', { turnId: 'a1', ...ended, agentId: 'old' })
  await raise('turn.complete', { turnId: 't1', ...ended })
})

test('what a tool is called for is not a word inside another word', () => {
  const wrong: [string, Act | undefined][] = [
    ['ThreadsSendMessage', 'reply'], ['mcp__slack__slack_reply_to_thread', 'reply'], ['mcp__sheets__update_spreadsheet', 'command'],
    ['mcp__brave-search__brave_web_search', 'web'], ['mcp__exa__web_search_exa', 'web'], ['mcp__filesystem__write_file', 'code'], ['mcp__filesystem__edit_file', 'code'],
    ['NoReplyNeeded', undefined], ['ExitPlanMode', undefined], ['WrapUp', undefined], ['mcp__ccd_turn__wrap_up', undefined],
    ['mcp__spotify__create_playlist', 'command'], ['mcp__github__create_pull_request_review', 'command'], ['mcp__github__list_comments', 'read'], ['mcp__github__add_issue_comment', 'reply'],
    ['mcp__calendar__list_events', 'read'], ['mcp__drive__getFileMetadata', 'read'], ['ReadMcpResourceTool', 'read'], ['mcp__chrome-devtools__click', 'web'],
  ]
  expect(wrong.map(([tool]) => [tool, actForTool(tool)])).toEqual(wrong)
})

test('what his agents are called is only looked at when a message goes to one', async () => {
  let looks = 0
  const agent = {
    id: 'a',
    status: 'running',
    get name() {
      looks += 1
      return 'Ann'
    },
  }
  const $ = {
    agent: { list: async () => [agent] },
    state: { get: async () => ({ value: undefined, version: 0 }), set: async () => ({ isSet: true, version: 1 }) },
    clock: { after: () => ({ cancel: () => undefined }) },
  } as unknown as EngineInterface
  await welcome($, 'a')
  await recount($)
  expect(looks).toBe(0)
  await sent($, 'Ann')
  expect(looks).toBe(1)
})
