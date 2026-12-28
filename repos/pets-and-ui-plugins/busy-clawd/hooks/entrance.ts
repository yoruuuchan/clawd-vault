import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import { ARRIVALS, nextArrival } from './arrivals'
import { holds, keeper } from './keeper'
import type { Chosen } from './repertoire'

/**
 * That he turns up once, and which way. What that looks like is in `arrivals.ts`, which his drawing loads as well, wherever it
 * is drawn. Nothing that asks the engine belongs in there.
 */

/**
 * Whether he has turned up since this process started. The engine keeps it while he is reloaded, but forgets it when another
 * conversation takes this one's place, so he knows it himself as well, and tells it again then.
 */
const isHere = atom({ plugin: 'busy-clawd', key: 'isHere' } as const, false)
let hasArrived = false
async function settleIn($: EngineInterface): Promise<void> {
  hasArrived = true
  await update($, isHere, () => true)
}
/** Another conversation has taken this one's place, and he is there already. */
export async function stayOn($: EngineInterface): Promise<void> {
  if (hasArrived) await settleIn($)
}

/** The `id` of the way he turned up last, in any session, kept so that the next is another. He never waits for it. */
const lastArrival = keeper({ from: kept => kept })
export async function lookAtLastArrival($: EngineInterface): Promise<void> {
  await lastArrival.lookAgain(holds($, 'arrival'))
}
/** For how long after he is first drawn, in milliseconds, drawing him afresh still has him arrive. */
const ARRIVES_FOR = 2000
/** Its place in the list, and `null` if he is simply to be there. */
let arrival: number | null | undefined
/** How he is to turn up, if he hasn't yet. */
export async function arrives($: EngineInterface, chosen: Chosen): Promise<number | undefined> {
  // Loaded afresh he only has that to go by, and `/clear` takes it.
  if (await read($, isHere)) hasArrived = true
  if (hasArrived) return undefined
  if (arrival === undefined) {
    arrival = nextArrival(lastArrival.known().now, chosen) ?? null
    if (arrival !== null) void lastArrival.keep(holds($, 'arrival'), ARRIVALS[arrival]?.id)
    // What was drawn is kept and shown again, so it is drawn once more without this.
    $.clock.after(ARRIVES_FOR, () => void settleIn($).catch(() => undefined))
  }

  return arrival ?? undefined
}
