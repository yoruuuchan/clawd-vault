import type { ClientSurface } from 'claude-code'

import { ACROSS, columnsFor, ROWS } from './cells'
import { ease, WIDTH } from './pixels'

/**
 * What he stands on in a terminal. Between the conversation and the message box there is a row that is mostly empty. He stands
 * in it, right on the box. When Claude Code says something there or a little higher, such as a tip, he goes up and stands on that.
 */

/** How far below the lowest row Claude Code would give him he begins: that empty one. */
export const LOWER = 1
/** How many rows he may go up at most. That is over a tip of two lines, and as high as a terminal of 24 rows lets him reach. */
const MOST_UP = 3
/** How many rows there are for him to go up and down in, if he may reach this far. Without room for him it is `undefined`. */
export const rowsFor = (floatRows: number): number | undefined => (floatRows + LOWER < ROWS ? undefined : Math.min(ROWS + MOST_UP, floatRows + LOWER))

/** How much something would be missed that goes on in front of him, from his feet to the tip of his hat, and the same for a mini. */
const MISSED = [1, 2, 3, 2, 1, 1] as const
const OF_MINI = [1, 1, 1] as const
/** How much better it has to be higher up to go there. */
const PER_ROW_UP = 0.1

/**
 * How many rows up he does best to stand, with this around: as low as can be with nothing of Claude Code's in front of him.
 * Where that is higher than he may go, whatever hides the least of him. An older Claude Code may not say what is around.
 */
export const bestUp = (beneath: ClientSurface['beneath'] | undefined, room: number, rows: number, hasMini: boolean): number => {
  /** Whether something covers any of these columns in a row, counted from the lowest. */
  const isTaken = (row: number, from: number, to: number): boolean =>
    beneath?.some(({ kind, x, y, columns, rows: high }) => kind === 'interface' && x < to && x + columns > from && y < rows - row && y + high > rows - row - 1) === true
  const [his, end] = [columnsFor(room) - WIDTH / ACROSS, columnsFor(room)]
  const costOf = (up: number): number =>
    MISSED.reduce<number>((sum, much, i) => sum + (isTaken(up + i, his, end) ? much : 0), up * PER_ROW_UP) + (hasMini ? OF_MINI.reduce<number>((sum, much, i) => sum + (isTaken(up + i, 0, his) ? much : 0), 0) : 0)
  const ups = Array.from({ length: Math.max(0, rows - ROWS) + 1 }, (_, up) => up)

  return ups.reduce((best, up) => (costOf(up) < costOf(best) ? up : best))
}

/** How many rows up he is, on his way from one height to another, and how long there has been no need to be this high, and how high at most. All in drawings. */
export type Perch = { up: number; from: number; to: number; age: number; idle: number; needed: number }
/** How long it takes him to go up or down, and how long he stays up once he needn't, as tips come and go. */
const SLIDES = 10
const STAYS = 30
/** For so long after he is first drawn he is simply where he should be. What is around him is only known a little later. */
export const SETTLES = 5
export const perched = (up: number): Perch => ({ up, from: up, to: up, age: SLIDES, idle: 0, needed: 0 })
/** The next drawing: a row at a time, to where he does best to stand. */
export const slide = (perch: Perch, best: number, isStill: boolean): void => {
  const go = (to: number): void => void Object.assign(perch, { from: perch.up, to, age: 0, idle: 0, needed: 0 })
  if (best < perch.to) {
    perch.idle += 1
    perch.needed = Math.max(perch.needed, best)
    if (perch.idle > STAYS) go(perch.needed)
  } else if (best > perch.to) go(best)
  else Object.assign(perch, { idle: 0, needed: 0 })
  perch.age = Math.min(SLIDES, perch.age + 1)
  perch.up = isStill ? perch.to : Math.round(perch.from + (perch.to - perch.from) * ease(perch.age, 0, SLIDES))
}
