import { expect } from 'claude-code/testing'

import type { Act } from '../types'
import { actOf, AT_FIRST, doingOf, hear, isTimeAsked, waitsOf } from './mind'
import type { Given, Mind } from './mind'
import type { News } from './news'
import { test } from './patient'
import type { Listed } from './team'

// What he makes of whatever happens, by itself: nothing here is drawn, and there is no engine and no clock.

/** No chance: always the first that is possible, and nothing silly. */
const GIVEN: Given = { chosen: {}, random: () => 0.5 }
const after = (...all: (News | News['is'])[]): Mind => from(AT_FIRST, ...all)
const from = (mind: Mind, ...all: (News | News['is'])[]): Mind => all.reduce((now, news) => hear(now, typeof news === 'string' ? ({ is: news } as News) : news, GIVEN), mind)
const asked = (by: 'person' | 'session' | 'agent' | 'schedule' | 'note' = 'person', more: { over?: readonly string[]; isOngoing?: boolean; isMeanwhile?: boolean } = {}): News => ({ is: 'asked', by, over: [], isOngoing: false, isMeanwhile: false, ...more })
const begins = (at?: number): News => ({ is: 'begins', at })
const ends = (how: 'answer' | 'refusal' | 'error' | 'aborted' = 'answer'): News => ({ is: 'ends', how })
const writes = (act: Act, id?: string): News => ({ is: 'writes', act, ...(id !== undefined && { id }) })
const tool = (id: string, act: Act): News => ({ is: 'tool', id, act })
const over = (id: string): News => ({ is: 'toolOver', id })
const began = (id: string): News => ({ is: 'agentBegan', id })
const ended = (id: string, how?: 'failed' | 'stopped'): News => ({ is: 'agentEnded', id, how })
const out = { how: 'slump', isAtDesk: false, from: 0 }
const spent: News = { is: 'usage', spent: out }
const command = (id: string): News => ({ is: 'leftRunning', one: { id, kind: 'command' } })
const isAt = (id: string, parent?: string, is: Listed['is'] = 'working'): Listed => ({ id, is, ...(parent !== undefined && { parent }) })
const BUSY = [asked(), begins(), 'asks'] as const
const waits = (mind: Mind): string[] => waitsOf(mind).flatMap(some => Object.keys(some))

test('which wins: compacting, out of usage, not getting through, and then whatever Claude is doing', () => {
  const all = after(...BUSY, writes('code'), 'stuck', spent, { is: 'compacts', id: 1 })
  expect(actOf(all)).toBe('compact')
  const noMore = from(all, { is: 'compacted', id: 1, isDone: true })
  expect(actOf(noMore)).toBe('spent')
  expect(actOf(from(noMore, { is: 'usage', spent: undefined }))).toBe('stuck')
  expect(actOf(from(noMore, 'through'))).toBe('code')
  // As long as anyone works for him he stays up.
  expect(actOf(from(noMore, began('a')))).toBe('stuck')
})

test('what is left when something ends: a tool of his own, what he is writing, his agents, and then thinking', () => {
  const all = after(...BUSY, tool('1', 'team'), began('a'), tool('2', 'command'), tool('3', 'read'), writes('reply'))
  expect(actOf(all)).toBe('reply')
  expect(actOf(from(all, over('3')))).toBe('command')
  expect(actOf(from(all, over('3'), over('2')))).toBe('reply')
  expect(actOf(from(all, 'answered'))).toBe('read')
  expect(actOf(from(all, 'answered', over('3'), over('2')))).toBe('team')
  expect(actOf(from(all, 'answered', over('3'), over('2'), over('1')))).toBe('think')
  // One that ends after its response was stopped changes nothing any more.
  const stopped = from(all, ended('a'), ends('aborted'))
  expect(from(stopped, over('2'))).toBe(stopped)
})

test('before any agent has begun he is still writing what it should do', () => {
  const calling = after(...BUSY, writes('team'), tool('1', 'team'), 'answered')
  expect(actOf(calling)).toBe('reply')
  expect(actOf(from(calling, began('a')))).toBe('team')
})

test('he thinks on his feet until he has sat down to work, and then at his desk', () => {
  const thinks = after(asked(), begins(), 'asks', 'thinks')
  expect(actOf(thinks)).toBe('ponder')
  expect(actOf(from(thinks, writes('code'), 'thinks'))).toBe('think')
  expect(actOf(from(thinks, { is: 'letter', way: 'out' }))).toBe('think')
  expect(actOf(from(thinks, began('a')))).toBe('think')
})

test('one computer for each response, but the same if he is cut in on, or an agent reports back', () => {
  const done = after(...BUSY, writes('code'), 'answered', ends(), { is: 'endedAt', at: 100_000 })
  const next = (by: 'person' | 'agent', at: number): number => from(done, asked(by), begins(at)).computer
  expect(isTimeAsked(from(done, asked()))).toBe(true)
  expect(next('person', 102_400)).toBe(done.computer)
  expect(next('person', 102_600)).not.toBe(done.computer)
  expect(next('agent', 900_000)).toBe(done.computer)
  // After an interruption he sits there for longer.
  const cut = after(...BUSY, writes('code'), 'answered', ends('aborted'), { is: 'endedAt', at: 100_000 })
  expect(actOf(cut)).toBe('pause')
  expect(from(cut, asked(), begins(129_000)).computer).toBe(cut.computer)
  expect(from(cut, asked(), begins(131_000)).computer).not.toBe(cut.computer)
})

test('how a response ends', () => {
  const working = after(...BUSY, writes('code'), 'answered')
  expect(actOf(from(working, ends()))).toBe('done')
  expect(actOf(from(working, ends('aborted')))).toBe('pause')
  expect(actOf(after(...BUSY, ends('aborted')))).toBe('idle')
  expect(actOf(from(working, 'toldNo', ends()))).toBe('pause')
  expect(actOf(from(working, { is: 'failed', why: 'noAnswer' }, ends('error')))).toBe('lost')
  expect(actOf(from(working, { is: 'failed', why: 'other' }, ends('error')))).toBe('pause')
})

test('with agents still at work he keeps an eye on them, and only celebrates once they are done as well', () => {
  const waiting = after(...BUSY, tool('1', 'team'), began('a'), began('b'), over('1'), 'answered', ends())
  expect(actOf(waiting)).toBe('team')
  expect(actOf(from(waiting, ended('a')))).toBe('team')
  expect(actOf(from(waiting, ended('a'), ended('b')))).toBe('done')
  expect(actOf(from(waiting, ended('a'), ended('b', 'failed')))).toBe('idle')
})

test('nothing is celebrated that nobody asked for, unless there was something before it that he had yet to', () => {
  const again = [asked('schedule'), begins(), 'asks', 'thinks', 'answered', ends()] as const
  const before = after(...BUSY, writes('code'), 'answered', ends(), { is: 'endedAt', at: 100_000 })
  expect(actOf(from(before, ...again))).toBe('pause')
  expect(actOf(from(before, asked('schedule'), begins(100_500), 'asks', 'thinks', 'answered', ends()))).toBe('done')
  // Someone writes in the middle of it.
  expect(actOf(from(before, asked('schedule'), begins(), asked('person', { isMeanwhile: true }), 'asks', ends()))).toBe('done')
  // The first thing in a session is as good as a message.
  expect(actOf(after(...again))).toBe('done')
  // What was started in such a response is no more than news when it is over.
  const started = from(before, asked('schedule'), begins(), 'asks', tool('1', 'command'), { is: 'started', ids: ['x'] }, over('1'), ends(), { is: 'endedAt', at: 200_000 })
  expect(actOf(from(started, asked('note', { over: ['x'] }), begins(), 'asks', ends()))).toBe('pause')
  expect(actOf(from(started, asked('note', { over: ['y'] }), begins(), 'asks', ends()))).toBe('done')
})

test('out of usage a message wakes him, but not an agent that reports back', () => {
  const asleep = after(...BUSY, writes('code'), 'answered', { is: 'failed', why: 'noUsage' }, ends('error'), spent)
  expect([actOf(asleep), asleep.isAtDesk, asleep.line.spent?.isAtDesk, asleep.line.isUnsure]).toEqual(['spent', false, true, true])
  expect(actOf(from(asleep, asked('agent'), begins()))).toBe('spent')
  const woken = from(asleep, asked(), begins())
  expect([actOf(woken), woken.line.isUnsure]).toEqual(['ponder', true])
  // Stopped before anything came of it there is still no telling, and once something got through there is.
  expect(from(woken, ends('aborted')).line.isUnsure).toBe(true)
  expect(from(woken, 'asks', 'through', ends('aborted')).line.isUnsure).toBe(false)
})

test('he minds the second failed try in a row, or the first if nothing comes after it', () => {
  const failed = after(...BUSY, 'triesAgain')
  expect([actOf(failed), waits(failed)]).toEqual(['ponder', ['a try failed']])
  expect(actOf(from(failed, 'triesAgain'))).toBe('stuck')
  const stuck = from(failed, 'stuck')
  expect(actOf(stuck)).toBe('stuck')
  // The next may have arrived, and if that isn't reported as failed it has.
  expect(waits(from(stuck, 'maybeThrough'))).toEqual(['something arrives'])
  expect(waits(from(stuck, 'maybeThrough', 'triesAgain'))).toEqual([])
  expect([actOf(from(stuck, 'through')), waits(from(stuck, 'through'))]).toEqual(['think', []])
  // Without a request nothing is tried again.
  expect(from(after(), 'triesAgain').line.waits).toEqual({})
})

test('messages and refusals are numbered each by itself, and only the latest are kept', () => {
  const letter: News = { is: 'letter', way: 'in' }
  const refused = after(...BUSY, letter, ends('refusal'), asked(), begins(), letter, ends('refusal'))
  expect([doingOf(refused).mail, doingOf(refused).refusals]).toEqual([[{ id: 1, way: 'in' }, { id: 2, way: 'in' }], 2])
  const many = after(...BUSY, ...Array.from({ length: 20 }, () => letter), ends('refusal'))
  expect([doingOf(many).mail?.map(({ id }) => id), doingOf(many).refusals]).toEqual([[13, 14, 15, 16, 17, 18, 19, 20], 1])
  // He has no hands free for one, or no response to read it in.
  expect(doingOf(after(...BUSY, { is: 'compacts', id: 1 }, letter)).mail).toBe(undefined)
  expect(doingOf(after(letter)).mail).toBe(undefined)
  // The one that starts a response he reads in it, sitting down.
  const reads = after(asked('session'), begins())
  expect([actOf(reads), doingOf(reads).mail]).toEqual(['think', [{ id: 1, way: 'in' }]])
})

test('an agent of an agent sits with it, and finds another place once that is done', () => {
  const all = [isAt('a'), isAt('b', 'a'), isAt('c', 'b')]
  const deep = after(...BUSY, began('a'), 'startsAgents', began('b'))
  // Until somebody has looked who started it, it is nowhere.
  expect([doingOf(deep).helpers, doingOf(deep).tiny]).toEqual([[0], undefined])
  const seated = from(deep, { is: 'placed', id: 'b', all }, began('c'))
  expect([doingOf(seated).helpers, doingOf(seated).tiny]).toEqual([[0], [{ id: 1, of: 0 }, { id: 2, of: 0 }]])
  const left = from(seated, ended('a'))
  expect([doingOf(left).helpers, doingOf(left).tiny]).toEqual([[1], [{ id: 2, of: 1 }]])
})

test('a list of his agents counts for less than what was heard since it was asked for', () => {
  const two = after(...BUSY, began('a'), began('b'))
  const asOf = two.team.heard
  const list: News = { is: 'counted', asOf, all: [isAt('a'), isAt('b', undefined, 'done'), isAt('c')] }
  expect(doingOf(from(two, list)).helpers).toEqual([0, 2])
  expect(doingOf(from(two, ended('a'), ended('b'), began('b'), list)).helpers).toEqual([1, 2])
  // One that is of the last conversation says nothing about this.
  const cleared = from(two, 'startsOver')
  expect(from(cleared, list)).toBe(cleared)
  expect(doingOf(from(cleared, { ...list, asOf: cleared.team.heard })).helpers).toEqual([0, 2])
})

test('a message brings back the mini of an agent without work for a moment, and one that works reads it where it is', () => {
  const one = after(...BUSY, began('a'), ended('a'))
  const sends = from(one, 'sends', began('a'))
  // It only began for the message, so its mini comes with that.
  expect(doingOf(sends).helpers).toEqual([])
  const all = [{ ...isAt('a'), name: 'Ann' }]
  const read = from(sends, { is: 'sent', to: 'Ann', all })
  expect([doingOf(read).helpers, doingOf(read).mail]).toEqual([[0], [{ id: 1, way: 'out', to: 0 }]])
  expect(waits(from(one, 'sends', { is: 'sent', to: 'a', all }))).toEqual(['0 leaves'])
  expect(doingOf(from(one, 'sends', { is: 'sent', all: [] })).mail).toBe(undefined)
})

test('what is left running beside him goes on until the last is over, however he hears of it', () => {
  const two = after(...BUSY, command('x'), command('y'), ends())
  const shell = (...all: News[]): string | undefined => doingOf(from(two, ...all)).shell
  expect(shell({ is: 'over', id: 'x', how: 'failed' })).toBe('running')
  expect(shell({ is: 'over', id: 'x', how: 'failed' }, { is: 'over', id: 'y', how: 'completed' })).toBe('completed')
  expect(shell({ is: 'forgotten', kind: 'command' })).toBe('stopped')
  // One that isn't listed any more has ended, but the note that says how may only come now.
  const unlisted = from(two, { is: 'listed', all: [{ id: 'y', kind: 'command' }] })
  expect([doingOf(unlisted).shell, waits(unlisted)]).toEqual(['running', ['forgets every command', 'a note about x']])
  // What an agent left running is none of his.
  expect(doingOf(after(...BUSY, { is: 'theirs', id: 'z' }, { is: 'listed', all: [{ id: 'z', kind: 'command' }] })).shell).toBe(undefined)
  // Another conversation changes nothing about it.
  expect(doingOf(from(two, 'startsOver')).shell).toBe('running')
})

test('loaded afresh he picks up where he was', () => {
  const was = after(...BUSY, writes('code'), { is: 'letter', way: 'in' }, began('a'), ends('refusal'))
  const now = after({ is: 'reloaded', last: doingOf(was) })
  expect(doingOf(now)).toEqual({ act: 'idle', task: 'code', computer: was.computer, helpers: [], born: 1, mail: [{ id: 1, way: 'in' }], refusals: 1, copy: 1 })
  // And he goes on counting from there, or one of them would be taken for the last.
  const { mail, refusals } = doingOf(from(now, ...BUSY, { is: 'letter', way: 'in' }, ends('refusal')))
  expect([mail?.map(({ id }) => id), refusals]).toEqual([[1, 2], 2])
})

const generator = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const frozen = <T,>(value: T): T => {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) Object.values(Object.freeze(value)).forEach(frozen)
  return value
}
/** Anything at all, in any order, also what never happens. */
const anything = (random: () => number, mind: Mind, at: number): News => {
  const one = <T,>(all: readonly T[]): T => all[Math.floor(random() * all.length)] as T
  const id = one(['a', 'b', 'c', 'd', 'e', 'f', '__proto__', 'constructor'])
  const all = (): Listed[] => ['a', 'b', 'c', 'd', 'e', 'f'].filter(() => random() < 0.7).map(id => isAt(id, random() < 0.5 ? one(['a', 'b', 'c', 'd']) : undefined, one(['working', 'working', 'notYet', 'done', 'failed', 'stopped'])))
  const act = one<Act>(['command', 'reply', 'code', 'read', 'web', 'team'])
  const kinds: (() => News)[] = [
    () => asked(one(['person', 'session', 'agent', 'schedule', 'note']), { over: random() < 0.5 ? [id] : [], isOngoing: random() < 0.3, isMeanwhile: mind.isInTurn }),
    () => begins(random() < 0.8 ? at : undefined),
    () => ({ is: 'comesUp' }),
    () => ends(one(['answer', 'answer', 'refusal', 'error', 'aborted'])),
    () => ({ is: 'endedAt', at }),
    () => ({ is: one(['toldNo', 'asks', 'asks', 'answered', 'thinks', 'triesAgain', 'triesAgain', 'stuck', 'maybeThrough', 'through', 'through', 'startsAgents', 'sends']) }),
    () => (random() < 0.1 ? { is: 'startsOver' } : { is: 'thinks' }),
    () => writes(act, random() < 0.2 ? id : undefined),
    () => tool(id, act),
    () => over(id),
    () => ({ is: 'compacts', id: 1 + Math.floor(random() * 3) }),
    () => ({ is: 'compacted', id: 1 + Math.floor(random() * 3), isDone: random() < 0.5 }),
    () => ({ is: 'failed', why: one(['noAnswer', 'noUsage', 'other']) }),
    () => (random() < 0.4 ? spent : { is: 'usage', spent: undefined }),
    () => began(id),
    () => began(id),
    () => ended(id, one([undefined, 'failed', 'stopped'])),
    () => ({ is: 'placed', id, all: all() }),
    () => ({ is: 'counted', all: all(), asOf: mind.team.heard - Math.floor(random() * 3) }),
    () => ({ is: 'sent', all: all(), ...(random() < 0.8 && { to: id }) }),
    () => ({ is: 'letter', way: one(['in', 'out']) }),
    () => command(id),
    () => ({ is: 'theirs', id }),
    () => ({ is: 'listed', all: random() < 0.5 ? [] : [{ id, kind: 'command' }] }),
    () => ({ is: 'over', id, how: one(['completed', 'failed', 'stopped']) }),
    () => ({ is: 'started', ids: [id] }),
    () => ({ is: 'word', word: one(['Juggling', 'Thinking', '']) }),
  ]
  // What he waits for comes as well, sooner or later.
  const due = waitsOf(mind).flatMap(some => Object.values(some))

  return due.length > 0 && random() < 0.1 ? one(due).then : one(kinds)()
}

test('whatever happens, in any order, this always holds', () => {
  for (let seed = 1; seed <= 150; seed++) {
    const random = generator(seed)
    const given: Given = { chosen: seed % 3 === 0 ? { 'computer/*': false } : {}, random }
    let mind = AT_FIRST
    let at = 1_000_000
    const lately: string[] = []
    const holds = (is: boolean, what: string): void => {
      if (!is) throw new Error(`${what}, with seed ${seed} after ${lately.slice(-6).join(' ')}`)
    }
    for (let i = 0; i < 120; i++) {
      const news = anything(random, mind, (at += random() * 4000))
      lately.push(JSON.stringify(news))
      // Nothing he knew is changed in place, or it would throw here.
      const now = hear(frozen(mind), news, given)
      const doing = doingOf(now)
      const { working, agents } = now.team
      const numbers = agents.flatMap(({ number }) => (number === undefined ? [] : [number]))
      const minis = working.filter(one => one.with === undefined && !one.isUnplaced)

      holds(JSON.stringify(JSON.parse(JSON.stringify(now))) === JSON.stringify(now) && !/null/.test(JSON.stringify({ ...now, task: 0, team: 0 })), 'he knows something that cannot be written down')
      holds(new Set(numbers).size === numbers.length && numbers.every(number => number < now.team.born), 'two agents share a number')
      holds(new Set(working.map(({ id }) => id)).size === working.length, 'an agent works twice')
      holds((doing.tiny ?? []).every(({ of }) => minis.some(({ number }) => number === of)), 'a tiny one sits with nobody')
      holds(minis.every(({ number }) => doing.looks?.some(({ id }) => id === number) === true), 'a mini has no look')
      holds(doing.act !== 'team' || working.length > 0, 'he watches nobody')
      holds(doing.act !== 'spent' || (doing.spent !== undefined && working.length === 0), 'he sleeps for no reason')
      holds(doing.act !== 'ponder' || !now.isAtDesk, 'he thinks on his feet at his desk')
      holds(!['ponder', 'think'].includes(doing.act) || now.isInTurn, 'he thinks about nothing')
      holds(doing.act !== 'stuck' || now.line.isStuck, 'he is stuck with nothing')
      holds((doing.mail ?? []).every(({ id }, i, all) => i === 0 || id === (all[i - 1]?.id ?? 0) + 1) && (doing.mail?.length ?? 0) <= 8, 'a message is lost')
      holds(waits(now).length <= 2 + now.team.lingering.length + 1 + now.aside.running.length, 'he waits for something that is over')
      mind = now
    }
    // Everything ends, and what he waits for comes.
    const ids = [...mind.team.working.map(({ id }) => id)]
    mind = [ends(), ...ids.map(id => ended(id)), { is: 'forgotten', kind: 'command' } as const, ...mind.compactions.map(id => ({ is: 'compacted', id }) as const)].reduce((now, news) => hear(now, news, given), mind)
    for (let i = 0; i < 20 && waits(mind).length > 0; i++) mind = waitsOf(mind).flatMap(some => Object.values(some)).reduce((now, { then }) => hear(now, then, given), mind)
    holds(waits(mind).length === 0, 'he still waits for something')
    holds(['idle', 'done', 'pause', 'lost', 'spent'].includes(actOf(mind)), `he goes on with ${actOf(mind)}`)
  }
})
