import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import { holds, keeper, oneOf } from './keeper'
import type { Access } from './keeper'
import { MOST_HELPERS } from './pixels'

/**
 * How many minis may stand beside him, which is picked in his wardrobe. It is no `userConfig` of the plugin: changing one of
 * those loads him afresh, and then he forgets what he is at and swaps all his minis for new ones.
 */
export const COMPANY = [
  [MOST_HELPERS, 'Up to five'],
  [1, 'One'],
  [0, 'None'],
] as const
const company = atom({ plugin: 'busy-clawd', key: 'company' } as const, null as number | null)

/** How many there may be, whatever was kept or sent: as many as fit, unless it is one of the others. */
export const companyFrom: (kept: unknown) => number = oneOf<number>(COMPANY)
const kept = keeper({ from: companyFrom })
function held($: EngineInterface): Access<number> {
  return holds($, 'company', () => read($, company), latest => update($, company, latest))
}

/** Has him keep this many beside him from now on. */
export async function keepCompany($: EngineInterface, many: number): Promise<void> {
  await kept.keep(held($), companyFrom(many))
}
/** How many there may be now. Nobody waits for the store to say: he has no minis yet as he turns up. */
export async function companyNow($: EngineInterface): Promise<number> {
  return kept.soFar(held($))
}
export async function lookAtCompany($: EngineInterface): Promise<void> {
  await kept.lookAgain(held($))
}
