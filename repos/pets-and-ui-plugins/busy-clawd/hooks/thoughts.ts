import type { Act } from '../types'
import { during, isIn } from './idles'
import { BLUE, dressed, ease, GRAY, INK, LEFT, LINE, paint, PALE, pick, r, times, within } from './pixels'
import type { Look } from './pixels'
import { isTicked, pick as choose } from './repertoire'
import type { Chosen, Kind, Turn } from './repertoire'

/**
 * What hangs over his head while he thinks: a bubble with a few dots. And now and then, when he has been at it for a while,
 * something silly instead. All times are in tenths of a second.
 */

const mix = (from: number, to: number, p: number): number => from + (to - from) * p
const wave = (t: number, period: number): number => Math.sin((t / period) * Math.PI * 2)
/** Up and down again, once. */
const arc = (t: number, from: number, to: number): number => (t <= from || t >= to ? 0 : Math.sin(((t - from) / (to - from)) * Math.PI))

// ---- The plain one ----

/** Where his thought rises from: near the middle of his head, or beside a hat that is in the way there. */
const risesFrom = (x: number): number => {
  const { hat } = dressed
  let at = x + 22
  while (hat !== undefined && (hat.over(at - hat.x - 1, at - hat.x + 3) > 2 || hat.over(at - hat.x + 1, at - hat.x + 6) > 5)) at -= 1

  return at
}
/** Its two small ones, on their way up from his head. */
const trail = (x: number, y: number, size: number, color: string): void => {
  const from = risesFrom(x)
  if (size > 0.3) r(from + 2, y - 8, 3, 3, color)
  // The smallest one would touch his head, drawn coarsely.
  if (size > 0 && !paint.isCoarse) r(from, y - 4, 2, 2, color)
}
const DOTS = [1, 2, 3, 2] as const
const dot = (x: number, y: number, i: number): void => r(x + 11 + i * 5, y - 16, 3, 3, INK)
/**
 * His thought, just above a head whose top is at `y`. `size` is how much of it is there, from 0 to 1, while it comes up from
 * his head or goes back. Its `dots` come and go one by one, unless there is something else in it.
 */
const bubble = (x: number, y: number, size: number, dots: () => void, color: string = PALE): void => {
  const top = y - 20
  if (size > 0.45) {
    const across = Math.round(12 * ease(size, 0, 1)) * 2
    const tall = Math.round(10 * ease(size, 0, 1))
    const left = x + 6 + Math.round((24 - across) * 0.6)
    r(left, top + 11 - tall, across, tall - 2, color)
    r(left + 2, top + 10 - tall, across - 4, tall, color)
  }
  trail(x, y, size, color)
  if (size >= 1) dots()
}
export const thought = (x: number, y: number, t: number, size: number): void => bubble(x, y, size, () => times(pick(DOTS, Math.floor(t / 8)), i => dot(x, y, i)))

// ---- The silly ones ----

/**
 * How he is at some moment: how far his head goes down, how far he leans and is turned round, how high his arms are, and his
 * feet, one after the other, how far his hands are off the keys, from 0 to 1, if he has any, and where he looks.
 */
export type Daft = { dip?: number; lean?: number; turned?: number; arms?: readonly [number, number]; feet?: readonly [number, number]; offKeys?: number; ex?: number; ey?: number; look?: Look }
/**
 * Where it all is: the left of his thought, the top of his head and how much of the thought there is, as above, and how far
 * down his front shows. `into` is how much he is still in the middle of it, which falls from 1 to 0 as he puts it away, and
 * with that it all turns back into his plain thought. `plain` is how far along that is.
 */
type Spot = { x: number; y: number; size: number; front: number; into: number; plain: number }
export type Silly = Turn & {
  lasts: number
  /** It takes a desk. */
  isAtDesk?: true
  /** The working words of Claude Code that go with it, as the terminal shows them. The desktop app has none. */
  words?: RegExp
  pose: (t: number) => Daft
  /** What is over his head meanwhile, and in front of him. */
  draw: (t: number, spot: Spot) => void
}

/** When his forehead touches down. */
const BONKS = [8, 21, 34] as const
const bonks: Silly = {
  id: 'bonk',
  name: 'Bonks his forehead on the desk',
  lasts: 48,
  still: 35,
  isAtDesk: true,
  words: /^(Smooshing|Kneading|Crunching|Hashing|Befuddling|Puzzling|Flummoxing|Honking)$/i,
  pose: t => {
    const down = BONKS.reduce((sum, at) => sum + ease(t, at - 5, at) - ease(t, at + 3, at + 8) - 0.18 * arc(t, at, at + 2.5), 0)

    return { dip: 7 * down, ey: 1.5 * down, look: down > 0.5 ? 'shut' : 'open' }
  },
  // Every bonk knocks another dot into place.
  draw: (t, { x, y, size, into, plain }) => {
    if (into < 0.5) return thought(x, y, plain, size)
    const many = BONKS.filter(at => t >= at).length
    const hop = BONKS.reduce((sum, at) => sum + arc(t, at, at + 4), 0)
    bubble(x, y, size, () => times(Math.max(1, many), i => r(x + 11 + i * 5, y - 16 - (i === many - 1 ? hop * 2 : 0), 3, 3, INK)))
  },
}

/** When he turns round, from and to. */
const TURNS = [[4, 30], [34, 60]] as const
const turnedBy = (t: number): number => TURNS.reduce((sum, [from, to]) => sum + ease(t, from, to), 0)
const spins: Silly = {
  id: 'spin',
  name: 'Spins slowly round',
  lasts: 64,
  still: 14,
  words: /^(Flibbertigibbeting|Spinning|Swirling|Whirring|Whirlpooling|Orbiting|Twisting|Whisking|Topsy-turvying|Churning)$/i,
  pose: t => {
    const p = turnedBy(t) % 1
    const step = p > 0.03 && p < 0.97 ? Math.floor(t / 3) % 2 : -1

    return { turned: p < 0.5 ? p * 48 : (p - 1) * 48, ex: 0, ey: 0, feet: [step === 0 ? 1 : 0, step === 1 ? 1 : 0], offKeys: during(t, 0, 64) }
  },
  // His dots go round with him.
  draw: (t, { x, y, size, into, plain }) => {
    if (into < 0.5) return thought(x, y, plain, size)
    const gone = turnedBy(t) * 18
    bubble(x, y, size, () => within(x + 8, y - 20, x + 28, y - 10, () => times(4, i => r(x + 5 + ((i * 6 + gone + 6) % 24), y - 16, 3, 3, INK))))
  },
}

/** How long a dot is in the air, and how long each waits for the one before it. */
const [FLIES, NEXT_ONE] = [9, 6] as const
const juggles: Silly = {
  id: 'juggle',
  name: 'Juggles his three dots',
  lasts: 78,
  still: 34,
  words: /^(Juggling|Prestidigitating|Razzle-dazzling|Razzmatazzing|Orchestrating|Choreographing|Tomfoolering|Shenaniganing)$/i,
  pose: t => {
    const has = during(t, 2, 76, 5)
    // A hand gives a little as it catches one, and goes up with it.
    const throws = (side: number): number => 3 * has + 1.5 * has * wave(t + side * FLIES - 3, FLIES * 2)

    return { arms: [throws(0), throws(1)], ex: 2.4 * has * wave(t, FLIES * 2), ey: -1, offKeys: during(t, 0, 78) }
  },
  draw: (t, { x, y, size, into }) => {
    const has = during(t, 0, 78, 7) * into
    bubble(x, y, size * (1 - has), () => times(3, i => dot(x, y, i)))
    if (has === 0) return
    const [side, top] = paint.head
    times(3, i => {
      const round = (t + i * NEXT_ONE) / FLIES
      const u = round % 1
      const isBack = Math.floor(round) % 2 === 1
      const across = isBack ? 1 - u : u
      const big = 3 * size
      // Out of the bubble, over his head from hand to hand, and back into it.
      const [a, b] = [mix(x + 11 + i * 5, side - 4 + across * 29, has), mix(y - 16, top + 5 - 88 * u * (1 - u), has)]
      // Drawn coarsely they are a little bigger, and keep their shape on the way.
      if (paint.isCoarse) r(2 * Math.round(a / 2), 2 * Math.round(b / 2), 4 * size, 4 * size, PALE)
      else r(a, b, big, big, PALE)
    })
  },
}

/** The way his thread goes, by the top left of his head: down out of the bubble, over his forehead, and round and round him. */
const THREAD: readonly (readonly [x: number, y: number, long: number, isDown?: true])[] = [
  [16, -11, 5, true], [16, -6, 8], [24, -6, 5, true], [18, -1, 7], [11, 0, 7], [4, 1, 7], [-2, 2, 6], [-3, 2, 6, true],
  [-3, 8, 8], [5, 9, 7], [12, 10, 7], [19, 11, 8], [26, 9, 2, true], [19, 9, 7], [12, 10, 7], [5, 11, 7], [-3, 12, 8],
  [-3, 13, 2, true], [-2, 14, 8], [6, 13, 7],
]
/** Which of those go from right to left. */
const isLeftward = (i: number): boolean => (i >= 3 && i <= 6) || (i >= 13 && i <= 16)
/** Drawn coarsely it is twice as thick, so it only goes round him twice, over and under his eyes. The fourth goes to the left. */
const THICK_THREAD: typeof THREAD = [[16, -12, 6, true], [16, -6, 8], [24, -6, 8, true], [0, 0, 26], [-2, 0, 12, true], [-2, 10, 28]]
const longOf = (thread: typeof THREAD): number => thread.reduce((sum, [, , long]) => sum + long, 0)
const tangles: Silly = {
  id: 'tangle',
  name: 'Gets tangled in his thought',
  lasts: 74,
  words: /^(Noodling|Bamboozling|Canoodling|Discombobulating|Unravell?ing|Reticulating|Wrangling|Finagling|Fiddle-faddling|Slithering)$/i,
  pose: t => ({ lean: 1.4 * during(t, 26, 50, 3) * wave(t - 26, 8), ex: isIn(t, 4, 12) ? 3 : isIn(t, 12, 20) ? -3 : 2 * during(t, 24, 52, 3) * wave(t - 26, 8), ey: isIn(t, 4, 24) ? 1 : 0, look: isIn(t, 30, 33) || isIn(t, 46, 50) ? 'shut' : 'open' }),
  draw: (t, { x, y, size, front, into, plain }) => {
    const out = (ease(t, 3, 26) - ease(t, 52, 70)) * into
    if (out === 0) return thought(x, y, plain, size)
    // One dot after another is pulled out into the thread.
    bubble(x, y, size, () => times(Math.round(3 * (1 - Math.min(1, out * 1.6))), i => dot(x, y, i)))
    const [side, top] = paint.head
    const [thread, thick] = paint.isCoarse ? [THICK_THREAD, 2] : [THREAD, 1]
    let left = longOf(thread) * out * size
    within(-20, 0, 100, top + front, () =>
      thread.forEach(([a, b, long, isDown], i) => {
        const some = Math.min(long, left)
        left -= long
        if (some <= 0) return
        if (isDown === true) r(side + a, top + b, thick, some, PALE)
        else r(side + a + ((paint.isCoarse ? i === 3 : isLeftward(i)) ? long - some : 0), top + b, some, thick, PALE)
      }))
  },
}

/** When he blows, and when it pops. */
const PUFFS = [[4, 12], [15, 23], [26, 34]] as const
const POPS = 42
const blows: Silly = {
  id: 'blow',
  name: 'Blows it up until it pops',
  lasts: 66,
  still: 24,
  words: /^(Percolating|Fermenting|Leavening|Proofing|Billowing|Bloviating|Pontificating|Incubating|Hullaballooing)$/i,
  pose: t => ({ dip: PUFFS.reduce((sum, [from, to]) => sum - 1.4 * arc(t, from - 3, from + 1) + 1.6 * arc(t, from, to), 0) + 2 * arc(t, POPS, POPS + 6), ex: 1, ey: isIn(t, 2, POPS) ? -1 : 0, look: isIn(t, POPS, POPS + 4) ? 'shut' : 'open' }),
  draw: (t, { x, y, size, into, plain }) => {
    if (t >= POPS) {
      const late = t - POPS
      // Soft little pieces of it drift apart, and the next one is on its way.
      if (late < 7 && into > 0.5) {
        ;([[-20, -4], [-13, -9], [-2, -11], [10, -9], [18, -3], [-9, 4], [9, 5]] as const).forEach(([dx, dy]) => {
          const [far, big] = [0.75 + 0.05 * late, late < 3 ? 3 : late < 5 ? 2 : 1]
          r(x + 18 + dx * far, Math.max(0, y - 11 + dy * far + late * 0.4), big, big, PALE)
        })
      }
      return thought(x, y, plain, size * mix(1, ease(t, POPS + 7, POPS + 17), into))
    }
    // Called away, he lets the air out as it goes back into his head.
    const full = (PUFFS.reduce((sum, [from, to]) => sum + ease(t, from, to), 0) / 3) * into * size
    if (full === 0) return thought(x, y, plain, size)
    const there = ease(size, 0, 1)
    const quivers = t > PUFFS[2][1] ? 0.6 * wave(t, 3) * into : 0
    const across = 2 * Math.round(12 * there + 9 * full + quivers)
    // As big as there is room for: up to the top, and down to his head.
    const [top, low] = [Math.max(0, y - 10 - Math.round(10 * there + 5 * full)), y - 10 + Math.round(7 * full - quivers)]
    const left = x + 6 + Math.round(14.4 * (1 - there) - 9 * full - quivers)
    if (full < 0.6) trail(x, y, size, PALE)
    if (across < 7) return
    r(left, top + 3, across, low - top - 6, PALE)
    r(left + 1, top + 1, across - 2, low - top - 2, PALE)
    r(left + 3, top, across - 6, low - top, PALE)
    const middle = Math.round((top + low) / 2) - 1
    if (size >= 1) times(3, i => r(x + 16.5 + (i - 1) * (5 + 2 * full), middle, 3, 3, INK))
  },
}

/** Where drops fall, from the left of his thought, and when each begins. */
const DROPS = [[9, 0], [25, 3], [15, 5], [5, 7], [21, 9], [29, 2], [11, 6]] as const
const FALLS = 11
const SOAKS = [14, 58] as const
const rains: Silly = {
  id: 'rain',
  name: 'Gets rained on',
  lasts: 80,
  still: 45,
  words: /^(Marinating|Drizzling|Precipitating|Misting|Infusing|Stewing|Simmering|Brewing|Thundering|Nebulizing)$/i,
  pose: t => ({ ex: isIn(t, 8, 20) ? 1 : 0, ey: isIn(t, 8, 20) ? -2 : isIn(t, 20, 60) ? 1 : 0, look: isIn(t, 22, 60) ? 'shut' : 'open', dip: 1.5 * during(t, 20, 62, 4), lean: 1.6 * during(t, 63, 74, 3) * wave(t - 63, 4) }),
  draw: (t, { x, y, size, into, plain }) => {
    const dark = during(t, 2, 76, 12) * into
    if (dark === 0) return thought(x, y, plain, size)
    // It goes gray from below, and gets a hump, as clouds have.
    const cloud = (color: string, dots: number): void => {
      const hump = Math.min(y - 20, Math.round(3 * dark))
      if (size >= 1 && hump > 0) r(x + 12, y - 20 - hump, 9, hump, color)
      bubble(x, y, size, () => times(dots, i => dot(x, y, i)), color)
    }
    cloud(PALE, Math.round(3 * (1 - Math.min(1, dark * 2))))
    // Beside a wide hat the two small ones rise further to the left.
    within(x - LEFT, y - Math.round(24 * dark), x + 36, y, () => cloud(GRAY, 0))
    // Called away, it lets the last of them fall.
    const now = t + FALLS * (1 - into)
    const [side, top] = paint.head
    DROPS.forEach(([dx, after]) => {
      const u = (now - SOAKS[0] - after) % FALLS
      const began = now - u
      if (now < SOAKS[0] + after || began > Math.min(t, SOAKS[1])) return
      const at = x + dx
      const isOnHim = at > side - 2 && at < side + 25
      const ground = isOnHim ? top - (dressed.hat?.over(at - side, at - side + 1) ?? 0) : top + 16
      const fallen = y - 10 + 34 * (u / FALLS) ** 1.6
      // Drawn coarsely, one right under the cloud would only make that longer.
      if (paint.isCoarse && fallen < y - 4) return
      if (fallen + 3 <= ground) r(at, fallen, 1, 3, BLUE)
      // It breaks up on his head.
      else if (isOnHim && fallen < ground + 3) [-1, 1].forEach(way => r(at + way, ground - 1, 1, 1, BLUE))
    })
  },
}

export const SILLIES: readonly Silly[] = [bonks, spins, juggles, tangles, blows, rains]
export const SILLY: Kind<Silly> = { id: 'silly', title: 'Lost in thought', when: 'Now and then, in a long think', mayBeNone: true, without: 'He only thinks.', turns: SILLIES }

/**
 * Which of those that are ticked to do for a working word, by its place in the list: the one that goes with it, if he can do
 * that where he is, or else any that he can. Without a word, as in the desktop app, it is any as well.
 */
export const sillyFor = (act: Act, word = '', chosen: Chosen = {}, random = Math.random): number | undefined => {
  const can = (one: Silly): boolean => act === 'think' || one.isAtDesk !== true
  const named = SILLIES.find(one => one.words?.test(word) === true && can(one) && isTicked(SILLY, one, chosen))
  const one = named ?? choose(SILLY, chosen, undefined, can, random)

  return one && SILLIES.indexOf(one)
}
/** How often he does one of them, once he has thought for a while. */
const SOMETIMES = 1 / 6
/** Which one it is to be for the think he has just begun, if any. */
export const maybeSilly = (act: Act, word?: string, chosen?: Chosen, random = Math.random): number | undefined => (random() < SOMETIMES ? sillyFor(act, word, chosen, random) : undefined)
