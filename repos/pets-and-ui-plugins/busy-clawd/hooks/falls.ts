import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Stage } from '../types'

/**
 * The app takes his drawing away when it is too slow to load or to answer, such as on a very busy computer, and leaves an
 * error in its place. He steps out instead, and comes back after a while in a new frame.
 */
const FIRST: Stage = { take: 0, isOff: false }
const stage = atom({ plugin: 'busy-clawd', key: 'stage' } as const, FIRST)
/** Which try at drawing him this is, and whether he is away. */
export async function stageNow($: EngineInterface): Promise<Stage> {
  return read($, stage)
}
export const nameOf = ({ take }: Stage): string => `clawd-${take}`

/**
 * He comes back after this long, in milliseconds: longer each time it goes wrong again, up to the last of these. After so
 * many times in a row he waits for the next message.
 */
const COMES_BACK = [1500, 4000, 10_000, 30_000, 60_000] as const
const MOST_FALLS = 15
/** After this long without any trouble, the next time counts as the first again. */
const WELL = 3 * 60_000
let falls = 0
let fellAt = Number.NEGATIVE_INFINITY
let comingBack: ReturnType<EngineInterface['clock']['after']> | undefined
/** Whether he is away until then. More than one window may say that he failed, all at once. */
let isAway = false
/** Whether it is settled already when he does. */
export const isComingBack = (): boolean => comingBack !== undefined

/** Puts him back, in a new frame. */
export async function comeBack($: EngineInterface): Promise<void> {
  comingBack?.cancel()
  comingBack = undefined
  isAway = false
  if (!(await read($, stage)).isOff) return
  await update($, stage, ({ take }) => ({ take: take + 1, isOff: false }))
}
/** Takes him out of the picture, and brings him back in a while. */
async function stepOut($: EngineInterface): Promise<void> {
  isAway = true
  const at = await $.clock.now()
  if (at - fellAt > WELL) falls = 0
  fellAt = at
  const wait = falls < MOST_FALLS ? (COMES_BACK[falls] ?? COMES_BACK[4]) : undefined
  falls += 1
  comingBack?.cancel()
  comingBack = wait === undefined ? undefined : $.clock.after(wait, () => void comeBack($).catch(() => undefined))
  await update($, stage, ({ take }) => ({ take, isOff: true }))
}
/** A drawing failed. It may not be his, or an older one. */
export async function fall($: EngineInterface, element: string): Promise<void> {
  const now = await read($, stage)
  if (!isAway && !now.isOff && element === nameOf(now)) await stepOut($)
}
