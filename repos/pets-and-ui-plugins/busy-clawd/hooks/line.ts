import type { Spent } from '../types'
import { without } from './clock'
import type { Waits } from './clock'

/** Whether he gets through to Claude, and whether his account has any usage left for it. */

export type Line = {
  /** Whether a request of his is out, and whether he can't get through with it. */
  isAsking: boolean
  isStuck: boolean
  /** Why the response is about to end in an error. */
  failure?: 'noAnswer' | 'noUsage' | 'other'
  /** Out of usage this is there. `usage.ts` finds that out, and what he does meanwhile. */
  spent?: Spent
  /** Whether his account was out of usage, as far as he heard, and nothing has shown since that there is some again. */
  isUnsure: boolean
  waits: Waits
}
export const OPEN_LINE: Line = { isAsking: false, isStuck: false, isUnsure: false, waits: {} }

/** What he waits for: a failed request to go through after all, and to be sure that something has arrived. */
const [FAILING, ARRIVING] = ['a try failed', 'something arrives'] as const
/** One failed try is often put right by the next, so he only minds a second in a row, or when nothing has arrived this much later. */
const HICCUP = 8000
/** A new try and an answer look the same as they start, but a try that failed is reported within this time. */
const REPORTED = 500

/** A request goes out, and after it nothing more is to come. */
export const asks = (line: Line): Line => (line.isAsking ? line : { ...line, isAsking: true })
export const stopsAsking = (line: Line): Line => ({ ...line, isAsking: false, waits: {} })
/** He can't get through. */
export const getsStuck = (line: Line): Line => ({ ...line, isStuck: true, waits: {} })
/** A request of his has failed, and Claude Code is going to try again. */
export const triesAgain = (line: Line): Line => {
  if (!line.isAsking) return line
  if (FAILING in line.waits) return getsStuck(line)
  const waits = without(line.waits, ARRIVING)

  return { ...line, waits: line.isStuck ? waits : { ...waits, [FAILING]: { ms: HICCUP, then: { is: 'stuck' } } } }
}
/** Something has arrived, so he can get through and there is usage left. */
export const getsThrough = (line: Line): Line => {
  if (!line.isStuck && !line.isUnsure && line.spent === undefined && Object.keys(line.waits).length === 0) return line

  return { ...line, isStuck: false, isUnsure: false, spent: undefined, waits: {} }
}
/** Something may have arrived. If it isn't reported as failed in a moment, it has. */
export const mayGetThrough = (line: Line): Line => {
  const isInDoubt = line.isStuck || line.isUnsure || line.spent !== undefined || FAILING in line.waits

  return !isInDoubt || ARRIVING in line.waits ? line : { ...line, waits: { ...line.waits, [ARRIVING]: { ms: REPORTED, then: { is: 'through' } } } }
}

/** A response begins. The next message wakes him, but an agent reporting back doesn't: not before Claude has answered it. */
export const begins = (line: Line, isWoken: boolean): Line => ({
  ...line,
  isStuck: false,
  failure: undefined,
  isUnsure: line.isUnsure || (isWoken && line.spent !== undefined),
  spent: isWoken ? undefined : line.spent,
  waits: {},
})
/** Whether a response that ended in an error did so because he never got through. */
export const isLost = ({ isStuck, failure }: Line): boolean => isStuck || failure === 'noAnswer'
/**
 * A response is over. Woken for a message that was stopped before anything came of it, he goes back to sleep if there still is
 * no usage. Until something gets through that also goes for the next, which may begin before he has had time to look.
 */
export const ends = (line: Line, wasCutShort: boolean): Line => ({
  ...line,
  isStuck: false,
  isUnsure: wasCutShort && (line.isUnsure || line.failure === 'noUsage'),
  waits: {},
})
