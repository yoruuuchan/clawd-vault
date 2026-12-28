import type { Doing, Everyone, Look, Mail, Shell, Spent } from '../types'
import { ARRIVALS } from './arrivals'
import { isAtDrinks, LEAVES_IN, STILL_BAR, TOASTED } from './bar'
import { canGetOff, canLookUp, GIVES_OUT, isGesturing, LAST_PRESS, ROUND, shakeAt, SHAKES, showsEnd, sitsStill, STOPS_SHAKING, THROUGH, TRY } from './cases'
import type { LeftOn, Press } from './cases'
import { holdsWork, isReading, LETTER, MESSAGE } from './mail'
import type { Plane, Reading, Show } from './mail'
import { IDLE, IDLES, OWN } from './idles'
import { BEFORE_KEY, CLEARS, CLOCK_COMES, FULL_PAGE, isTyping, LIES, LOOKS_AGAIN, STILL_ASLEEP, STILL_PAGE, WAKES, WAKES_ON_BOX } from './nap'
import { isTicked, pickPlace, tickedOf } from './repertoire'
import type { Chosen, Kind } from './repertoire'
import { CHEER, computerAt, handsRest, HEIGHT, HELPER_WIDTH, isScreenAct, JUMP, MOST_HELPERS, restOf } from './scenes'
import type { Between, Helper, Idle, Scene, Shown } from './scenes'
import { isTwelve, QUIET, untilText } from './spent'
import { SEATS, TINY_HEIGHT, TINY_HOPS, TINY_SHRUGS } from './tiny'
import type { Tiny } from './tiny'
import { SILLIES, SILLY } from './thoughts'
import { isSameLook, NOBODY, NOTHING } from './wardrobe'

/** He moves thirty times a second, and does everything else at a third of that. */
export const FRAME_MS = 33
export const FRAMES_PER_TICK = 3
/**
 * The app gives his frame the computer's lowest priority, and takes him away when a drawing it asked for isn't back within
 * two seconds. So when his ticks come this late, in milliseconds, he holds still, and asks for no drawing until they have
 * been on time for a while.
 */
const LATE = 400
const ON_TIME_FOR = 600
/** Told the time at every tick, says whether they are on time. Ticks that piled up come all at once, and don't count as that. */
export const timekeeper = (start: number): ((now: number) => boolean) => {
  let heardAt = start
  let lateAt = Number.NEGATIVE_INFINITY

  return now => {
    if (now - heardAt > LATE) lateAt = now
    heardAt = now
    return now - lateAt >= ON_TIME_FOR
  }
}

/** Tenths of a second each scene stays up at least, so quick steps don't make him flicker. */
const LEAST_THINKING = 8
const LEAST_WORKING = 15
const LEAST_DONE = 12
const DONE_FOR = 28
/** How long he stays at his desk once a response is over, in case another message is already waiting. */
export const LINGER = 10
/** How long he waits at his desk after an interruption before he gets up, in tenths of a second. */
export const PAUSE_FOR = 300
const ASLEEP_AFTER = 3000
/** Tenths of a second until he first finds something to do, counted from the end of a response, and between one and the next. */
const FIRST_IDLE = 40
const IDLE_GAP = 400
/** Tenths of a second he only thinks before he does something silly, if he is to, and after it before he does it again. */
const FIRST_SILLY = 40
const SILLY_GAP = 200
/** He does this many other things before he does the same one again, or half of what is ticked if that is less. */
const REMEMBERS = 12

/** Frames each move takes: popping up, ducking down behind the message box, and walking along. */
const RISE = 13
export const DUCK = 8
const WALK = 21
/**
 * Frames he has at most to finish what he is in the middle of before he does something else: a hop to land, a line to be
 * written. Then how many it takes to put away what he was passing the time with, for his thought to come or go, and for
 * the next screen to come down over the last one.
 */
export const FINISH = 15
const PUT_AWAY = 12
const ALOFT = 6
export const COVER = 6
/** How far down hides a helper, also with something on its head, and how many frames it waits for the one before it to be on its way up. */
const HELPER_HEIGHT = 16
const DRESSED_HEIGHT = 28
const APART = 4
/** Frames a tiny one takes to come up from behind its mini's laptop. */
const TINY_RISE = 10
/** A helper whose work came to nothing goes down more slowly, and when several do at once, each starts a little after the last. */
const SLOWLY = 0.55
const STAGGER = 2
/** Frames he watches the signal get through, once it does. */
const GETS_THROUGH = 24
/** Frames his screen takes to go off, and his nightcap or his cocoa to come and to go. */
const GOES_OFF = 15
const DON = 18
const DOFF = 14
/** Frames his clock takes to come up, and how much faster it goes: before he is off to anything else. */
const CLOCK_UP = 15
const CLOCK_GOES = 1.5
/** How far down hides the little terminal he left on, and tenths of a second he has been up from his desk before it comes. */
const TERMINAL_HEIGHT = 26
const LEAVES_ON = 7
/** For how many tenths of a second it is still worth showing him how a command went that ended while he was at his desk. */
const IS_NEWS = 100
/** Frames the laptop he sits on takes to come up under him and to sink away, or to do so with something waiting, and he to sit down. */
const COMES_UP = 26
const SINKS = 30
const SINKS_FAST = 16
const SITS_DOWN = 9
/** Where in a round he starts when he comes up from his desk with it, and how much faster he goes when something waits. */
const FROM_DESK = 39
const HURRIES = 1.5
/** What he is busy with before he can stand about after a response, in tenths of a second: lingering, changing seat, then celebrating. */
const WINDING_DOWN = LINGER + Math.round((DUCK + RISE) / FRAMES_PER_TICK) + DONE_FOR

/** Tenths of a second a blink lasts, and the least and most between two. One in five is a double. */
const BLINK = 2
const BLINK_GAP = [30, 70] as const
const DOUBLE_GAP = 2
const DOUBLES = 0.2

/** Someone's eyelids: how long they stay shut, how long until the next blink, and whether that one is a second. */
type Lids = { shut: number; next: number; isSecond: boolean }
const gap = (): number => BLINK_GAP[0] + Math.floor(Math.random() * (BLINK_GAP[1] - BLINK_GAP[0] + 1))
const lids = (): Lids => ({ shut: 0, next: gap(), isSecond: false })
/** Everyone blinks in their own time, never quite evenly. */
const blink = (eyes: Lids): void => {
  if (eyes.shut > 0) {
    eyes.shut -= 1
    return
  }
  eyes.next -= 1
  if (eyes.next > 0) return
  const isDouble = !eyes.isSecond && Math.random() < DOUBLES
  Object.assign(eyes, { shut: BLINK, next: isDouble ? DOUBLE_GAP : gap(), isSecond: isDouble })
}

/** How many looks his helpers go by. */
export const LOOKS = 5
/**
 * The look the next one gets: the first that nobody there has or, once they are all taken, that the fewest have, and rather
 * that of someone on the way out than of someone who `stays`. One it `had` before it gets again if it may.
 */
export const nextLook = (stays: readonly number[], leaves: readonly number[] = [], had?: number): number => {
  const many = Array.from({ length: LOOKS }, (_, look) => [...stays, ...stays, ...leaves].filter(one => one === look).length)
  const fewest = Math.min(...many)

  return had !== undefined && many[had] === fewest ? had : many.indexOf(fewest)
}
/**
 * A helper on the move: how far it has come up, walked and ducked, in frames, and between which places. One that `awaits` a
 * message stays down until it gets there. `changing` is how far it is with going down and coming up in something else.
 * `isTall` is one with something on its head, or on its laptop, so that it has further to go.
 */
export type Mini = Helper & { from: number; to: number; risen: number; walked: number; ducked: number; lids: Lids; awaits?: boolean; look: number; wears: Look; changing?: number; isTall?: boolean }
export const newMini = ({ doing, helpers, tiny, wants }: Pick<Live, 'doing' | 'helpers' | 'tiny' | 'wants'>, id: number): Mini => {
  const place = helpers.length
  const look = doing.looks?.find(one => one.id === id)?.look ?? nextLook(helpers.filter(({ leaving }) => leaving === undefined).map(({ look }) => look), helpers.filter(({ leaving }) => leaving !== undefined).map(({ look }) => look))

  // One that sat with another before goes on where it was.
  return { id, age: tiny.find(one => one.id === id)?.age ?? 0, place, from: place, to: place, risen: 0, walked: WALK, ducked: 0, isHidden: true, lids: lids(), look, wears: wants.minis[look] ?? NOTHING }
}
/** One on its mini's laptop: how far it has come up and gone down, in frames, and whether it only goes because its mini does. */
export type Small = Tiny & { risen: number; ducked: number; lids: Lids; isSwept?: boolean }
const newSmall = ({ id, of }: { id: number; of: number }): Small => ({ id, of, age: 0, risen: 0, ducked: 0, drop: TINY_HEIGHT, lids: lids() })
export type Live = {
  doing: Doing
  wanted: Scene
  scene: Scene
  since: number
  /** How far into that tenth of a second he is, for the jump. */
  part: number
  isTicked?: boolean
  computer: number
  /** How far along his hands are, and whether they have stopped so he can move on. */
  beat: number
  isResting?: boolean
  /** Whether he is to keep his hands free for a moment, from the next place they can stop, because someone clicked him. */
  isLookingUp?: boolean
  /** Frames he has been finishing off, once there is something else for him to do. */
  finishing?: number
  /** Frames his thought or his snores have been coming, or have left to go. */
  aloft: number
  /** The last screen, while the next comes down over it, and for how many frames it has. */
  cover?: { from: Shown | undefined; for: number }
  helpers: Mini[]
  /** The agents of his agents, each with a place on the laptop of its mini, or waiting for one. */
  tiny: Small[]
  /** How many of them may stand beside him at most, however much room there is. */
  most: number
  /** Which of all he can do is ticked. */
  chosen: Chosen
  lids: Lids
  /** What he has on, and the two beside him at the bar, what everyone is to have on, and whether he is about to change or changing. */
  outfit: Look
  guests: readonly [Look, Look]
  wants: Everyone
  isChanging?: boolean
  /** Frames his screen has been going off, and how far his nightcap and his cocoa have come, each from 0 to 1. */
  off?: number
  cap: number
  cocoa: number
  /**
   * Out of usage: the time of day, in milliseconds, and whether it is counted to twelve, as whoever draws him says; what his clock shows, and how many frames it has
   * come up; and once it rings, for how many tenths of a second, and whether there is still no usage then, so that he goes on.
   */
  now: number
  isTwelve: boolean
  alarm?: Spent
  clock: number
  rung?: number
  isAgain?: boolean
  /** The little terminal he left on: frames it has been coming up and going down, and how long it has been there. */
  leftOn?: { risen: number; ducked: number; age: number; over?: number; how: Shell }
  /** How a command went that ended while it wasn't there, and tenths of a second since then. He has yet to be shown. */
  ended?: { how: Shell; age: number }
  /** How far he is with pressing batches on the laptop, while the conversation is compacted. */
  press?: Press
  /** Tenths of a second he has been sitting on at his desk with the response over. */
  lingered: number
  /** How he is turning up, how many frames into it he is, and for how many the app hasn't kept up. */
  arriving?: { which: number; t: number; held: number }
  /**
   * How many times Claude wouldn't do something, as far as he knows, and his shaking his head at the last: for how many
   * frames he has had it to do, how many he is into it, and how many he has been leaving off for something else.
   */
  refusals: number
  shake?: { age: number; t: number; stops?: number }
  /** Frames into ducking down here and popping up at another seat. */
  swap?: number
  shown?: Shown
  /**
   * Messages, which `post.ts` looks after: those that wait, for how long, and the last he has heard of; how many frames he
   * has been stopping for one, the one he is at, and how much of this scene's time they have had; and the planes in the
   * air. `last` is which way the last message to a helper went, and the last letter. `letter` is what Claude was last seen
   * doing since the last letter, and whether he has it behind him. `isMinding` is while he waits for the last of it before he
   * celebrates.
   */
  post: { waiting: { mail: Mail; age: number }[]; seen: number; last: { message: string; letter: string }; goingTo?: Scene; letter?: { act: Scene; isBehind: boolean } }
  stop?: number
  show?: Show
  mailed: number
  planes: Plane[]
  isMinding?: boolean
  /** What he is passing the time with, how many frames he has been putting it away, how long until the next, and what he did lately. */
  idle?: Idle & { away?: number }
  /** The silly thing he does as he thinks, how long he has been at it, for how many frames he has been putting it away, and how long until the next. */
  silly?: { which: number; t: number; away?: number }
  untilSilly: number
  untilIdle: number
  lately: number[]
  /** Which way he celebrates, or none if he only smiles. */
  cheer?: number | undefined
}

/** Starts off quickly, goes a touch too far and settles. */
const popUp = (p: number): number => 1 + 2.4 * (p - 1) ** 3 + 1.4 * (p - 1) ** 2
const duck = (p: number): number => p * p
/** How far down someone is, from 0 to 1, so many frames into ducking and popping up again. */
const downAt = (frames: number): number => (frames < DUCK ? duck(frames / DUCK) : 1 - popUp((frames - DUCK) / RISE))
const stroll = (p: number): number => (1 - Math.cos(p * Math.PI)) / 2

/** How long he takes to celebrate, and nothing if he only smiles. */
const cheersFor = ({ cheer }: Live): number => CHEER.turns[cheer ?? -1]?.lasts ?? 0
const leastFor = (scene: Scene): number => {
  if (scene === 'think' || scene === 'ponder') return LEAST_THINKING
  if (scene === 'done') return LEAST_DONE

  return isScreenAct(scene) ? LEAST_WORKING : 0
}
const hasThought = (scene: Scene): boolean => scene === 'think' || scene === 'ponder'
/** Whether something hangs over his head, a thought or his snores, and how far it comes. */
const hasAloft = (scene: Scene): boolean => hasThought(scene) || scene === 'sleep'
const fullAloft = (scene: Scene): number => (hasAloft(scene) ? ALOFT : 0)
/** Where a scene has him: at one of the computers, or -1 for standing about. */
export const seatOf = (scene: Scene, computer: number): number => (scene === 'think' || scene === 'pause' || scene === 'lost' || scene === 'nap' || isScreenAct(scene) ? computer : -1)
/** What there is to see him at for what he was told: out of usage that depends on what he does meanwhile, and on where he was. */
const sceneOf = ({ act, spent }: Doing): Scene => {
  if (act !== 'spent' || spent === undefined) return act
  if (spent.how === 'slump') return spent.isAtDesk ? 'nap' : 'flop'

  return spent.how === 'bar' ? 'bar' : 'spent'
}
/** Whether that is one of the things he does out of usage. */
export const isSpent = (scene: Scene): boolean => scene === 'spent' || scene === 'nap' || scene === 'flop' || scene === 'bar'
/** Whether he is at one of them, or has dozed off over it in his nightcap. */
const isOutOfUsage = ({ scene, cap }: Live): boolean => isSpent(scene) || (scene === 'sleep' && cap > 0)
/** Whether he lies there asleep. */
export const isNapping = ({ scene }: Live): boolean => scene === 'nap' || scene === 'flop'
export const isSameSeat = (live: Live): boolean => seatOf(live.scene, live.computer) === seatOf(live.wanted, live.doing.computer)
/** Which of his idles is a stretch. */
const STRETCHES = IDLES.findIndex(({ name }) => name === 'Stretches')
/** Whether he only goes down to put something else on, and comes up at the same thing again. */
const isDressing = (live: Live): boolean => live.isChanging === true && live.wanted === live.scene && isSameSeat(live)
/** Whether he has wandered off out of his own place, to where the minis would be. */
export const isAway = ({ idle }: Live): boolean => idle !== undefined && idle.away === undefined && (IDLES[idle.which]?.at?.(idle.t, idle.free ?? 0) ?? 0) < -OWN
/** Whether he is off there, or has yet to go: nobody comes up where he would walk right into them. */
const needsTheirPlace = ({ idle }: Live): boolean => {
  const { at, lasts } = IDLES[idle?.which ?? -1] ?? { lasts: 0 }
  if (idle === undefined || idle.away !== undefined || at === undefined) return false

  return Array.from({ length: Math.max(0, lasts - idle.t) }, (_, i) => at(idle.t + i, idle.free ?? 0)).some(dx => dx < -OWN)
}
/** Whether he is on his feet, and not on his way down to his desk. */
const isOnFeet = (live: Live): boolean => seatOf(live.scene, 0) === -1 && (live.swap === undefined || live.swap >= DUCK || isDressing(live) || (isSameSeat(live) && isAway(live)))
/** Whether the little terminal is still showing how its command went, and going to his desk would take it away. */
const isShowingEnd = ({ leftOn, scene, wanted }: Live): boolean =>
  leftOn?.over !== undefined && leftOn.over < showsEnd(leftOn.how) && seatOf(scene, 0) === -1 && seatOf(wanted, 0) !== -1
/**
 * Whether he has to stay as he is a little longer: he has only just started, the response may not really be over, he is
 * shaking his head, or his screen was going off and has to come back on.
 */
const isHeld = (live: Live): boolean =>
  live.since + live.mailed < leastFor(live.scene) || live.isMinding === true || (live.lingered > 0 && live.lingered < LINGER) || isShowingEnd(live) || isShaking(live) || (live.off !== undefined && !isSpent(live.wanted))
/** Whether he couldn't get through and now does, rather than having given up. */
export const isThrough = ({ scene, wanted }: Live): boolean => scene === 'stuck' && wanted !== 'stuck' && (wanted === 'think' || isScreenAct(wanted))
/** Whether he is shaking his head just now. */
export const isShaking = ({ shake }: Live): boolean => shake !== undefined && shake.t > 0
/** Whether there is nothing else for him to do once he is off his laptop, so that he may take his time. */
const isUnhurried = ({ wanted }: Live): boolean => wanted === 'idle' || isSpent(wanted) || wanted === 'pause' || wanted === 'lost'
/** Whether he is done on his laptop: back on his feet with it out of sight, or at a point where he can duck down with it. */
const isOffLaptop = (live: Live): boolean => {
  const { press, wanted } = live
  if (press === undefined || press.up < 1) return press === undefined || seatOf(wanted, 0) !== -1 || (press.up === 0 && press.sat === 0)

  return seatOf(wanted, 0) !== -1 && (isUnhurried(live) ? press.isLast === true && press.p >= LAST_PRESS : canGetOff(press.p))
}
/** Whether he only sits there, with nothing on its way: between one press and the next. */
const isSeated = ({ scene, swap, finishing, press }: Live): boolean =>
  scene === 'compact' && swap === undefined && finishing === undefined && press !== undefined && press.up === 1 && press.sat === 1
/** Whether he only sits there on his laptop, with nothing on its way: between one press and the next. */
export const isSittingStill = (live: Live): boolean => isSeated(live) && sitsStill(live.press?.p ?? 0)
/** Whether he has a moment to look up from it at whoever clicked him. */
export const hasMoment = (live: Live): boolean => isSeated(live) && canLookUp(live.press?.p ?? 0)
/** Whether nothing he was at is left half done. */
export const isFinished = (live: Live): boolean => {
  if (live.cover !== undefined || live.idle !== undefined || live.silly !== undefined || live.cocoa > 0 || ((live.cap > 0 || live.clock > 0) && live.wanted !== 'sleep')) return false
  // Woken by his clock he is up already.
  if (live.scene === 'nap' || live.scene === 'flop' || live.scene === 'bar') return live.rung !== undefined && live.rung >= wakesIn(live) ? true : (live.finishing ?? 0) >= PUT_AWAY
  if (hasAloft(live.scene)) return live.aloft === 0
  if (live.scene === 'done') return live.since >= cheersFor(live)

  return !isScreenAct(live.scene) || (live.isResting === true && (live.shown === undefined || restOf(live.shown) === live.shown.t))
}

/** Puts something else on his screen, over what was there. */
const show = (live: Live, shown: Shown | undefined): void => {
  live.cover = { from: live.shown, for: 0 }
  if (shown === undefined) delete live.shown
  else live.shown = shown
}
/** Puts his own last work on his screen, unless it is there already: an empty prompt if he has done none. */
const recall = (live: Live): void => {
  const { task } = live.doing
  if (live.shown?.act !== (task ?? undefined)) show(live, task === null ? undefined : { act: task, t: 100 })
  if (live.shown !== undefined) live.shown.t = restOf(live.shown)
}
/** The two who come to the bar with him wear what the first two minis do. */
const guestsOf = ({ minis: [first, second] }: Everyone): Live['guests'] => [first, second]
export const change = (live: Live): void => {
  live.guests = guestsOf(live.wants)
  const wasOut = isOutOfUsage(live)
  // Woken by his clock, he has a good stretch first. After the bar he is wide awake.
  const isWoken = live.rung !== undefined && live.wanted === 'idle' && live.scene !== 'bar'
  // However long he took to finish comes out of what follows, so his first idle, getting up and falling asleep are no later.
  const took = live.scene === 'compact' ? 0 : Math.round((live.finishing ?? 0) / FRAMES_PER_TICK)
  live.untilIdle = Math.max(0, FIRST_IDLE - (live.scene === 'done' ? WINDING_DOWN : took))
  // His hands go on from where they stopped, if it is the same computer.
  live.beat = live.computer === live.doing.computer ? (handsRest(live.scene, live.computer, live.beat) ?? 0) : 0
  live.scene = live.wanted
  live.computer = live.doing.computer
  live.since = live.scene === 'pause' || live.scene === 'lost' || live.scene === 'idle' ? took : 0
  live.aloft = live.mailed = 0
  live.untilSilly = Math.max(0, FIRST_SILLY - took)
  delete live.idle
  delete live.silly
  delete live.finishing
  delete live.isResting
  delete live.cover
  delete live.off
  delete live.rung
  delete live.isAgain
  if (!wasOut || !isOutOfUsage(live)) live.clock = 0
  if (isWoken) live.idle = { which: STRETCHES, t: 0, free: 0 }
  if (live.scene === 'nap') show(live, { act: 'zeds', t: BEFORE_KEY })
  if (live.scene === 'done') live.cheer = pickPlace(CHEER, live.chosen, CHEER.turns[live.cheer ?? -1]?.id)
  if (isScreenAct(live.scene) && live.shown?.act !== live.scene) show(live, { act: live.scene, t: 0 })
  // Once he has given up, what he sees is still that he didn't get through.
  if (live.scene === 'lost' && live.shown?.act !== 'stuck') show(live, { act: 'stuck', t: 0 })
  // From his desk he comes up sitting on it, and on his feet it comes up under him.
  if (live.scene === 'compact') live.press = { n: (live.press?.n ?? -1) + 1, ...(live.swap === undefined ? { p: 0, up: 0, sat: 0 } : { p: FROM_DESK, up: 1, sat: 1 }) }
  // The signal keeps time with his hands.
  if (live.scene === 'stuck' && live.shown !== undefined) live.shown.t = live.beat
  // He thinks over the last thing he really did, even one too quick to have been shown.
  if (live.scene === 'think' || live.scene === 'pause') recall(live)
  // Out of sight, or on his feet, there is no screen to see changing.
  if (live.swap !== undefined || seatOf(live.scene, 0) === -1) delete live.cover
}

/** The first place that nobody has on the laptop of the mini with this number. */
const freeSeat = ({ tiny }: Live, of: number): number | undefined =>
  Array.from({ length: SEATS }, (_, seat) => seat).find(seat => !tiny.some(one => one.of === of && one.seat === seat))
/** Which way it went last if there have been so many, so that they go on taking turns. */
const lastOf = ({ turns }: Kind, many: number): string => turns[(many + turns.length - 1) % turns.length]?.id ?? ''
/** Everyone already in place, for when he is first drawn. */
export const begin = (doing: Doing, everyone: Everyone = NOBODY, arrives?: number, most = MOST_HELPERS, chosen: Chosen = {}, now = doing.spent?.from ?? 0): Live => {
  // A celebration that is already over isn't played again when he is redrawn.
  const wanted = doing.act === 'done' ? 'idle' : sceneOf(doing)
  // Once he has arrived he gets on with whatever there is to do.
  const isArriving = arrives !== undefined && ARRIVALS[arrives] !== undefined
  const scene = isArriving ? 'idle' : wanted
  // Nor is a message from before. Each kind goes on taking turns from how many there have been.
  const seen = doing.mail?.at(-1)?.id ?? 0
  const post = { waiting: [], seen, last: { message: lastOf(MESSAGE, seen), letter: lastOf(LETTER, seen) } }
  const live: Live = { doing, wanted: scene, scene, since: 0, part: 0, beat: 0, aloft: 0, cap: 0, cocoa: 0, now, isTwelve: isTwelve(), clock: 0, lingered: 0, computer: doing.computer, helpers: [], tiny: [], most, chosen, lids: lids(), outfit: everyone.him, guests: guestsOf(everyone), wants: everyone, post, refusals: doing.refusals ?? 0, mailed: 0, planes: [], untilSilly: FIRST_SILLY, untilIdle: FIRST_IDLE, lately: [] }
  change(live)
  live.wanted = wanted
  if (isArriving) live.arriving = { which: arrives, t: 0, held: 0 }
  delete live.cover
  live.aloft = fullAloft(scene)
  if (doing.spent !== undefined) live.alarm = doing.spent
  if (scene === 'spent') live.cap = live.cocoa = 1
  if (isSpent(scene)) settle(live)
  if (live.press !== undefined) live.press.up = live.press.sat = 1
  if (doing.shell === 'running' && isOnFeet(live) && scene !== 'bar') live.leftOn = { risen: RISE, ducked: 0, age: 0, how: doing.shell }
  doing.helpers.forEach((id, i) => live.helpers.push({ ...newMini(live, id), ...(i < most && { risen: RISE, isHidden: false }) }))
  doing.tiny?.forEach(one => {
    const seat = freeSeat(live, one.of)
    const isShown = live.helpers.some(({ id, isHidden }) => id === one.of && isHidden === false)
    live.tiny.push({ ...newSmall(one), ...(isShown && seat !== undefined && { seat, risen: TINY_RISE, drop: 0 }) })
  })

  return live
}

/** Has him at it for a while already, whatever he does out of usage: he sleeps, or sits there, and nothing moves. */
const settle = (live: Live): void => {
  if (isNapping(live)) live.since = STILL_ASLEEP
  if (live.scene === 'bar') live.since = STILL_BAR
  if (live.scene === 'nap') live.shown = { act: 'zeds', t: FULL_PAGE }
  live.clock = hasAlarm(live) ? CLOCK_UP : 0
}
/** Whether it is known when there is usage again, so that there is a clock. */
const hasAlarm = ({ alarm }: Live): boolean => alarm?.until !== undefined
/**
 * Takes in when there is usage again. If the clock is at its time and there still is none, it rings all the same, and he lifts
 * his head to look at it before he goes on. Until then it shows what it did.
 */
const setClock = (live: Live, spent: Spent): void => {
  const { alarm, clock, now } = live
  if (live.isAgain === true || JSON.stringify(spent) === JSON.stringify(alarm)) return
  if (clock >= CLOCK_UP && isOutOfUsage(live) && alarm?.until !== undefined && now >= alarm.until && spent.until !== alarm.until) Object.assign(live, { rung: 0, isAgain: true })
  else live.alarm = spent
}

/** Takes in what he was just told: his next scene, and who is working for him now. */
export const hear = (live: Live, doing: Doing): void => {
  const next = sceneOf(doing)
  if (sceneOf(live.doing) !== next) live.wanted = next
  if (doing.spent !== undefined) setClock(live, doing.spent)
  if ((doing.refusals ?? 0) > live.refusals) live.shake = { age: 0, t: 0 }
  live.refusals = doing.refusals ?? 0
  const wasRunning = live.doing.shell === 'running'
  live.doing = doing
  let behind = 0
  live.helpers.forEach(helper => {
    if (doing.helpers.includes(helper.id)) {
      if (helper.ducked > 0) return
      delete helper.leaving
      delete helper.cut
    } else if (helper.leaving === undefined) {
      const how = doing.cut?.find(({ id }) => id === helper.id)?.how
      helper.leaving = how === undefined ? 0 : -STAGGER * behind++
      if (how !== undefined) helper.cut = how
    }
  })
  if (live.leftOn !== undefined && live.leftOn.ducked === 0) {
    const { leftOn } = live
    leftOn.how = doing.shell ?? 'stopped'
    if (leftOn.how === 'running') delete leftOn.over
    else leftOn.over ??= 0
  } else if (wasRunning && (doing.shell === 'completed' || doing.shell === 'failed')) live.ended = { how: doing.shell, age: 0 }
  if (doing.shell === 'running') delete live.ended
  doing.helpers.forEach(id => {
    if (!live.helpers.some(helper => helper.id === id)) live.helpers.push(newMini(live, id))
  })
}

/** Woken by a click: up, with five more quiet minutes before he next falls asleep. */
export const wake = (live: Live): void => {
  // Out of usage he only has his cocoa again, and still nothing to do.
  live.wanted = live.cap > 0 ? 'spent' : 'idle'
  change(live)
  live.untilIdle = IDLE_GAP
}

/** Passes the time while there is nothing to do: a small thing now and then, and none while nobody is looking. */
const passTime = (live: Live, isWatched: boolean, room: number): void => {
  if (live.idle !== undefined) {
    if (live.idle.away !== undefined) return
    live.idle.t += 1
    if (live.idle.t < (IDLES[live.idle.which]?.lasts ?? 0)) return
    delete live.idle
    live.untilIdle = IDLE_GAP
  } else if (live.untilIdle > 0) live.untilIdle -= 1
  else if (isWatched) {
    const { lately, chosen } = live
    // With few of them ticked, what he did lately may be all there is.
    const which = pickPlace(IDLE, chosen, undefined, one => !lately.includes(IDLES.indexOf(one))) ?? pickPlace(IDLE, chosen, IDLES[lately[0] ?? -1]?.id)
    if (which === undefined) return
    // He only goes where the minis would be while there are none.
    live.idle = { which, t: 0, free: live.helpers.length === 0 ? room * HELPER_WIDTH : 0 }
    live.lately = [which, ...lately].slice(0, Math.min(REMEMBERS, Math.floor(tickedOf(IDLE, chosen).length / 2)))
  }
}

/** Does something silly if he is to and has been thinking for a while, and only while somebody is looking. */
const beSilly = (live: Live, isWatched: boolean): void => {
  const { silly, doing, scene, wanted, untilSilly } = live
  if (silly !== undefined) {
    if (silly.away !== undefined) return
    silly.t += 1
    if (silly.t < (SILLIES[silly.which]?.lasts ?? 0)) return
    delete live.silly
    live.untilSilly = SILLY_GAP
    return
  }
  const one = SILLIES[doing.silly ?? -1]
  if (one === undefined || !isTicked(SILLY, one, live.chosen) || !hasThought(scene) || wanted !== scene || !isSameSeat(live) || (one.isAtDesk === true && scene === 'ponder')) return
  if (live.finishing !== undefined || live.stop !== undefined || live.show !== undefined || live.isChanging === true) return
  if (untilSilly > 0) live.untilSilly -= 1
  else if (isWatched) live.silly = { which: doing.silly ?? 0, t: 0 }
}
/** Whether he keeps his hands off the keys: someone clicked him, or he is about to change or to shake his head. */
const isHoldingStill = ({ isLookingUp, isChanging, shake }: Live): boolean => isLookingUp === true || isChanging === true || shake !== undefined
/** Moves his hands on, and stops them at the first place they can once he is finishing off or looking up. */
export const moveHands = (live: Live, isWorking: boolean): void => {
  if (isWorking && live.isResting !== true) live.beat += 1
  const rest = live.finishing === undefined && live.stop === undefined && !isHoldingStill(live) ? undefined : handsRest(live.scene, live.computer, live.beat)
  if (rest === undefined || live.isResting === true) return
  live.beat = rest
  live.isResting = true
}
/** For how long his clock has him getting up, in tenths of a second: he is standing or sitting there then, wide awake. */
const wakesIn = ({ scene }: Live): number => (scene === 'nap' ? WAKES : scene === 'flop' ? WAKES_ON_BOX : scene === 'bar' ? LEAVES_IN : QUIET + 2)
/** And until when he goes on, if there still is no usage. */
const looksFor = (live: Live): number => (isNapping(live) ? LOOKS_AGAIN : live.scene === 'bar' ? TOASTED : QUIET + 2)
/** Whether his clock is getting him up just now. Without one he wakes by himself, unless he was only at his cocoa. */
const isWaking = (live: Live): boolean => {
  if (!isOutOfUsage(live) || live.swap !== undefined || live.finishing !== undefined) return false
  // There was usage for a moment, and now there is none again: he goes on once he is up.
  if (live.rung !== undefined && live.wanted === live.scene) live.isAgain = true
  if (live.isAgain === true) return live.wanted === live.scene || live.wanted === 'sleep'
  if (live.wanted !== 'idle') return false
  if (live.rung === undefined) {
    const isDeep = isNapping(live) ? live.since >= LIES : live.scene === 'bar' ? live.since >= CLOCK_COMES : true
    if (live.clock >= CLOCK_UP) live.rung = 0
    else if (isDeep && live.scene !== 'spent' && live.scene !== 'sleep') live.rung = live.scene === 'bar' ? 0 : QUIET
  }

  return live.rung !== undefined && live.rung < wakesIn(live)
}
/** Sees whether he is to do something else, always the latest he was told, and does it once he has finished what he is at. */
const moveOn = (live: Live): void => {
  // A message goes first, and `post.ts` cuts it short if this can't wait for it.
  if (live.stop !== undefined) return
  if (isWaking(live)) return
  if (live.wanted === live.scene && isSameSeat(live)) {
    delete live.finishing
    if (!isHoldingStill(live)) delete live.isResting
    // It was getting through, but not for long.
    if (live.scene === 'stuck' && live.shown !== undefined && live.shown.t >= THROUGH) live.shown.t = live.beat
    // What he did may have been too quick to show, but it is still what he is thinking over now.
    if (live.scene === 'think' && live.cover === undefined) recall(live)
    return
  }
  // Too far off to be back in time, he goes down where he is and comes up where he is wanted.
  if (isAway(live)) {
    if (!isHeld(live)) live.swap = 0
    else passTime(live, false, 0)
    return
  }
  // He starts finishing before the least time is up, so that a quick step doesn't hold up the next.
  const early = isScreenAct(live.scene) ? FINISH : hasAloft(live.scene) ? ALOFT : 0
  if (live.finishing === undefined) {
    if (live.since + live.mailed < leastFor(live.scene) - early / FRAMES_PER_TICK) return
    live.finishing = 0
    if (isThrough(live) && live.shown !== undefined) live.shown.t = THROUGH
    if (live.idle !== undefined && live.idle.away === undefined) Object.assign(live.idle, { t: live.idle.t + 1, away: 0 })
    moveHands(live, false)
  }
  if (isHeld(live) || (live.scene === 'compact' ? !isOffLaptop(live) : isThrough(live) ? live.finishing < GETS_THROUGH : live.finishing < FINISH && !isFinished(live))) return
  if (isSameSeat(live)) change(live)
  // Before he knocks off he switches off his screen.
  else if (isSpent(live.wanted) && seatOf(live.scene, 0) !== -1 && live.scene !== 'nap' && (live.off ?? 0) < GOES_OFF) live.off ??= 0
  else live.swap = 0
}

/** Whether a message is on its way to a helper. */
export const isExpecting = ({ post, planes, show }: Live, id: number): boolean =>
  post.waiting.some(({ mail }) => mail.to === id) || planes.some(({ to, fallen }) => to === id && fallen === undefined) || (show?.to === id && show.isSent !== true && show.away === undefined)
/** Whether a helper reads a message, or is still down waiting for one. Its own work, and going away, come after that. */
const isWithMessage = ({ awaits, reads }: Mini): boolean => awaits === true || reads !== undefined
/** Everything but moving about, a tenth of a second at a time. */
export const tick = (live: Live, isWatched = true, room = 0): void => {
  live.helpers.forEach(helper => {
    if ((helper.cut === undefined || (helper.leaving ?? 0) < 0) && !isWithMessage(helper)) helper.age += 1
    blink(helper.lids)
    helper.isBlinking = helper.lids.shut > 0
  })
  live.tiny.forEach(one => {
    if (one.leaving === undefined) one.age += 1
    blink(one.lids)
    one.isBlinking = one.lids.shut > 0
  })
  blink(live.lids)
  if (live.leftOn !== undefined) live.leftOn.age += 1
  else if (live.ended !== undefined && ++live.ended.age > IS_NEWS) delete live.ended
  // Nothing else gets going until he is up.
  if (live.swap !== undefined || live.arriving !== undefined) return
  // While he is at a message, what he was doing stands still.
  if (live.show === undefined) live.since += 1
  else live.mailed += 1
  live.part = 0
  live.isTicked = true
  // His screen and his hands only move on while he works, so they hold still while he thinks and then carry on.
  const isWorking = isScreenAct(live.scene)
  if (isWorking && live.finishing === undefined && live.stop === undefined && live.shown !== undefined) live.shown.t += 1
  moveHands(live, isWorking && live.show === undefined)

  beSilly(live, isWatched)
  if (live.scene === 'done' && live.wanted === 'done' && live.since >= Math.max(DONE_FOR, cheersFor(live))) live.wanted = 'idle'
  if ((live.scene === 'pause' || live.scene === 'lost') && live.wanted === live.scene && live.since >= PAUSE_FOR) live.wanted = 'idle'
  if (live.scene === 'spent' && live.wanted === 'spent' && live.since >= ASLEEP_AFTER) live.wanted = 'sleep'
  if (live.scene === 'idle' && live.wanted === 'idle') {
    passTime(live, isWatched, room)
    if (live.since >= ASLEEP_AFTER && live.idle === undefined) live.wanted = 'sleep'
  }

  // A response is only really over once nothing else is waiting, so he gives it a moment before he gets up to celebrate.
  const isLingering = live.wanted === 'done' && seatOf(live.scene, live.computer) !== -1
  live.lingered = isLingering ? live.lingered + 1 : 0
  moveOn(live)
}

/** One frame of finishing off: what is on his screen runs on to its end, and whatever he was passing the time with goes away. */
const finish = (live: Live): void => {
  if (live.idle?.away !== undefined) {
    live.idle.away += 1
    if (live.idle.away >= PUT_AWAY) {
      delete live.idle
      live.untilIdle = IDLE_GAP
    }
  }
  const so = live.finishing ?? live.stop
  if (live.silly !== undefined && (so !== undefined || live.isChanging === true)) live.silly.away ??= 0
  if (live.silly?.away !== undefined && ++live.silly.away >= PUT_AWAY) {
    delete live.silly
    live.untilSilly = SILLY_GAP
  }
  if (so === undefined) return
  const left = FINISH - so
  if (live.finishing === undefined) live.stop = so + 1
  else live.finishing += 1
  if (left <= 0 || !isScreenAct(live.scene) || live.shown === undefined) return
  const togo = restOf(live.shown) - live.shown.t
  if (togo > 0) live.shown.t += Math.ceil(togo / left)
}
/** One frame of his thought coming or going, and of the next screen coming down over the last. */
const passOver = (live: Live): void => {
  // On his way up it waits until he is nearly there.
  const isThere = hasAloft(live.scene) && live.finishing === undefined && live.stop === undefined && (live.swap === undefined || live.swap > DUCK + RISE - ALOFT)
  live.aloft = Math.max(0, Math.min(ALOFT, live.aloft + (isThere ? 1 : -1)))
  if (live.cover !== undefined && ++live.cover.for >= COVER) delete live.cover
}
/** One frame of knocking off: his screen going off, then his nightcap coming down on him, and only then his cocoa. */
const knockOff = (live: Live, isStill: boolean): void => {
  if (live.off !== undefined && isSpent(live.wanted)) live.off = Math.min(GOES_OFF, live.off + 1)
  else if (live.off !== undefined && --live.off <= 0) delete live.off
  // While his clock rings he keeps both.
  const isKept = (scene: Scene): boolean => live.scene === scene && (live.wanted === scene || live.wanted === 'sleep' || (live.rung !== undefined && live.finishing === undefined))
  const towards = (at: number, isWanted: boolean): number => (isStill ? Number(isWanted) : Math.max(0, Math.min(1, at + (isWanted ? 1 / DON : -1 / DOFF))))
  const hasCap = (live.swap === undefined || isDressing(live)) && (isKept('spent') || (live.cap > 0 && isKept('sleep')))
  live.cap = towards(live.cap, hasCap)
  live.cocoa = towards(live.cocoa, hasCap && live.cap === 1 && live.isLookingUp !== true && live.scene === 'spent' && live.wanted === 'spent')
}
/** When his clock comes up, in tenths of a second, and when it goes once it has rung. On his desk it goes down with the rest. */
const clockComes = ({ scene, cocoa }: Live): number => (scene === 'spent' && cocoa < 1 ? Infinity : scene === 'bar' ? CLOCK_COMES - 8 : isSpent(scene) ? CLOCK_COMES : 0)
/**
 * One frame of his clock, and of his getting up as it rings. If there still is no usage he goes on from the beginning: he falls
 * asleep once more, with the new time.
 */
const keepTime = (live: Live, isStill: boolean): void => {
  const isOn = isOutOfUsage(live) && (live.wanted === live.scene || live.wanted === 'sleep' || (live.wanted === 'idle' && live.finishing === undefined))
  if (isStill) {
    // Nothing rings, and he is simply up.
    if (live.rung !== undefined && live.wanted === 'idle') live.finishing ??= 0
    delete live.rung
    delete live.isAgain
    if (live.doing.spent !== undefined) live.alarm = live.doing.spent
    live.clock = isOn && hasAlarm(live) ? CLOCK_UP : 0
    return
  }
  // On his other side it stands where he sits once he is up.
  const isInHisWay = live.scene === 'nap' && computerAt(live.computer).bed(false).clock < 0 && (live.rung ?? 0) >= QUIET
  const isUp = isOn && !isInHisWay && hasAlarm(live) && (live.clock > 0 || live.since >= clockComes(live))
  if (live.swap === undefined || isDressing(live)) live.clock = Math.max(0, Math.min(CLOCK_UP, live.clock + (isUp ? 1 : -CLOCK_GOES)))
  if (live.scene === 'nap' && live.swap === undefined && live.finishing === undefined && live.rung === undefined && live.shown?.act === 'zeds' && (live.shown.t < 0 || live.since >= -BEFORE_KEY)) live.shown.t += 1 / FRAMES_PER_TICK
  if (live.rung === undefined || live.finishing !== undefined || live.swap !== undefined) return
  const was = live.rung
  live.rung += 1 / FRAMES_PER_TICK
  if (live.isAgain !== true) {
    // He has seen what he wrote, and an empty page comes down over it.
    if (live.scene === 'nap' && was < CLEARS && live.rung >= CLEARS) show(live, { act: 'zeds', t: BEFORE_KEY })
  } else if (live.rung >= looksFor(live)) {
    if (isNapping(live)) live.since = 0
    if (live.doing.spent !== undefined) live.alarm = live.doing.spent
    delete live.rung
    delete live.isAgain
  }
}
const near = (at: number, to: number, frames: number): number => (at < to ? Math.min(to, at + 1 / frames) : Math.max(to, at - 1 / frames))
/**
 * One frame of pressing batches. Once the compaction is over he makes the press he is in his last, or does one more if its
 * line is already on its way out, and gets off. With something else to do he gets off as soon as he can without a snap.
 */
const pressOn = (live: Live, isStill: boolean): void => {
  const { press, scene, swap, wanted, doing } = live
  if (press === undefined || scene !== 'compact' || swap !== undefined) return
  if (isStill) return void Object.assign(press, { p: 0, up: 1, sat: 1 })
  const isGoing = wanted !== 'compact'
  const isHurried = isGoing && !isUnhurried(live)
  press.isGlad = doing.isCompacted === true
  if (!isGoing) press.isLast = false
  else if (!isHurried && press.isLast !== true && press.up === 1) {
    if (sitsStill(press.p)) Object.assign(press, { n: press.n + 1, p: 0 })
    press.isLast = press.p < LAST_PRESS
  }
  const isPressed = press.isLast === true && press.p >= LAST_PRESS
  press.isLeaving = isGoing && seatOf(wanted, 0) === -1 && (press.up < 1 || press.sat < 1 || (isHurried ? canGetOff(press.p) : isPressed))
  if (press.isLeaving) {
    // He is back on his feet by the time it is nearly gone.
    press.up = near(press.up, 0, isHurried ? SINKS_FAST : SINKS)
    if (press.up < 0.4) press.sat = near(press.sat, 0, SITS_DOWN)
    // A batch that is on its way in goes on to its place meanwhile.
    if (press.isLast !== true && press.p > LAST_PRESS) press.p = Math.min(ROUND - 1, press.p + 1 / FRAMES_PER_TICK)
  } else {
    press.up = near(press.up, 1, COMES_UP)
    if (press.up > 0.9) press.sat = near(press.sat, 1, SITS_DOWN)
    if (press.up < 1 || press.sat < 1 || isPressed) return
    press.p += (isHurried ? HURRIES : 1) / FRAMES_PER_TICK
  }
  if (press.p >= ROUND) Object.assign(press, { n: press.n + 1, p: press.p - ROUND })
}
/**
 * One frame of the little terminal, which is there while he is on his feet and a command of his still runs. It also comes
 * up to show how one went that ended just before.
 */
const leaveOn = (live: Live, isStill: boolean): void => {
  const { leftOn, ended, doing, scene, since, swap } = live
  if (leftOn === undefined) {
    const isWanted = doing.shell === 'running' || ended !== undefined
    if (isWanted && isOnFeet(live) && swap === undefined && scene !== 'ponder' && scene !== 'compact' && scene !== 'bar' && since >= LEAVES_ON) live.leftOn = { risen: isStill ? RISE : 0, ducked: 0, age: 0, how: 'running' }
    return
  }
  if (leftOn.risen < RISE) leftOn.risen += 1
  else if (ended !== undefined && leftOn.ducked === 0) {
    Object.assign(leftOn, { how: ended.how, over: leftOn.over ?? 0 })
    delete live.ended
  }
  if (leftOn.over !== undefined) leftOn.over += 1 / FRAMES_PER_TICK
  // At the bar the board with the time is there.
  if (leftOn.ducked > 0 || !isOnFeet(live) || scene === 'bar' || (leftOn.over ?? 0) >= showsEnd(leftOn.how)) leftOn.ducked += 1
  if (leftOn.ducked >= DUCK || (isStill && leftOn.ducked > 0)) delete live.leftOn
}
/** Tenths of a second he may be late with it: after that nobody would know what it is about. */
const TOO_LATE = 30
/**
 * One frame of shaking his head. He begins once he is done with what he was at and only sits or stands there. If something
 * else has come up by then he leaves it, and if it comes up while he is at it he finishes, or soon leaves off.
 */
const shakeHead = (live: Live, isStill: boolean): void => {
  const { shake, wanted, scene } = live
  if (shake === undefined) return
  const isOn = wanted === 'pause' || wanted === 'idle' || wanted === 'team'
  shake.age += 1
  if (shake.t === 0) {
    if (!isOn || isStill || shake.age > TOO_LATE * FRAMES_PER_TICK) return void delete live.shake
    const isBusy = scene !== wanted || !isSameSeat(live) || live.swap !== undefined || live.show !== undefined || live.stop !== undefined || live.isLookingUp === true
    if (isBusy || (isScreenAct(scene) && live.isResting !== true)) return
  } else if (wanted !== scene && shake.t < SHAKES - STOPS_SHAKING) shake.stops ??= 0
  shake.t += 1
  if (shake.stops !== undefined) shake.stops += 1
  if (isStill || shake.t >= SHAKES || (shake.stops ?? 0) >= STOPS_SHAKING) delete live.shake
}
/** Whether he has on what he is to wear, and at the bar the two beside him as well: they go down and come up with him. */
const isDressed = ({ outfit, wants, scene, guests: [first, second] }: Live): boolean =>
  isSameLook(outfit, wants.him) && (scene !== 'bar' || (isSameLook(first, wants.minis[0]) && isSameLook(second, wants.minis[1])))
/** Goes down to change as soon as there is something else to wear, from a place where he can leave what he is at. */
const getDressed = (live: Live): void => {
  if (isDressed(live)) return void delete live.isChanging
  live.isChanging = true
  const { scene, finishing, stop, show, isResting } = live
  // A letter may take him long, so he goes down with it.
  const isWithLetter = show !== undefined && isReading(show)
  if (finishing !== undefined || (!isWithLetter && (show !== undefined || stop !== undefined)) || isJumping(live) || isShaking(live) || live.silly !== undefined) return
  // His hands never take long to come to rest, and on the big keyboard that is when he has landed.
  if (isWithLetter || (scene === 'compact' ? hasMoment(live) : !isScreenAct(scene) || isResting === true)) live.swap = 0
}

/** Down behind the message box only to change, he comes up at the same thing again. Only an idle isn't gone on with. */
const goOn = (live: Live): void => {
  delete live.finishing
  delete live.isResting
  if (live.idle !== undefined) {
    delete live.idle
    live.untilIdle = IDLE_GAP
  }
  // The signal keeps time with his hands, which stopped for this, and he with the signal.
  if (live.scene === 'stuck' && live.shown !== undefined) {
    live.shown.t = live.beat
    live.since = Math.ceil(live.since / TRY) * TRY + (live.beat % TRY)
  }
}
/** Held still until now and told to move after all, he goes on from the key he was drawn at, and with nothing he was in the middle of before. */
export const goOnMoving = (live: Live): void => {
  live.beat = 0
  goOn(live)
  // Out of usage nothing moves for a moment, and he goes on typing where his page stood.
  if (isNapping(live)) live.since = STILL_ASLEEP
  if (live.scene === 'bar') live.since = STILL_BAR
  if (live.scene === 'nap') live.shown = { act: 'zeds', t: STILL_PAGE }
}

/** How long a helper takes over leaving before it ducks. */
const leavesIn = ({ cut }: Mini): number => (cut === undefined ? JUMP : GIVES_OUT)

/**
 * One frame of a helper putting on something else, down behind the message box, while everything else goes on. It is only
 * begun when nothing of it could be missed: not on its way up or off, nor with a message coming to it.
 */
const dressMini = (live: Live, helper: Mini, isStill: boolean): void => {
  const wants = live.wants.minis[helper.look] ?? NOTHING
  if (isStill || helper.risen === 0) {
    helper.wears = wants
    delete helper.changing
    return
  }
  if (helper.changing === undefined && isSameLook(helper.wears, wants)) return
  const isBusy = isWithMessage(helper) || isExpecting(live, helper.id)
  if (helper.changing === undefined) {
    if (helper.risen < RISE || helper.ducked > 0 || helper.leaving !== undefined || isBusy) return
    helper.changing = 0
  }
  helper.changing += 1
  if (helper.changing === DUCK) {
    helper.wears = wants
    // One that has finished meanwhile doesn't come up again only to show it.
    if (helper.leaving !== undefined && !isBusy) Object.assign(helper, { leaving: leavesIn(helper), ducked: DUCK })
  }
  if (helper.changing >= DUCK + RISE) delete helper.changing
}

/** How many helpers there are to be seen beside him: as many as fit, and as he may have. */
export const besideHim = ({ most }: Live, room: number): number => Math.min(room, most)
/**
 * Whether a helper that still has work goes down all the same, because he is to have fewer beside him. They go from the
 * outside in, each a little after the one before, and never with a message in their hands. Once on its way down it goes all
 * the way, and comes up again if it may.
 */
const isSentOff = ({ helpers, most }: Live, helper: Mini, i: number): boolean => {
  if (helper.leaving !== undefined || isWithMessage(helper)) return false
  if (helper.ducked > 0) return true
  const next = helpers[i + 1]
  const isNextFirst = next !== undefined && next.risen > 0 && next.ducked < APART && next.leaving === undefined && !isWithMessage(next)

  return i >= most && helper.risen >= RISE && helper.changing === undefined && !isNextFirst
}

/**
 * One frame of the tiny ones, once their minis have moved. They come up one after the other while their mini sits still, and
 * go down as it does with its laptop. One that has finished hops first, but not one whose mini leaves: that sinks away at
 * once, and if it still has work it turns up again as a mini of its own.
 */
const moveTiny = (live: Live, isStill: boolean): void => {
  const { doing, helpers } = live
  const miniOf = (of: number): Mini | undefined => helpers.find(({ id }) => id === of)
  live.tiny = live.tiny.filter(one => {
    const mini = miniOf(one.of)
    const isDown = mini === undefined || mini.risen === 0
    // Whatever becomes of its mini while it is out of sight, it comes up afresh.
    if (isDown) Object.assign(one, { seat: undefined, risen: 0 })
    const isAtWork = doing.tiny?.some(({ id, of }) => id === one.id && of === one.of) === true
    if (one.leaving === undefined && (!isAtWork || mini?.leaving !== undefined)) {
      const how = doing.cut?.find(({ id }) => id === one.id)?.how
      Object.assign(one, { leaving: 0, ...(how !== undefined && { cut: how }) })
    } else if (one.leaving !== undefined) one.leaving += 1 / FRAMES_PER_TICK
    one.isSwept = one.leaving !== undefined && (mini?.leaving !== undefined || doing.helpers.includes(one.id) || one.isSwept === true)
    if (one.leaving === undefined) return true
    const isOff = one.isSwept || one.leaving >= (one.cut === undefined ? TINY_HOPS : TINY_SHRUGS)
    // Out of sight its bar on his screen still runs to its end.
    if (one.seat === undefined || isStill) return !isOff
    if (isOff) one.ducked += 1
    return one.ducked < DUCK
  })
  doing.tiny?.forEach(one => {
    if (miniOf(one.of)?.leaving === undefined && !live.tiny.some(({ id }) => id === one.id)) live.tiny.push(newSmall(one))
  })
  for (const one of live.tiny) {
    const mini = miniOf(one.of)
    const isCalm = mini !== undefined && mini.risen >= RISE && mini.ducked === 0 && mini.changing === undefined && mini.isHidden === false
    const isNext = !live.tiny.some(({ of, risen }) => of === one.of && risen > 0 && risen < APART)
    if (one.seat === undefined && isCalm && (isNext || isStill) && one.leaving === undefined) one.seat = freeSeat(live, one.of)
    if (one.seat === undefined) continue
    one.risen = isStill ? TINY_RISE : Math.min(TINY_RISE, one.risen + 1)
    one.drop = Math.max(TINY_HEIGHT * (1 - popUp(one.risen / TINY_RISE)), 0) + TINY_HEIGHT * duck(one.ducked / DUCK)
  }
}

/** One frame of moving about. With motion turned down, everyone is simply where they are going. */
export const move = (live: Live, room: number, isStill: boolean): void => {
  if (live.swap === undefined && live.arriving === undefined) live.part += live.isTicked === true ? 0 : 1 / FRAMES_PER_TICK
  live.isTicked = false
  live.helpers.forEach(helper => {
    if (helper.leaving !== undefined && !isWithMessage(helper)) helper.leaving += 1 / FRAMES_PER_TICK
  })
  if (isStill) {
    // Nothing to finish or to cross over: he is at the next thing as soon as he may be.
    if ((live.swap !== undefined && !isDressing(live)) || (live.finishing !== undefined && !isHeld(live))) change(live)
    delete live.swap
    delete live.arriving
    delete live.cover
    delete live.isChanging
    delete live.silly
    live.outfit = live.wants.him
    live.guests = guestsOf(live.wants)
    live.aloft = fullAloft(live.scene)
  } else {
    if (live.arriving !== undefined) {
      live.arriving.t += 1
      if (live.arriving.t >= (ARRIVALS[live.arriving.which]?.lasts ?? 0)) delete live.arriving
    } else if (live.swap !== undefined) {
      live.swap += 1
      if (live.swap === DUCK) {
        if (isDressing(live)) goOn(live)
        else {
          change(live)
          delete live.isChanging
        }
        live.outfit = live.wants.him
        live.guests = guestsOf(live.wants)
      }
      if (live.swap >= DUCK + RISE) {
        delete live.swap
        delete live.isChanging
      }
    } else {
      finish(live)
      if (live.swap === undefined) getDressed(live)
    }
    passOver(live)
  }
  shakeHead(live, isStill)
  knockOff(live, isStill)
  keepTime(live, isStill)
  leaveOn(live, isStill)
  pressOn(live, isStill)

  live.helpers = live.helpers.filter(helper => (helper.leaving ?? 0) < leavesIn(helper) || (helper.risen > 0 && helper.ducked < DUCK && !isStill))
  live.helpers.forEach((helper, i) => {
    const before = live.helpers[i - 1]
    // Whoever there is no room for is out of sight, and pops up once there is. Nobody comes up only to give out.
    if (helper.place > room - 1) helper.risen = 0
    dressMini(live, helper, isStill)
    const isWelcome = i < besideHim(live, room)

    if (isStill) Object.assign(helper, { place: i, from: i, to: i, walked: WALK, risen: isWelcome ? RISE : 0, ...(helper.leaving === undefined && { ducked: 0 }) })
    else if (helper.risen === 0) {
      // Out of sight until there is a place free, then up into it, just after the one before.
      Object.assign(helper, { place: i, from: i, to: i })
      // Nor under him, if he is standing there or is about to.
      if (isWelcome && !needsTheirPlace(live) && (helper.leaving === undefined || helper.reads !== undefined) && helper.awaits !== true && (before === undefined || (before.place <= i - 1 && before.risen >= APART))) helper.risen = 1
    } else {
      if (helper.risen < RISE) helper.risen += 1
      if (helper.to !== i) Object.assign(helper, { from: helper.place, to: i, walked: 0 })
      if (helper.walked < WALK) {
        helper.walked += 1
        helper.place = helper.walked === WALK ? i : helper.from + (i - helper.from) * stroll(helper.walked / WALK)
      }
      if ((helper.leaving ?? 0) >= leavesIn(helper)) helper.ducked += helper.cut === undefined ? 1 : SLOWLY
      else if (isSentOff(live, helper, i)) helper.ducked += 1
      // Out of sight it goes on with its work, and its bar on his screen with it.
      if (helper.ducked >= DUCK && helper.leaving === undefined) Object.assign(helper, { risen: 0, ducked: 0 })
    }
    helper.isHidden = helper.risen === 0
    // It is only measured before it goes, or it would jump if that changed on the way.
    if ((helper.drop ?? 0) === 0 || helper.risen <= 1 || helper.changing === DUCK) helper.isTall = !isSameLook(helper.wears, NOTHING) || live.tiny.some(({ of, seat }) => of === helper.id && seat !== undefined)
    const height = helper.isTall === true ? DRESSED_HEIGHT : HELPER_HEIGHT
    helper.drop = height * (helper.ducked > 0 ? duck(Math.min(1, helper.ducked / DUCK)) : helper.changing !== undefined ? downAt(helper.changing) : 1 - popUp(helper.risen / RISE))
    helper.stride = helper.walked < WALK ? 1 + (Math.floor(helper.walked / 3) % 2) : 0
  })
  moveTiny(live, isStill)
}

/** Whether he is in the middle of celebrating. The sparks are over before he has landed for good. */
const isJumping = (live: Live): boolean => live.scene === 'done' && live.cheer !== undefined && live.since <= cheersFor(live)

/** Whether anything moves while he is out of usage. For most of it nothing does, but for a breath now and then. */
const isStirring = (live: Live): boolean => {
  const { scene, since, clock, rung, shown } = live
  if (!isOutOfUsage(live)) return false
  if (rung !== undefined || (clock > 0 && clock < CLOCK_UP)) return true
  if (scene === 'bar') return isAtDrinks(since)

  return isNapping(live) && (since < CLOCK_COMES || (scene === 'nap' && shown?.act === 'zeds' && isTyping(shown.t)))
}
export const isMoving = (live: Live): boolean =>
  live.swap !== undefined ||
  live.arriving !== undefined ||
  live.finishing !== undefined ||
  live.cover !== undefined ||
  live.aloft !== fullAloft(live.scene) ||
  isJumping(live) ||
  isShaking(live) ||
  live.off !== undefined ||
  (live.scene === 'spent' && live.cocoa < 1) ||
  isStirring(live) ||
  live.scene === 'compact' ||
  live.stop !== undefined ||
  live.planes.length > 0 ||
  isGesturing(live.scene, live.since) ||
  (live.leftOn !== undefined && (live.leftOn.risen < RISE || live.leftOn.ducked > 0 || live.leftOn.over !== undefined)) ||
  live.idle !== undefined ||
  live.silly !== undefined ||
  live.tiny.some(({ seat, risen, leaving }) => seat !== undefined && (risen < TINY_RISE || leaving !== undefined)) ||
  live.helpers.some(({ risen, walked, ducked, leaving, reads, changing }) => (risen > 0 && risen < RISE) || ducked > 0 || walked < WALK || leaving !== undefined || reads !== undefined || changing !== undefined)
/** What he is passing the time with, drawn as finely as his jump. Once he is putting it away it goes no further. */
export const idleOf = ({ idle, part }: Live): Idle | undefined =>
  idle && (idle.away === undefined ? { which: idle.which, t: idle.t + part, free: idle.free ?? 0 } : { which: idle.which, t: idle.t, free: idle.free ?? 0, into: 1 - stroll(idle.away / PUT_AWAY) })
/** The same for the silly thing he does as he thinks. */
const sillyOf = ({ silly, part }: Live): Between['silly'] =>
  silly && { which: silly.which, t: silly.t + (silly.away === undefined ? part : 0), into: 1 - stroll((silly.away ?? 0) / PUT_AWAY) }
/** The time to draw him at. Only the jump and a few other movements are drawn finer than a tenth of a second. */
export const timeOf = (live: Live): number => live.since + (isJumping(live) || isGesturing(live.scene, live.since) || (isSpent(live.scene) && isStirring(live)) ? live.part : 0)
/** The moment to draw him at when nothing may move. */
export const stillTimeOf = ({ scene }: Live): number => (scene === 'nap' || scene === 'flop' ? STILL_ASLEEP : scene === 'bar' ? STILL_BAR : 18)
/** The little terminal as it is to be drawn. */
const terminalOf = ({ leftOn }: Live): LeftOn | undefined =>
  leftOn && { t: leftOn.age, over: leftOn.over, how: leftOn.how, drop: TERMINAL_HEIGHT * (leftOn.ducked > 0 ? duck(leftOn.ducked / DUCK) : 1 - popUp(leftOn.risen / RISE)) }
/** His clock as it is to be drawn. It goes a touch too far as it comes up. */
const clockOf = ({ alarm, clock, now, isTwelve, rung, finishing }: Live): Between['clock'] => {
  if (alarm?.until === undefined || clock <= 0) return undefined
  const { from, until } = alarm

  return { text: untilText(until, now, isTwelve && alarm.isTwelve === true), gone: Math.max(0, Math.min(1, (now - from) / Math.max(1, until - from))), up: popUp(clock / CLOCK_UP), rung: finishing === undefined ? rung : undefined }
}
/** Where he is between what he was doing and what is next. */
export const betweenOf = (live: Live): Between => {
  const { beat, isResting, cover, aloft, finishing, stop = 0, show, planes, off = 0, cap, cocoa, shake } = live

  return {
    beat,
    isResting: isResting === true,
    cover: cover && { from: cover.from, by: cover.for / COVER },
    aloft: aloft / ALOFT,
    leaving: show === undefined ? Math.min(1, (finishing ?? stop) / PUT_AWAY) : holdsWork(show),
    off: off / GOES_OFF,
    cap,
    cocoa,
    leftOn: terminalOf(live),
    press: live.press,
    show,
    planes,
    silly: sillyOf(live),
    shake: shake && shake.t > 0 ? shakeAt(shake.t) * (1 - (shake.stops ?? 0) / STOPS_SHAKING) : undefined,
    outfit: live.outfit,
    arriving: live.arriving,
    cheer: live.cheer ?? -1,
    clock: clockOf(live),
    rung: live.rung,
    guests: live.guests,
  }
}
/** Frames he puts off arriving while the app can't keep up, so that it is seen. After that he is simply there. */
const PUTS_OFF = 45
export const putsOffArriving = (live: Live): boolean => {
  if (live.arriving === undefined) return false
  live.arriving.held += 1
  if (live.arriving.held > PUTS_OFF) delete live.arriving

  return live.arriving !== undefined
}
/** The same with motion turned down: held still, his hands are off the keys and nothing is on its way in or out. */
export const stillOf = (live: Live): Between => {
  const { cap, cocoa, leftOn, show, outfit, clock, guests } = betweenOf(live)

  return { beat: 0, isResting: true, show, cap, cocoa, outfit, clock, guests, cheer: -1, press: { n: 0, p: 0, up: 1, sat: 1 }, leftOn: leftOn && { ...leftOn, t: 18, ...(leftOn.over !== undefined && { over: 5 }) } }
}

/** How far down behind the message box he is himself. */
export const dropOf = ({ swap }: Live): number =>
  swap === undefined ? 0 : HEIGHT * downAt(swap)
