/** The kinds of work he does himself. */
export type OwnWork = 'command' | 'reply' | 'code' | 'read' | 'web'
/** What his screen can show: his own work, how his agents are getting on while he has none, or that he can't get through. */
export type ScreenAct = OwnWork | 'team' | 'stuck'
/** What Clawd is acting out. He ponders on his feet before the work starts, and thinks at his computer after that.
 * Interrupted there, he pauses where he is; `lost` is the same after he never got through. Out of usage, he is `spent`. */
export type Act = 'idle' | 'ponder' | 'think' | 'pause' | 'lost' | 'spent' | 'compact' | 'done' | ScreenAct
/** How an agent ended that didn't finish: something went wrong, or it was stopped. */
export type Cut = 'failed' | 'stopped'
/** The commands he left running in the background, as one: still going, or how the last of them ended. */
export type Shell = 'running' | 'completed' | Cut
/** A message: to the agent of his own that has this number, or else a letter to or from another session. */
export type Mail = { id: number; way: 'out' | 'in'; to?: number }
/**
 * Out of usage: what he does meanwhile, by its id in `SPENT`, whether he was at his computer when it ran out, since when, and
 * when there is some again, if that is known, both in milliseconds. `isTwelve` is for a clock that begins again at noon.
 */
export type Spent = { how: string; isAtDesk: boolean; from: number; until?: number; isTwelve?: boolean }
/**
 * What he is doing, the last work he did himself (which is what he thinks over), which of the five computers he has
 * for this response, and a number for each agent now working for him, oldest first. `born` counts every agent so far,
 * so no two ever share a number. `cut` has the latest agents that didn't finish, and `shell` is there once a command has
 * run in the background. `isCompacted` says whether the last compaction worked, and `mail` has the latest messages,
 * oldest first. `looks` says which of the five looks each of the latest agents goes by. `refusals` counts the times Claude
 * wouldn't do something. `tiny` has the agents that an agent of his started itself, each with the number of the one whose
 * mini it sits with: those aren't among the helpers. `silly` says which silly thing he is to do in
 * this think, if it lasts. `spent` is there while the account is out of usage. `copy` says how many times he was loaded
 * afresh, once he was. An older version may have left them out.
 */
export type Doing = {
  act: Act
  task: OwnWork | null
  computer: number
  helpers: readonly number[]
  born: number
  cut?: readonly { id: number; how: Cut }[]
  shell?: Shell
  isCompacted?: boolean
  mail?: readonly Mail[]
  looks?: readonly { id: number; look: number }[]
  refusals?: number
  tiny?: readonly { id: number; of: number }[]
  silly?: number
  spent?: Spent
  copy?: number
}

/** What someone has on: a thing in each slot, by the name it has in `wardrobe.ts`, or nothing in it. */
export type Look = { hat?: string; clothes?: string; accessory?: string }
/** What everyone has on: he himself, and the five looks his helpers go by. */
export type Everyone = { him: Look; minis: readonly [Look, Look, Look, Look, Look] }
/** A favourite that was saved, or taken out again. */
/** What was picked for everyone. With `isUnpicked` nobody ever picked anything, and so there is nothing in it. */
export type Picked = Everyone & { isUnpicked?: true }
export type Change = { is: 'saved' | 'forgotten'; everyone: Everyone }
/** What was picked here and is not in the store yet: what everyone wears, and changes to the favourites, the oldest first. */
export type Unkept = { worn?: Everyone; changes: readonly Change[] }
/**
 * When something is on: from one time of day to another, in half hours since midnight, on some days of the week, from Sunday
 * as 0. If `to` doesn't come after `from`, it is the next day's, and 0 to 48 is all day. With `dates`, each a month and a day,
 * it is on from the first to the last of those every year instead, whatever day of the week it is.
 */
export type When = { from: number; to: number; days: readonly number[]; dates?: readonly [readonly [number, number], readonly [number, number]] }
/** A look that is scheduled for everyone. `crew` is there if it is a team's, by the name it has in `crews.ts`. */
export type Entry = When & { id: string; isOn: boolean; everyone: Everyone; crew?: string }
/** One time that something is on, by the day it begins, counted from 1970. That time was skipped. */
export type Skipped = { id: string; day: number }
/** The same, and what they were dressed in by hand meanwhile. */
export type ByHand = Skipped & { everyone: Everyone }
/** What is scheduled, the one that counts first at the top, and what was done about it since it began. */
export type Timetable = { entries: readonly Entry[]; byHand?: ByHand; skipped: readonly Skipped[] }
/**
 * Something that was done to the schedule. Each is only about one thing in it, and done twice it is as if done once, so that
 * what two sessions do at the same time goes together. `isNow` if that is on now: then it counts more than what they were
 * dressed in by hand.
 */
export type Step =
  | { is: 'put'; entry: Entry; isNow?: boolean }
  | { is: 'switched'; id: string; isOn: boolean; isNow?: boolean }
  | { is: 'gone'; id: string }
  | { is: 'first'; id: string }
  | { is: 'dressed'; byHand: ByHand }
  | { is: 'undressed' }
  | { is: 'skipped'; skip: Skipped }
  | { is: 'unskipped'; skip: Skipped }
/** The schedule as the store last had it, whatever that is, and what was done to it here and is not in the store yet. */
export type Held = { kept: unknown; steps: readonly Step[] }
/** Something being added to the schedule in the window, or changed if one has its `id` already: its look, which is picked first, and when it is on. `which` says how its days are picked. */
export type Draft = When & { id?: string; look?: { everyone: Everyone; crew?: string }; isPicking: boolean; which: 'every' | 'week' | 'weekend' | 'some' | 'dates' }
/**
 * What the wardrobe shows: which tab, who is being dressed (him, or a mini from 1), and whom a crew is for. With `isActing` it
 * is what he does instead, and `open` has the kinds of that that are unfolded.
 */
export type Shown = {
  isActing?: boolean
  open?: readonly string[]
  tab: 'favourites' | 'crews' | 'sets' | 'hat' | 'clothes' | 'accessory' | 'schedule'
  who: number
  part: 'everyone' | 'him' | 'minis'
}
/** Whether he holds still when less motion is asked for, as the system does, or always moves. */
export type Movement = 'system' | 'always'
/** Whether he comes to a terminal's classic layout while Claude works, and whether he is there just now: not at all, there, or on his way down behind the message box. */
export type Classic = 'off' | 'on'
export type Visit = 'gone' | 'here' | 'leaving'
/** What he is to be made of in a terminal, or `auto` for whatever goes with that. */
export type Material = 'auto' | 'blocks' | 'quarters'
/** Which try at drawing him this is, and whether he is away because the last one failed. */
export type Stage = { take: number; isOff: boolean }

declare module 'claude-code' {
  interface PluginState {
    'busy-clawd': {
      crew: Doing
      stage: Stage
      outfit: Picked | null
      favourites: readonly Everyone[] | null
      unkept: Unkept | null
      /** The same for everything else that is picked, by its key in the store: what was done to it, the oldest first. */
      waiting: { readonly [key: string]: readonly unknown[] }
      window: Shown
      isHere: boolean
      company: number | null
      movement: Movement | null
      classic: Classic | null
      visit: Visit
      style: Material | null
      /** What was ticked or unticked of all he can do, as `Chosen` in `repertoire.ts`. */
      choices: { readonly [what: string]: boolean } | null
      schedule: Held | null
      rings: string
      draft: Draft | null
    }
  }
}
