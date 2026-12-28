import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Material } from '../types'
import { holds, keeper, oneOf } from './keeper'
import type { Access } from './keeper'

/**
 * What he is to be made of in a terminal, which is picked in his wardrobe there. `auto` is whatever goes with the terminal,
 * which `terminal.ts` knows. It was a `userConfig` once, but then whoever installed him was told that something was not set
 * yet, and to change it loaded him afresh.
 */
export const MATERIALS = [
  ['auto', 'Auto'],
  ['blocks', 'Blocks'],
  ['quarters', 'Quarters'],
] as const
const style = atom({ plugin: 'busy-clawd', key: 'style' } as const, null as Material | null)

/** Which it is, whatever was kept or sent. */
export const materialFrom: (kept: unknown) => Material = oneOf<Material>(MATERIALS)
const kept = keeper({ from: materialFrom })
function held($: EngineInterface): Access<Material> {
  return holds($, 'style', () => read($, style), latest => update($, style, latest))
}

/** Has him be made of this from now on. */
export async function keepMaterial($: EngineInterface, which: Material): Promise<void> {
  await kept.keep(held($), materialFrom(which))
}
/** Which it is now. The store is waited for the first time, so that he doesn't turn up as one and go on as the other. */
export async function materialNow($: EngineInterface): Promise<Material> {
  return kept.now(held($))
}
export async function lookAtMaterial($: EngineInterface): Promise<void> {
  await kept.lookAgain(held($))
}
