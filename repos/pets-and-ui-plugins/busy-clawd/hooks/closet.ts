import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Change, Everyone, Picked, Unkept } from '../types'
import { holds, isSame, keeper } from './keeper'
import type { Access } from './keeper'
import { isInSeason } from './schedule'
import { dressOver, followSeason, lookAtSchedule, scheduledNow } from './timetable'
import { everyoneFrom, favouritesFrom, isSameEveryone, NOBODY } from './wardrobe'

export { everyoneFrom, isSameEveryone } from './wardrobe'

/** What everyone wears, and the favourites. */

const closet = atom({ plugin: 'busy-clawd', key: 'outfit' } as const, null as Picked | null)
const favourites = atom({ plugin: 'busy-clawd', key: 'favourites' } as const, null as readonly Everyone[] | null)
/** What there is until the first pick of all, and what he has on in December then. That was nobody's choice, so it is kept nowhere. */
const UNPICKED: Picked = { ...NOBODY, isUnpicked: true }
export const SEASONAL: Everyone = { ...NOBODY, him: { hat: 'santa' } }

/** While there is no telling whether anything was ever picked, they have nothing on, and he has no hat for the season either. */
const worn = keeper<Picked, Everyone>({ from: kept => (kept === undefined || Object(kept).isUnpicked === true ? UNPICKED : everyoneFrom(kept)), until: NOBODY })
/** The same is never there twice, and the oldest goes once there are too many. */
const saved = keeper<readonly Everyone[], Change>({
  from: favouritesFrom,
  merge: (kept, { is, everyone }) => {
    const others = favouritesFrom(kept).filter(one => !isSameEveryone(one, everyone))

    return favouritesFrom(is === 'saved' ? [everyone, ...others] : others)
  },
})

/** What isn't in the store yet of the two, which was written down like this before anything else was. Each only sees to its own. */
const unkept = atom({ plugin: 'busy-clawd', key: 'unkept' } as const, null as Unkept | null)
function heldWorn($: EngineInterface): Access<Picked, Everyone> {
  return {
    ...holds<Picked, Everyone>($, 'outfit', () => read($, closet), latest => update($, closet, latest)),
    left: async () => {
      const last = (await read($, unkept))?.worn
      return last === undefined ? [] : [everyoneFrom(last)]
    },
    writeDown: async latest => {
      const last = (): Everyone | undefined => latest().steps.at(-1)
      if (isSame((await read($, unkept))?.worn, last())) return
      await update($, unkept, was => ({ ...(last() !== undefined && { worn: last() }), changes: was?.changes ?? [] }))
    },
  }
}
function heldSaved($: EngineInterface): Access<readonly Everyone[], Change> {
  return {
    ...holds<readonly Everyone[], Change>($, 'favourites', () => read($, favourites), latest => update($, favourites, latest)),
    left: async () => ((await read($, unkept))?.changes ?? []).map(({ is, everyone }) => ({ is, everyone: everyoneFrom(everyone) })),
    writeDown: async latest => {
      if (!isSame((await read($, unkept))?.changes ?? [], latest().steps)) await update($, unkept, was => ({ ...was, changes: latest().steps }))
    },
  }
}

/**
 * Has everyone wear this from now on: here at once, and in the other sessions from their next message. While something
 * scheduled is on, it counts instead of that until it is over. `now` is what they wear until then, if not all of it is new.
 */
export async function wearOn($: EngineInterface, everyone: Everyone, now = everyone): Promise<void> {
  if (Object(everyone) !== everyone) return
  await worn.keep(heldWorn($), everyoneFrom(everyone))
  await dressOver($, everyoneFrom(now)).catch(() => undefined)
  await followSeason($, false).catch(() => undefined)
}
async function changeFavourites($: EngineInterface, is: Change['is'], given: Everyone): Promise<void> {
  const everyone = everyoneFrom(given)
  if (!isSameEveryone(everyone, NOBODY)) await saved.keep(heldSaved($), { is, everyone })
}
/** Puts what everyone wears first among the favourites. */
export async function saveLook($: EngineInterface, everyone: Everyone): Promise<void> {
  await changeFavourites($, 'saved', everyone)
}
/** Takes it out of the favourites. */
export async function forgetLook($: EngineInterface, everyone: Everyone): Promise<void> {
  await changeFavourites($, 'forgotten', everyone)
}
/** The favourites, as far as anyone here knows. */
export async function favouritesNow($: EngineInterface): Promise<readonly Everyone[]> {
  return saved.soFar(heldSaved($))
}

/** What was picked for everyone, whatever they wear for now. */
export async function pickedNow($: EngineInterface): Promise<Picked> {
  return worn.now(heldWorn($))
}
/** What to draw everyone in: what is scheduled now, or else what was picked, or else what goes with the season. */
export async function wornNow($: EngineInterface): Promise<Everyone> {
  const [scheduled, { isUnpicked, ...own }] = await Promise.all([scheduledNow($).catch(() => undefined), pickedNow($)])
  if (scheduled !== undefined || isUnpicked !== true) return scheduled ?? own

  return isInSeason(await $.clock.now()) ? SEASONAL : own
}

/** Takes over what was last picked, saved and scheduled, in this session or another. */
export async function lookAgain($: EngineInterface): Promise<void> {
  await Promise.all([worn.lookAgain(heldWorn($)), saved.lookAgain(heldSaved($)), lookAtSchedule($)].map(looking => looking.catch(() => undefined)))
  await followSeason($, worn.known().now.isUnpicked === true)
}
