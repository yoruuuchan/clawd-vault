import type { EngineInterface } from 'claude-code'

import { lookAtChoices } from './choices'
import { CLASSIC, classicNow, keepClassic, lookAtClassic } from './classic'
import { lookAgain } from './closet'
import { COMPANY, companyNow, keepCompany, lookAtCompany } from './company'
import { startSession } from './keeper'
import { keepMovement, lookAtMovement, MOVEMENT, movementNow } from './movement'
import { keepMaterial, lookAtMaterial, materialNow, MATERIALS } from './style'
import { terminal } from './terminal'

/** The settings in his wardrobe, from top to bottom. Whatever is added to the list is in both forms of the window by itself. */

/** One thing to choose: what its button is known by, what it says, and whether it is how things are. */
type Choice = { key: string; name: string; isChosen: boolean; choose: () => Promise<void> }
/**
 * `title` is what the window says by it, and `hint` what it says under it where there is room, with `more` of that beside
 * pictures. `aside` is only said in a list. `only` is for what nobody but a terminal asks.
 */
export type Setting = { title: string; aside?: string; hint?: string; more?: string; choices: readonly Choice[] }
type SettingOf<T> = Omit<Setting, 'choices'> & {
  id: string
  only?: 'terminal'
  options: readonly (readonly [is: T, name: string])[]
  now: () => Promise<T>
  keep: (to: T) => Promise<void>
  look: () => Promise<void>
}
/** One of them in the list, whatever there is to choose from. */
type AnySetting = Pick<SettingOf<unknown>, 'only' | 'look'> & { shown: () => Promise<Setting> }
const settingOf = <T extends string | number>({ id, only, options, now, keep, look, ...said }: SettingOf<T>): AnySetting => ({
  ...(only !== undefined && { only }),
  look,
  shown: async () => {
    const chosen = await now()

    return { ...said, choices: options.map(([is, name]) => ({ key: `${id}-${is}`, name, isChosen: is === chosen, choose: () => keep(is) })) }
  },
})
/** Made with `$` at hand, as Claude Code lets it go to nothing but a function that is called by its name. */
function settings($: EngineInterface): readonly AnySetting[] {
  return [
    settingOf<number>({
      id: 'company',
      title: 'Minis beside him',
      ...(!terminal.isClassic && { aside: '(one fits here)' }),
      options: COMPANY,
      now: () => companyNow($),
      keep: many => keepCompany($, many),
      look: () => lookAtCompany($),
    }),
    settingOf({
      id: 'movement',
      title: 'Movement',
      hint: 'Always: even if animations are off',
      more: ' on your computer',
      options: MOVEMENT,
      now: () => movementNow($),
      keep: which => keepMovement($, which),
      look: () => lookAtMovement($),
    }),
    settingOf({
      id: 'style',
      title: 'Look in the terminal',
      hint: 'Empty boxes? Pick Quarters.',
      only: 'terminal',
      options: MATERIALS,
      now: () => materialNow($),
      keep: which => keepMaterial($, which),
      // Nothing in the app goes by it.
      look: () => (terminal.isHere ? lookAtMaterial($) : Promise.resolve()),
    }),
    settingOf({
      id: 'classic',
      title: 'In the classic layout',
      only: 'terminal',
      options: CLASSIC,
      now: () => classicNow($),
      keep: which => keepClassic($, which),
      look: () => lookAtClassic($),
    }),
  ]
}
/** Those that are asked here, as they are now, for the window. */
export async function settingsNow($: EngineInterface, isTerminal: boolean): Promise<readonly Setting[]> {
  const asked = settings($).filter(({ only }) => only === undefined || isTerminal)

  return Promise.all(asked.map(({ shown }) => shown()))
}
/** Takes over whatever was picked, in this session or another: what they wear, what is ticked, and every setting. */
export async function lookAtPicked($: EngineInterface): Promise<void> {
  const all = [lookAgain($), ...settings($).map(({ look }) => look()), lookAtChoices($)]
  await Promise.all(all.map(looking => looking.catch(() => undefined)))
}
/** The same as a session starts, also after a reload: what was picked just before that may not have been put away yet. */
export async function lookAtFirst($: EngineInterface): Promise<void> {
  startSession()
  await lookAtPicked($)
}
