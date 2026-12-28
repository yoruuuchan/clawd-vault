import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Classic, Visit } from '../types'
import { holds, keeper, oneOf } from './keeper'
import type { Access } from './keeper'

/**
 * A terminal's classic layout has no place beside the message box, so there he can only have rows of his own above it. They
 * are taken from the conversation, so nobody gets that without picking it, in his wardrobe or with `/clawd on`.
 */
export const CLASSIC = [
  ['off', 'Off'],
  ['on', 'While Claude works'],
] as const
const classic = atom({ plugin: 'busy-clawd', key: 'classic' } as const, null as Classic | null)

/** Which it is, whatever was kept or sent: only this one word has him there. */
export const classicFrom: (kept: unknown) => Classic = oneOf<Classic>(CLASSIC)
const kept = keeper({ from: classicFrom })
function held($: EngineInterface): Access<Classic> {
  return holds($, 'classic', () => read($, classic), latest => update($, classic, latest))
}

/** Has him come there from now on, or no more. */
export async function keepClassic($: EngineInterface, which: Classic): Promise<void> {
  await kept.keep(held($), classicFrom(which))
}
/** Which it is now. Nobody waits for the store to say: until it does he simply isn't there. */
export async function classicNow($: EngineInterface): Promise<Classic> {
  return kept.soFar(held($))
}
export async function lookAtClassic($: EngineInterface): Promise<void> {
  await kept.lookAgain(held($))
}

// ---- When he is there ----

/**
 * Only while Claude works. What the classic layout has drawn last stays in the terminal when Claude Code ends, and nobody is
 * told before it does, so at rest he must be gone already. Then nothing moves either while someone reads further up.
 */
const visit = atom({ plugin: 'busy-clawd', key: 'visit' } as const, 'gone' as Visit)
/** How long he has to go down behind the message box, in milliseconds. */
const GOES_DOWN = 350
type Timer = ReturnType<EngineInterface['clock']['after']>
let leaving: Timer | undefined
/** Where he is to be. Read as it is written, so whichever write lands last holds the latest. */
let wanted: Visit = 'gone'
/** Whether Claude Code is about to end, or to start afresh. */
let isEnding = false
async function go($: EngineInterface, to: Visit): Promise<void> {
  wanted = to
  if ((await read($, visit)) !== to) await update($, visit, () => wanted)
}
/** Where he is just now. */
export async function visitNow($: EngineInterface): Promise<Visit> {
  return read($, visit)
}
/** Has him come when Claude begins to work and leave when it is over: at once if it was cut short, as Claude Code may be about to end as well. */
export async function comeOrGo($: EngineInterface, isWorking: boolean, isCut: boolean): Promise<void> {
  if (isEnding || (!isWorking && wanted === 'leaving' && !isCut)) return
  leaving?.cancel()
  leaving = undefined
  if (isWorking) return go($, 'here')
  if (isCut || wanted === 'gone') return go($, 'gone')
  leaving = $.clock.after(GOES_DOWN, () => void go($, 'gone').catch(() => undefined))
  await go($, 'leaving')
}
/** Until he is off the screen, in milliseconds. */
const WIPED = 100
/** Has him gone before Claude Code ends in the middle of something, if that was typed. */
export async function goFirst<T>($: EngineInterface, end: () => Promise<T>): Promise<T> {
  isEnding = true
  try {
    if ((await classicNow($)) === 'on' && (await visitNow($)) !== 'gone') {
      await go($, 'gone')
      await $.clock.sleep(WIPED)
    }
  } catch {
    // Nobody is kept from leaving because of him.
  }
  try {
    return await end()
  } finally {
    isEnding = false
  }
}
