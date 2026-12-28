import type { EngineInterface, On } from 'claude-code'
import { expect } from 'claude-code/testing'

import type { Doing, Stage } from '../types'
import { test } from './patient'
import { register } from './register'

// Long random but plausible sessions, checked against what must hold whatever happens.
//
// What the stand-in engine promises is what the docs promise: a start is heard before its end, calls to `$` are answered in
// the order they were made, and nothing else. An agent at work may be listed as waiting, and mods use tools of their own. `MESSY` adds late answers, and calls to `$` that fail now and then.

type Hook = ($: EngineInterface, e: object, next: (e: object) => unknown) => unknown
const generator = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
/** One clock for all of them, since his hooks are the same ones from the first to the last. */
let at = 1_000_000
const settle = async (times = 300): Promise<void> => {
  for (let i = 0; i < times; i++) await Promise.resolve()
}
const TOOLS = ['Bash', 'PowerShell', 'Read', 'Edit', 'Write', 'WebSearch', 'WebFetch', 'Skill', 'SendMessage', 'TaskCreate', 'mcp__x__do', 'mcp__ccd_session_mgmt__send_message', 'AskUserQuestion', 'toString', 'constructor', '__proto__', '']
const REASONS = ['answer', 'answer', 'answer', 'aborted', 'error', 'refusal'] as const
const ERRORS = ['rate_limit', 'overloaded', 'server_error', 'unknown', 'billing_error']

const world = (random: () => number, isMessy: boolean, hasPicked: boolean) => {
  const hooks = new Map<string, Hook>()
  let follows: { tool: RegExp } | undefined
  register(((event: string, ...rest: unknown[]) => {
    hooks.set(event, rest.at(-1) as Hook)
    if (event === 'tool.call') follows = rest[0] as typeof follows
  }) as unknown as On, {} as never)
  const pick = <T,>(from: readonly T[]): T => from[Math.floor(random() * from.length)] as T
  const wrong: string[] = []
  const trace: string[] = []
  const kept = new Map<string, { value: unknown; version: number }>()
  let waits: { due: number; run: () => void }[] = []
  let most = 0
  let usage = 0
  const late = async (): Promise<void> => {
    if (isMessy) for (let i = Math.floor(random() * 12); i > 0; i--) await Promise.resolve()
  }
  const agents = new Map<string, string>()
  let isMended = false
  const maybeFails = (): void => {
    if (isMessy && !isMended && random() < 0.01) throw new Error('the host said no')
  }
  const $ = {
    state: {
      get: async ({ key }: { key: string }) => {
        await late()
        maybeFails()
        return kept.get(key) ?? { value: undefined, version: 0 }
      },
      set: async ({ key }: { key: string }, value: unknown, { ifVersion }: { ifVersion?: number } = {}) => {
        await late()
        maybeFails()
        const version = kept.get(key)?.version ?? 0
        if (ifVersion !== undefined && ifVersion !== version) return { isSet: false, version }
        kept.set(key, { value: JSON.parse(JSON.stringify(value)), version: version + 1 })
        return { isSet: true, version: version + 1 }
      },
    },
    clock: {
      now: async () => (await late(), at),
      after: (ms: number, run: () => void) => {
        const wait = { due: at + ms, run }
        waits.push(wait)
        most = Math.max(most, waits.length)
        return { cancel: () => void (waits = waits.filter(one => one !== wait)) }
      },
    },
    session: { usage: async () => (await late(), { rateLimits: [{ kind: 'five_hour', percentUsed: usage }] }) },
    agent: { list: async () => {
      const now = [...agents].map(([id, status]) => ({ id, status: status === 'running' && random() < 0.2 ? 'waiting' : status, name: `n-${id}` }))
      await late()
      maybeFails()
      return now
    } },
    store: { get: async (key: string) => (key === 'outfit' && hasPicked ? {} : undefined), set: async () => undefined },
    ui: { resolve: () => ({ Box: 'Box', Client: 'Client' }) },
  } as unknown as EngineInterface

  /** Raises an event, and checks that it is passed on once, unchanged, and that its answer or its failure is too. */
  const raise = async (event: string, e: object, beneath: () => unknown = () => ({}), failure?: Error): Promise<void> => {
    trace.push(`${event} ${JSON.stringify(e).slice(0, 120)}${failure === undefined ? '' : ' FAILS'}`)
    // One he doesn't follow never reaches him.
    if (event === 'tool.call' && follows?.tool.test((e as { tool: string }).tool) !== true) {
      await Promise.resolve(beneath()).catch(() => undefined)
      return settle()
    }
    let called = 0
    let given: unknown
    const as = JSON.stringify(e)
    try {
      const got = await hooks.get(event)?.($, Object.freeze(e), async passed => {
        called += 1
        if (passed !== e) wrong.push(`${event}: passed on something else`)
        given = await beneath()
        if (failure !== undefined) throw failure
        return given
      })
      if (failure !== undefined) wrong.push(`${event}: swallowed a failure`)
      if (got !== given) wrong.push(`${event}: answered ${JSON.stringify(got)} for ${JSON.stringify(given)}`)
    } catch (error) {
      if (error !== failure && !isMessy) wrong.push(`${event}: threw ${String(error)}`)
    }
    if (called !== 1 && !isMessy) wrong.push(`${event}: next called ${called} times`)
    if (JSON.stringify(e) !== as) wrong.push(`${event}: changed what it was given`)
    await settle()
  }

  return {
    $, raise, pick, random, agents, wrong, trace, hooks,
    crew: () => kept.get('crew')?.value as Doing | undefined,
    stage: () => kept.get('stage')?.value as Stage | undefined,
    mend: () => void (isMended = true),
    timers: () => waits.length,
    most: () => most,
    has: (percent: number) => void (usage = percent),
    pass: async (ms: number): Promise<void> => {
      const until = at + ms
      for (;;) {
        const [due] = waits.filter(wait => wait.due <= until).sort((a, b) => a.due - b.due)
        if (due === undefined) break
        at = due.due
        waits = waits.filter(wait => wait !== due)
        due.run()
        await settle()
      }
      at = until
      await settle()
    },
  }
}

const RESTING = ['idle', 'done', 'pause', 'lost', 'spent']
let ids = 0
/** One response of the main conversation, with everything that may go on meanwhile. */
const respond = async (now: ReturnType<typeof world>, shells: Set<string>, check: (when: string) => void): Promise<void> => {
  const { raise, pick, random, agents, hooks, $, wrong, trace } = now
  const turnId = `t${++ids}`
  const origin = pick(['sdk', 'sdk', 'composer', 'task-notification', 'peer', 'peer-send-message', 'scheduled-trigger'])
  if (random() < 0.9) await raise('prompt.submit', { text: pick(['hi', '<cross-session-message from="x">hi</cross-session-message>', '<agent-message from="y">x</agent-message>']), origin: { kind: origin } })
  // Agents may begin or end at the very moment that the response does.
  await Promise.all([raise('turn.start', { turnId, text: '' }), ...crowd(now)])
  check('begun')
  const steps = 1 + Math.floor(random() * 4)
  let isCut = false
  for (let index = 0; index < steps && !isCut; index++) {
    // The request, which may fail a few times first.
    let isOpen = true
    const pieces: object[] = [{ kind: 'engine', ref: 1 }, ...Array.from({ length: Math.floor(random() * 5) }, () => pick<object>([{ kind: 'thinking', index: 0, text: 'x' }, { kind: 'text', index: 1, text: 'x' }, { kind: 'tool', index: 2, id: 'x', name: pick(TOOLS) }, { kind: 'input', index: 2, json: '{' }, { kind: 'engine', ref: 2 }])), { kind: 'stop', reason: 'end_turn' }]
    const breaks = random() < 0.1
    const e = Object.freeze({ turnId, index, model: 'm', messageCount: 1 })
    const beneath = async function* (passed: object): AsyncGenerator<object> {
      if (passed !== e) wrong.push('turn.step: passed on something else')
      const fails = random() < 0.2 ? Math.floor(random() * 4) : 0
      for (let i = 0; i < fails; i++) {
        yield { kind: 'engine', ref: 0 }
        await raise('session.append', { door: 'notice', message: { name: 'api_error' } })
        await now.pass(pick([200, 700, 9000, 30_000]))
        check('failing')
      }
      for (const piece of pieces) {
        yield piece
        if (random() < 0.1) await now.pass(pick([100, 900]))
      }
      if (breaks) throw new Error('cut off')
      isOpen = false
    }
    trace.push(`turn.step ${index} ${JSON.stringify(pieces)}${breaks ? ' BREAKS' : ''}`)
    const got: object[] = []
    try {
      for await (const piece of hooks.get('turn.step')?.($, e, beneath) as AsyncIterable<object>) {
        got.push(piece)
        await settle(30)
        // Stopped by hand in the middle.
        if (random() < 0.02) {
          isCut = true
          break
        }
      }
      if (!isCut && !breaks && isOpen) wrong.push('turn.step: ended early')
    } catch (error) {
      if (!breaks) wrong.push(`turn.step: threw ${String(error)}`)
      isCut = true
    }
    const sent = got.filter(piece => (piece as { ref?: number }).ref !== 0)
    if (sent.some((piece, i) => piece !== pieces[i])) wrong.push('turn.step: changed a piece')
    await settle()
    check('stepped')
    if (isCut) break
    if (random() < 0.05) await raise('session.compact', { trigger: 'auto', messages: [] }, async () => (await now.pass(3000), check('compacting'), pick([{ messages: [] }, { skip: 'x' }])), random() < 0.2 ? new Error('no') : undefined)
    // Its tools, several at once.
    const calls = Array.from({ length: Math.floor(random() * 4) }, async (_, i) => {
      const tool = pick([...TOOLS, 'Agent', 'Agent', 'TaskStop', 'Workflow'])
      const id = `x${++ids}`
      await settle(i * 40)
      if (tool === 'Agent') {
        const isBehind = random() < 0.5
        const agentId = pick([`a${ids}`, `a${ids}`, [...agents.keys()].find(key => agents.get(key) !== 'running') ?? `a${ids}`])
        await raise('tool.call', { tool, tool_use_id: id }, async () => {
          await begins(now, agentId)
          if (!isBehind) await over(now, agentId)
          return { result: {} }
        }, random() < 0.05 ? new Error('no') : undefined)
      } else if (tool === 'SendMessage') {
        await raise('tool.call', { tool, tool_use_id: id }, async () => {
          const wakes = [...agents.keys()].find(key => agents.get(key) !== 'running')
          await raise('session.send', { to: wakes ?? 'other', text: 'x', origin: { kind: 'model' } }, async () => {
            if (wakes !== undefined && random() < 0.7) await begins(now, wakes)
            return random() < 0.8 ? { isDelivered: true } : { isDelivered: false, reason: 'no' }
          }, random() < 0.05 ? new Error('no') : undefined)
          return { result: {} }
        })
      } else if (tool === 'TaskStop') {
        const [shell] = [...shells]
        if (shell !== undefined) shells.delete(shell)
        await raise('tool.call', { tool, tool_use_id: id }, () => ({ result: { task_id: shell ?? 'none' } }))
      } else {
        const isBehind = (tool === 'Bash' || tool === 'PowerShell') && random() < 0.3
        const shell = `b${ids}`
        const answer = pick<object>([{ result: isBehind ? { backgroundTaskId: shell } : pick([{}, null, undefined, 'x', 3, []]) }, ...(isBehind ? [] : [{ deny: 'no' }, { isError: true, result: 'x' }])])
        await raise('tool.call', { tool, tool_use_id: id, ...(random() < 0.1 && !isBehind && { agentId: 'zz' }) }, async () => {
          await settle(Math.floor(random() * 200))
          return answer
        }, random() < 0.05 && !isBehind ? new Error('no') : undefined)
        if (isBehind) shells.add(shell)
      }
    })
    await Promise.all(calls)
    await settle()
    check('tools done')
    if (random() < 0.1) await now.pass(pick([1000, 60_000]))
    // Agents and commands that end meanwhile.
    for (const [id, status] of agents) if (status === 'running' && random() < 0.3) await over(now, id)
    // What someone else says meanwhile.
    if (random() < 0.2) await raise('prompt.submit', { text: pick(['hi', '<cross-session-message from="x">hi</cross-session-message>']), origin: { kind: pick(['sdk', 'peer', 'peer-send-message', 'composer']) }, turnId }, () => pick([{ text: 'x' }, { drop: 'no' }]))
    for (const id of [...shells]) if (random() < 0.2) {
      shells.delete(id)
      await raise('prompt.submit', { text: `<task-notification>\n<task-id>${id}</task-id>\n<status>${pick(['completed', 'failed', 'killed'])}</status>\n</task-notification>`, origin: { kind: 'task-notification' }, turnId })
    }
    check('between')
  }
  const reason = isCut ? 'aborted' : pick(REASONS)
  if (reason === 'error') {
    now.has(pick([10, 100]))
    await raise('classic.StopFailure', { error: pick(ERRORS) })
  } else if (reason === 'answer') await raise('classic.Stop', { background_tasks: [...[...shells].map(id => ({ id, type: 'shell', status: 'running' })), { id: 'q', type: 'subagent', status: 'running' }] })
  // Stopped by hand, a tool may still be busy, and says that it is over only later.
  let letGo: () => void = () => undefined
  const busy = reason === 'aborted' && random() < 0.5 ? raise('tool.call', { tool: pick(TOOLS), tool_use_id: `late${++ids}` }, async () => (await new Promise<void>(done => (letGo = done)), pick([{ result: {} }, { isError: true, result: 'x' }]))) : undefined
  await settle()
  await Promise.all([raise('turn.complete', { turnId, reason, answer: '' }, () => ({ text: '' })), ...crowd(now)])
  letGo()
  await busy
  await settle()
}
/** Some agents that begin or end all at once. */
const crowd = (now: ReturnType<typeof world>): Promise<void>[] =>
  now.random() < 0.6 ? [] : [...now.agents].filter(() => now.random() < 0.3).map(([id, status]) => (status === 'running' ? over(now, id) : begins(now, id)))
const begins = async ({ raise, agents }: ReturnType<typeof world>, id: string): Promise<void> => {
  if (agents.get(id) === 'running') return
  agents.set(id, 'running')
  await raise('turn.start', { turnId: `${id}-${++ids}`, text: '', agentId: id })
}
const over = async ({ raise, agents, pick }: ReturnType<typeof world>, id: string): Promise<void> => {
  if (agents.get(id) !== 'running') return
  const reason = pick(REASONS)
  agents.set(id, reason === 'answer' ? 'completed' : reason === 'aborted' ? 'killed' : 'failed')
  await raise('turn.complete', { turnId: `${id}`, agentId: id, reason, answer: '' }, () => ({ text: '' }))
}

for (const isMessy of [false, true]) {
  test(`${isMessy ? 'messy' : 'orderly'} sessions, long and random, always come to rest`, async () => {
    const seen = new Set<string>()
    for (let seed = 1; seed <= 40; seed++) {
      const hasPicked = seed % 2 === 0
      const now = world(generator(seed + (isMessy ? 1000 : 0)), isMessy, hasPicked)
      const { raise, pick, random, agents, wrong, trace } = now
      const shells = new Set<string>()
      const fail = (what: string): void => {
        throw new Error(`seed ${seed}: ${what}\n${JSON.stringify({ ...now.crew(), cut: undefined, mail: undefined })}\nagents ${JSON.stringify([...agents])} shells ${[...shells].join()}\n${trace.slice(-25).join('\n')}`)
      }
      let looks = new Map<number, number>()
      const known = new Set<number>()
      const working = (): number => [...agents.values()].filter(status => status === 'running').length
      const check = (when: string): void => {
        const crew = now.crew()
        if (crew === undefined) return
        seen.add(crew.act)
        if (wrong.length > 0) fail(wrong.join('; '))
        if (isMessy) return
        if (RESTING.includes(crew.act) && crew.act !== 'spent') fail(`rests in the middle of a response (${when})`)
        if (crew.helpers.length !== working()) fail(`${crew.helpers.length} helpers for ${working()} agents (${when})`)
        if (new Set(crew.helpers).size !== crew.helpers.length) fail('two helpers with one number')
        // Everyone at work goes by one of the five looks, and by the same one all along. Among five, nobody new comes in another's.
        const named = new Map(crew.helpers.map(id => [id, crew.looks?.find(one => one.id === id)?.look ?? -1]))
        named.forEach((look, id) => {
          if (!Number.isInteger(look) || look < 0 || look > 4) fail(`no look for ${id} (${when})`)
          if (looks.has(id) && looks.get(id) !== look) fail(`${id} goes by another look (${when})`)
          if (named.size <= 5 && !known.has(id) && [...named].some(([other, its]) => other !== id && its === look)) fail(`${id} comes in the look of another (${when})`)
        })
        looks = named
        crew.helpers.forEach(id => known.add(id))
      }
      for (let turn = 0; turn < 25; turn++) {
        await respond(now, shells, check)
        const crew = now.crew()
        if (crew !== undefined) seen.add(crew.act)
        if (wrong.length > 0) fail(wrong.join('; '))
        if (!isMessy && crew !== undefined) {
          if (working() > 0 && crew.act !== 'team') fail('does not watch them')
          if (working() === 0 && !RESTING.includes(crew.act)) fail('works on after the end')
          if ((crew.shell === 'running') !== (shells.size > 0)) fail('the little terminal is wrong')
        }
        // Between two responses.
        if (random() < 0.2) await raise('session.compact', { trigger: 'manual', messages: [] }, async () => (await settle(), seen.add(now.crew()?.act ?? 'idle'), pick([{ messages: [] }, { skip: 'x' }])), random() < 0.2 ? new Error('no') : undefined)
        if (random() < 0.3) await now.pass(pick([500, 5000, 60_000, 600_000]))
        // Another mod's own use of a tool.
        if (random() < 0.2) await raise('tool.call', { tool: pick([...TOOLS, 'Agent']), tool_use_id: `mod${++ids}` })
        if (random() < 0.2) await raise('ui.fault', { element: `clawd-${now.stage()?.take ?? 0}` })
        for (const [id, status] of agents) if (status === 'running' && random() < 0.5) await over(now, id)
      }
      for (const [id] of agents) await over(now, id)
      for (const id of [...shells]) {
        shells.delete(id)
        await raise('prompt.submit', { text: `<task-notification><task-id>${id}</task-id><status>completed</status></task-notification>`, origin: { kind: 'task-notification' } })
      }
      await now.pass(600_000)
      if (isMessy) {
        // One more, with nothing going wrong any more, puts everything right.
        now.mend()
        await raise('prompt.submit', { text: 'hi', origin: { kind: 'sdk' } })
        await raise('turn.start', { turnId: 'last', text: '' })
        await raise('turn.complete', { turnId: 'last', reason: 'answer', answer: '' })
        await now.pass(600_000)
      }
      const crew = now.crew()
      if (wrong.length > 0) fail(wrong.join('; '))
      if (crew === undefined || !RESTING.includes(crew.act) || crew.helpers.length > 0 || crew.shell === 'running') fail('never comes to rest')
      if (now.stage()?.isOff === true) fail('stays away')
      // Whoever never picked anything to wear has one for the season, and that is all.
      if (now.timers() !== (hasPicked ? 0 : 1) || now.most() > 12) fail(`timers: ${now.timers()} left, ${now.most()} at once`)
      if (JSON.stringify(crew).length > 3000) fail('grows')
    }
    expect([...seen].sort()).toEqual(['code', 'command', 'compact', 'done', 'idle', 'lost', 'pause', 'ponder', 'read', 'reply', 'spent', 'stuck', 'team', 'think', 'web'])
  })
}
