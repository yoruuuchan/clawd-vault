import type { EngineInterface } from 'claude-code'

import type { Spent } from '../types'
import { chosenNow } from './choices'
import { companyNow } from './company'
import { holds, keeper } from './keeper'
import { isTicked, pick } from './repertoire'
import type { Turn } from './repertoire'
import { isTwelve, SPENT } from './spent'

/**
 * Whether the account is out of usage, what he does meanwhile, and when to look whether there is some again. The timer for
 * that is in `lookups.ts`, which also tells him.
 */

/** Out of usage this is there, until the next message or until there is usage again. `before` is the last time. */
let spent: Spent | undefined
let before: Spent | undefined
export const spentNow = (): Spent | undefined => spent
/** How full a window of it is when it has run out, in percent, give or take the rounding. */
const FULL = 99
/** Two readings of the same window may differ by this much, in milliseconds. */
const SAME = 60_000
const isSameTime = (one?: number, other?: number): boolean => (one === undefined || other === undefined ? one === other : Math.abs(one - other) < SAME)

// ---- What he does ----

/** What he did last, in any session, kept so that they take turns. He never waits for it. */
const last = keeper({ from: kept => (typeof kept === 'string' ? kept : undefined) })
export async function lookAtLast($: EngineInterface): Promise<void> {
  await last.lookAgain(holds($, 'spent'))
}
/** Which of them he can do just now. For the bar he needs two more, so there has to be room for them, and he may have as many. */
async function possible($: EngineInterface, isRoom: boolean): Promise<(turn: Turn) => boolean> {
  const hasTwo = isRoom && (await companyNow($)) >= 2

  return ({ id }) => id !== 'bar' || hasTwo
}
async function choose($: EngineInterface, isRoom: boolean): Promise<string> {
  const how = pick(SPENT, await chosenNow($), last.known().now, await possible($, isRoom))?.id ?? 'slump'
  void last.keep(holds($, 'spent'), how)

  return how
}
/** Whether he should do something else instead, because this isn't ticked any more or can't be done. */
export async function isOutdated($: EngineInterface, isRoom: boolean): Promise<boolean> {
  if (spent === undefined) return false
  const { how } = spent
  const chosen = await chosenNow($)
  const can = await possible($, isRoom)
  const turn = SPENT.turns.find(({ id }) => id === how)
  if (turn !== undefined && can(turn) && isTicked(SPENT, turn, chosen)) return false

  // If nothing that is ticked can be done, there is only one that will do.
  return pick(SPENT, chosen, how, can)?.id !== how
}
/** Has him do something else instead, if he should, and answers whether he does. */
export async function chooseAgain($: EngineInterface, isRoom: boolean): Promise<boolean> {
  if (!(await isOutdated($, isRoom))) return false
  const how = await choose($, isRoom)
  if (spent === undefined) return false
  spent = { ...spent, how }

  return true
}
/** He was at his computer when it ran out, or came back to it since. */
export const rememberDesk = (): void => {
  if (spent !== undefined && !spent.isAtDesk) spent = { ...spent, isAtDesk: true }
}

// ---- When there is some again ----

/** He looks at the clock again at least this often, in milliseconds: a timer stands still while the computer sleeps. */
const LOOKS_EVERY = 60_000
/** It is at least this late, by how long the timers have run: the clock may have been set back since. */
let least = Number.NEGATIVE_INFINITY
async function timeNow($: EngineInterface): Promise<number> {
  return Math.max(await $.clock.now(), least)
}
/** How long to wait before he looks at the clock again, if there is anything to wait for. A timer that ran for that long says so. */
export async function waitsFor($: EngineInterface): Promise<number | undefined> {
  const now = await timeNow($)
  if (spent?.until === undefined) return undefined
  least = now
  const left = spent.until - now

  // Past its time there was no telling whether there is any, so he tries again in a while.
  return left > 0 ? Math.min(left, LOOKS_EVERY) : LOOKS_EVERY
}
export const countWait = (ms: number): void => void (least += ms)
export async function isTime($: EngineInterface): Promise<boolean> {
  const now = await timeNow($)

  return spent?.until !== undefined && now >= spent.until
}

/** The next message, or something that got through: there is usage, or he will soon hear that there still is none. */
export const wakeUp = (): void => {
  least = Number.NEGATIVE_INFINITY
  before = spent ?? before
  spent = undefined
}
/** After a reload he is still at it, until it turns out that there is usage again. */
export const takeUp = (left: Spent): void => void (spent ??= left)
const timeOf = (resetsAt?: string): number => (resetsAt === undefined ? Number.NaN : Date.parse(resetsAt))
/**
 * Sees whether the account really is out of usage, and answers whether that is news: too many requests at once are turned
 * away in the same words. If it can't be looked up, or a response is under way, he stays as he is.
 */
export async function lookAtUsage($: EngineInterface, isBusy: () => boolean, isRoom: boolean): Promise<boolean> {
  const { rateLimits } = await $.session.usage()
  const now = await timeNow($)
  const full = rateLimits.filter(({ percentUsed, resetsAt }) => percentUsed >= FULL && !(timeOf(resetsAt) <= now))
  if (isBusy()) return false
  if (full.length === 0) {
    // Right after a reload nothing may be known yet.
    if (spent === undefined || (rateLimits.length === 0 && (spent.until ?? now) > now)) return false
    wakeUp()
    return true
  }
  const how = spent?.how ?? (await choose($, isRoom))
  if (isBusy()) return false
  // With several of them full there is none before the last of them starts over.
  const latest = Math.max(...full.map(({ resetsAt }) => timeOf(resetsAt)).filter(at => !Number.isNaN(at)))
  const until = Number.isFinite(latest) ? latest : undefined
  if (spent !== undefined && isSameTime(spent.until, until)) return false
  // Tried again in the meantime, it is still the same wait.
  const isSameWait = spent === undefined && before !== undefined && until !== undefined && isSameTime(before.until, until)
  spent = { how, isAtDesk: spent?.isAtDesk ?? false, from: isSameWait ? (before?.from ?? now) : now, ...(until !== undefined && { until, ...(isTwelve() && { isTwelve: true }) }) }

  return true
}
