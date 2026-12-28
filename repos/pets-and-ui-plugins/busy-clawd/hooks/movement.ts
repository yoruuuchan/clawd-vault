import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Movement } from '../types'
import { holds, keeper, oneOf } from './keeper'
import type { Access } from './keeper'

/**
 * Whether he moves although less motion was asked for, which is picked in his wardrobe. Some have animations turned off on
 * their computer for other reasons, and would still like to see him move. Nobody gets that without picking it.
 */
export const MOVEMENT = [
  ['system', 'Follow the system'],
  ['always', 'Always'],
] as const
const movement = atom({ plugin: 'busy-clawd', key: 'movement' } as const, null as Movement | null)

/** Which it is, whatever was kept or sent: only this one word has him move. */
export const movementFrom: (kept: unknown) => Movement = oneOf<Movement>(MOVEMENT)
const kept = keeper({ from: movementFrom })
function held($: EngineInterface): Access<Movement> {
  return holds($, 'movement', () => read($, movement), latest => update($, movement, latest))
}

/** Has him always move, or do as the system says, from now on. */
export async function keepMovement($: EngineInterface, which: Movement): Promise<void> {
  await kept.keep(held($), movementFrom(which))
}
/** Which it is now. The store is waited for the first time: held still for only a moment as he turns up, he would simply be there. */
export async function movementNow($: EngineInterface): Promise<Movement> {
  return kept.now(held($))
}
export async function lookAtMovement($: EngineInterface): Promise<void> {
  await kept.lookAgain(held($))
}
