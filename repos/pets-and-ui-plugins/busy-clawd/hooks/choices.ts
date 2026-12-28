import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import { holds, keeper } from './keeper'
import type { Access } from './keeper'
import { chosenFrom } from './repertoire'
import type { Chosen } from './repertoire'

/**
 * Which of the things he can do are ticked, which is picked in his wardrobe. Only what differs from how he comes is kept, so
 * whoever never picked anything has nothing there.
 */
const choices = atom({ plugin: 'busy-clawd', key: 'choices' } as const, null as Chosen | null)

/** Something done to them, worked out from what they are by then. Done twice it is as if done once. */
type Pick = (now: Chosen) => Chosen
/** The same with what came of it here, `null` for whatever wasn't in there any more. That is all of it that a reload leaves. */
type Ticking = { pick?: Pick; became: Readonly<Record<string, boolean | null>> }
const became = (before: Chosen, after: Chosen): Ticking['became'] =>
  Object.fromEntries([...Object.keys(before).filter(key => !Object.hasOwn(after, key)).map(key => [key, null] as const), ...Object.entries(after).filter(([key, is]) => before[key] !== is)])
const kept = keeper<Chosen, Ticking>({
  from: chosenFrom,
  // One that became `null` is no tick, so it is left out again.
  merge: (all, { pick, became }) => (pick === undefined ? chosenFrom({ ...chosenFrom(all), ...became }) : pick(chosenFrom(all))),
})
function held($: EngineInterface): Access<Chosen, Ticking> {
  return holds<Chosen, Ticking>($, 'choices', () => read($, choices), latest => update($, choices, latest))
}

/** What is ticked, as far as he knows by now, for where nothing can be waited for. */
export const chosenHere = (): Chosen => kept.known().now
/** The same for a drawing, which waits for the store the first time. */
export async function chosenNow($: EngineInterface): Promise<Chosen> {
  return kept.now(held($))
}
/** Has him do so from now on. */
export async function choose($: EngineInterface, pick: Pick): Promise<void> {
  const now = await chosenNow($)
  await kept.keep(held($), { pick, became: became(now, pick(now)) })
}
export async function lookAtChoices($: EngineInterface): Promise<void> {
  await kept.lookAgain(held($))
}
