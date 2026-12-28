import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

/**
 * The one way in which anything that was picked is kept, whatever it is:
 *
 * - It counts here at once, and in the other sessions from their next message.
 * - A session has it in `$.state`, so that whatever is drawn by it is drawn again, and all of them share it in `$.store`, which
 *   may be slow, or out of order. Nothing waits for that, but for the first time that he is drawn.
 * - What the store can't take yet goes on counting here, also after `/clear` and a reload. Every message tries again, and as soon
 *   as anything gets there, so does all the rest.
 * - If there is no telling what was picked, it stays as it is. Rubbish is as if nothing had been.
 * - What several sessions may change at once is kept as what was done to it, and done to whatever is in the store by then.
 *
 * Claude Code only lets an atom be read and written in the file it is made in, and `$` go to nothing but a function that is
 * called by its name. So a keeper never sees either: whoever has one says with `holds` how to get at them.
 */

/** What is known of one thing: as the store last had it, what was done here and isn't in there yet, the oldest first, and the two together, which is what counts. */
export type Known<T, Step> = { kept: unknown; steps: readonly Step[]; now: T }

/** How a keeper gets at what is kept: in the store, and in this session. */
export type Access<T, Step = T> = {
  look: () => Promise<unknown>
  /** The same with its version, and a write that only counts if it still has that one, which says whether it did. */
  lookClosely: () => Promise<{ value?: unknown; version: number }>
  put: (value: unknown, version?: number) => Promise<boolean>
  /** What the session has. */
  read: () => Promise<Pick<Known<T, Step>, 'kept'> & { steps?: readonly Step[] } | null>
  /** Has the session know what counts now, unless it does. It is asked for as it is written, so whichever write lands last has the latest. */
  tell: (latest: () => Known<T, Step>) => Promise<unknown>
  /** What the store didn't have yet before a reload, and how that is written down. */
  left: () => Promise<readonly Step[]>
  writeDown: (latest: () => Known<T, Step>) => Promise<unknown>
}

// ---- Where it is ----

/** What isn't in the store yet, by its key in there. The engine holds it as well, so that a reload loses nothing. */
const waiting = atom({ plugin: 'busy-clawd', key: 'waiting' } as const, {} as { readonly [key: string]: readonly unknown[] })

export const isSame = (one: unknown, other: unknown): boolean => JSON.stringify(one) === JSON.stringify(other)
/** No ticks and no favourites are nothing to tell a session that has none. But that nobody ever picked anything to wear is. */
const isNothing = (now: unknown): boolean => typeof now === 'object' && Object.keys(Object(now)).length === 0

/** With only a key it is held in the store alone, for what nobody picks and nothing is drawn by. `get` and `set` are for its atom. */
export function holds<T, Step = T>($: EngineInterface, key: string, get?: () => Promise<T | null>, set?: (latest: () => T) => Promise<unknown>): Access<T, Step> {
  return {
    look: () => $.store.get(key),
    lookClosely: () => $.store.get(key, { isVersioned: true }),
    put: async (value, version) => {
      if (version !== undefined) return (await $.store.set(key, value as never, { ifVersion: version })).isSet
      await $.store.set(key, value as never)
      return true
    },
    read: async () => {
      const kept = (await get?.()) ?? null
      return kept === null ? null : { kept }
    },
    tell: async latest => {
      const there = await get?.()
      if (there === null ? !isNothing(latest().now) : !isSame(there, latest().now)) await set?.(() => latest().now)
    },
    left: async () => (get === undefined ? [] : (((await read($, waiting))[key] ?? []) as readonly Step[])),
    writeDown: async latest => {
      // Only what can be written down of them.
      const now = (): unknown[] => JSON.parse(JSON.stringify(latest().steps)) as unknown[]
      if (get === undefined || isSame((await read($, waiting))[key] ?? [], now())) return
      await update($, waiting, ({ [key]: _, ...others }) => (now().length === 0 ? others : { ...others, [key]: now() }))
    },
  }
}

// ---- What is known of it ----

/** One of the few there are, whatever was kept or sent: the first, unless it is one of the others. */
export const oneOf =
  <T extends string | number>(options: readonly [readonly [T, string], ...(readonly [T, string])[]]) =>
  (kept: unknown): T =>
    (options.find(([one]) => one === kept) ?? options[0])[0]

/** Tries at writing something while other sessions do the same. */
const TRIES = 20
/** What couldn't be put away, of everything that is kept, to be tried again. */
const stuck = new Set<() => void>()
/** Whether a session has started here, and what has to be forgotten if another one does. */
let hasStarted = false
const forgets: (() => void)[] = []
/** A session starts. Whatever was known before that was of another one, but for what the store doesn't have yet. */
export const startSession = (): void => {
  if (hasStarted) forgets.forEach(forget => forget())
  hasStarted = true
}

/**
 * Keeps one thing. `from` makes sense of whatever is in the store. With `merge` several sessions may change it at once: it does
 * one step to what is kept, and done twice that is as if done once. Without it a step is the whole thing, and the last one
 * counts. `until` is what it is for as long as there is no telling, if that isn't the same as when nothing was ever picked.
 */
export const keeper = <T, Step = T>({ from, merge, until = from(undefined) }: { from: (kept: unknown) => T; merge?: (kept: unknown, step: Step) => unknown; until?: T }) => {
  type At = Access<T, Step>
  const NOTHING: Known<T, Step> = { kept: undefined, steps: [], now: until }
  let known = NOTHING
  const latest = (): Known<T, Step> => known
  /** Whether that is worth anything: the session had it, it was picked here, or the store was asked. */
  let isKnown = false
  const does = (kept: unknown, steps: readonly Step[]): unknown => steps.reduce<unknown>((all, step) => (merge === undefined ? step : merge(all, step)), kept)
  const put = (kept: unknown, steps: readonly Step[]): void => {
    known = { kept, steps, now: from(does(kept, steps)) }
    isKnown = true
  }

  /** After a reload he goes on with what the session has, and with what was done just before. Asked for once. */
  let recalling: Promise<void> | undefined
  const recall = async (at: At): Promise<void> => {
    const [there, left] = await Promise.all([at.read().catch(() => null), at.left().catch(() => [])])
    if (there !== null && !isKnown) put(there.kept, [...(there.steps ?? []), ...known.steps])
    if (left.length > 0) put(known.kept, [...left, ...known.steps])
  }
  forgets.push(() => {
    if (known.steps.length > 0) return
    known = NOTHING
    isKnown = false
    recalling = undefined
  })

  const tell = async (at: At): Promise<void> => void (await Promise.all([at.tell(latest), at.writeDown(latest)]))

  /** How many times it was changed in the store from here: what was looked up before that is old. */
  let turns = 0
  let isPutting = false
  let again = (): void => undefined
  /** Puts away for all sessions what isn't yet, one write at a time, so that the last is the last to get there. */
  const putAway = async (at: At): Promise<void> => {
    if (isPutting || known.steps.length === 0) return
    isPutting = true
    stuck.delete(again)
    const before = turns
    try {
      for (let tries = 0; known.steps.length > 0 && tries < TRIES; ) {
        const { steps } = known
        // Changed as it is now, and only written if it still is: another session may have changed something else.
        const { value, version } = merge === undefined ? { value: undefined, version: undefined } : await at.lookClosely()
        const next = does(value, steps)
        if (!(await at.put(next, version))) {
          tries += 1
          continue
        }
        turns += 1
        put(next, known.steps.slice(steps.length))
      }
    } finally {
      isPutting = false
      if (known.steps.length > 0) stuck.add((again = () => void putAway(at).catch(() => undefined)))
      if (turns !== before) stuck.forEach(tryAgain => tryAgain !== again && tryAgain())
      // What came of it with what others did there meanwhile, if it got there at all. A whole thing is as it was picked, and
      // the session knows that. Since then it may know better: he may have been loaded afresh, and given something else.
      await (turns === before || merge === undefined ? at.writeDown(latest) : tell(at)).catch(() => undefined)
    }
  }

  return {
    /** All that is known of it by now, for where nothing can be waited for. */
    known: latest,
    /** What it is now, as far as anyone here knows. Nothing waits for the store to say. */
    soFar: async (at: At): Promise<T> => {
      // Read whatever is known, or a drawing that goes by it wouldn't hear when it changes.
      const there = await at.read()

      return there === null ? known.now : from(does(there.kept, there.steps ?? []))
    },
    /** The same, but the store is waited for if nobody has asked it yet, and never after that: he turns up as he is first drawn. */
    now: async (at: At): Promise<T> => {
      const there = await at.read()
      if (isKnown) return known.now
      const found: Awaited<ReturnType<At['read']>> | undefined = there ?? (await at.look().then(kept => ({ kept }), () => undefined))
      if (!isKnown && found) put(found.kept, found.steps ?? [])
      isKnown = true

      return known.now
    },
    /** Does this to it from now on: here at once, and in the other sessions from their next message. */
    keep: async (at: At, step: Step): Promise<void> => {
      await (recalling ??= recall(at))
      put(known.kept, [...known.steps, step])
      await tell(at).catch(() => undefined)
      void putAway(at).catch(() => undefined)
    },
    /** Takes over what was last picked, in this session or another. If there is no telling, it stays as it is. */
    lookAgain: async (at: At): Promise<void> => {
      await (recalling ??= recall(at))
      void putAway(at).catch(() => undefined)
      const before = turns
      const found = await at.look().then(kept => ({ kept }), () => undefined)
      // Something put away meanwhile is newer than what was looked up.
      if (found !== undefined && turns === before) put(found.kept, known.steps)
      if (isKnown) await tell(at)
      isKnown = true
    },
  }
}
