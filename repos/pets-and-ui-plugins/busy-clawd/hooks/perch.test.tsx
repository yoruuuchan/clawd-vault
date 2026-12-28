import type { ClientSurface, On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'

import { columnsFor, ROWS } from './cells'
import { FRAME_MS } from './motion'
import { test } from './patient'
import { bestUp, perched, rowsFor, slide } from './perch'
import type { Perch } from './perch'

// Where he stands in a terminal: on the message box, or on what Claude Code says right above it.

type Around = ClientSurface['beneath']
const ROOMY = rowsFor(8) ?? 0
/** A line of Claude Code's in this row, counted from the message box up, which ends so many columns from his right end. */
const line = (row: number, short = 0, kind: 'interface' | 'conversation' = 'interface', rows = ROOMY): Around[number] => ({ x: 0, y: rows - row, columns: columnsFor(1) - short, rows: 1, kind })
const best = (around: Around, { rows = ROOMY, hasMini = false } = {}): number => bestUp(around, 1, rows, hasMini)

test('he stands on the message box, and on whatever Claude Code says above it', () => {
  expect(best([])).toBe(0)
  // The effort or a hint, a tip of one line, and one of two.
  expect(best([line(1)])).toBe(1)
  expect(best([line(2)])).toBe(2)
  expect(best([line(2), line(3)])).toBe(3)
  expect(best([{ ...line(3), rows: 2 }])).toBe(3)
  // What Claude writes is no floor to stand on, and an older Claude Code says nothing at all.
  expect(best([line(1, 0, 'conversation'), line(2, 0, 'conversation')])).toBe(0)
  expect(bestUp(undefined, 1, ROOMY, false)).toBe(0)
})

test('what doesn’t reach him he leaves alone, and a mini beside him counts as well', () => {
  const beside = columnsFor(0)
  expect(best([line(2, beside)])).toBe(0)
  expect(best([line(2, beside - 1)])).toBe(2)
  expect(best([line(2, beside)], { hasMini: true })).toBe(2)
  // He comes first: over the tip, though the line above that is in front of the mini's feet.
  expect(best([line(2), line(3), line(4, beside)], { hasMini: true })).toBe(3)
})

test('where he can’t get over it, it is in front of his feet rather than his face', () => {
  const short = rowsFor(6) ?? 0
  expect(short).toBe(ROWS + 1)
  expect(best([line(2, 0, 'interface', short)], { rows: short })).toBe(1)
  // Something far up is not worth going up for, and neither is what is out of his reach.
  expect(best([line(6)])).toBe(0)
  expect(best([{ x: 0, y: 0, columns: columnsFor(1), rows: 2, kind: 'interface' }])).toBe(0)
  expect(rowsFor(5)).toBe(ROWS)
  expect(rowsFor(4)).toBe(undefined)
})

/** Where he is after each drawing, with this being best then. */
const played = (perch: Perch, bests: readonly number[], isStill = false): number[] =>
  bests.map(up => {
    slide(perch, up, isStill)
    return perch.up
  })
const during = (ms: number, up: number): number[] => Array.from({ length: Math.round(ms / FRAME_MS) }, () => up)

test('he goes up a row at a time within a third of a second', () => {
  const seen = played(perched(0), during(400, 3))
  expect(seen.slice(1).every((up, i) => up - (seen[i] ?? 0) === 0 || up - (seen[i] ?? 0) === 1)).toBe(true)
  expect(seen[Math.floor(335 / FRAME_MS)]).toBe(3)
  expect(new Set(seen)).toEqual(new Set([0, 1, 2, 3]))
})

test('he stays up for a moment before he comes down again, and as tips come and go he doesn’t bob', () => {
  const perch = perched(3)
  expect(played(perch, during(900, 0)).every(up => up === 3)).toBe(true)
  const down = played(perch, during(600, 0))
  expect(down.at(-1)).toBe(0)
  expect(down.slice(1).every((up, i) => (down[i] ?? 0) - up <= 1)).toBe(true)
  // A tip that is there again and again, for less than that at a time.
  const often = Array.from({ length: 12 }, () => [...during(500, 2), ...during(800, 0)]).flat()
  expect(new Set(played(perched(2), often))).toEqual(new Set([2]))
  // Two of another height in turn: he comes down once, to the higher of them.
  const turns = played(perched(3), Array.from({ length: 20 }, () => [...during(300, 1), ...during(300, 0)]).flat())
  expect(turns.at(-1)).toBe(1)
  expect(turns.filter((up, i) => up !== (turns[i - 1] ?? 3)).length).toBe(2)
})

test('holding still he is simply where he should be, after the same moment', () => {
  expect(played(perched(0), [2, 2], true)).toEqual([2, 2])
  const down = played(perched(2), during(1300, 0), true)
  expect(new Set(down)).toEqual(new Set([2, 0]))
})

const PLACE = { plugin: 'busy-clawd', component: 'BesidePrompt', requestId: 'site:beside-prompt', props: { maxColumns: 50, floatRows: 8, floatColumns: 40, isWorking: false, view: {} } } as const
const quiet = (on: On): ReturnType<typeof mock.clock> => {
  mock.env(on, { TERM: 'xterm-256color' })
  mock.store(on)
  on('agent.list', () => ({ value: [] }))

  return mock.clock(on, { now: 1_000_000 })
}

test('drawn, he goes up onto a tip and down again, and a click still finds him', async ($, on) => {
  const clock = quiet(on)
  // He turns up first, which he only does once.
  const first = await $.ui.mount({ ...PLACE, surface: 'terminal' })
  await clock.advance(3000)
  await first.unmount()
  const ui = await $.ui.mount({ ...PLACE, surface: 'terminal' })
  // What is around is cut to as much as he has.
  await ui.resize({ columns: columnsFor(1), rows: ROOMY })
  const over = async (): Promise<unknown> => (await ui.findAll({ type: 'Box', in: 'clawd-0' })).find(({ props }) => props.flexDirection === 'column')?.props.paddingTop
  const looks = async (): Promise<string> => (await ui.findAll({ type: 'Text', in: 'clawd-0' })).map(({ text }) => text).join('')
  const pass = async (ms: number): Promise<void> => {
    for (let at = 0; at < ms; at += FRAME_MS) await ui.advance(FRAME_MS)
  }
  await pass(300)
  expect(await over()).toBe(3)
  await ui.setBeneath([line(2), line(3)])
  await pass(400)
  expect(await over()).toBe(0)
  const before = await looks()
  await ui.pointer({ type: 'down', x: 19, y: 4, button: 'left' })
  await pass(300)
  expect(await looks()).not.toBe(before)
  await ui.setBeneath([])
  await pass(700)
  expect(await over()).toBe(0)
  await pass(1000)
  expect(await over()).toBe(3)
  await ui.unmount()
})

test('drawn afresh with something there already, he is on it at once', async ($, on) => {
  const clock = quiet(on)
  const ui = await $.ui.mount({ ...PLACE, surface: 'terminal' })
  await ui.resize({ columns: columnsFor(1), rows: ROOMY })
  await ui.setBeneath([line(1)])
  await ui.advance(FRAME_MS * 2)
  expect((await ui.findAll({ type: 'Box', in: 'clawd-0' })).find(({ props }) => props.flexDirection === 'column')?.props.paddingTop).toBe(2)
  await clock.advance(10)
  await ui.unmount()
})

test('in the app he is where he always was', async ($, on) => {
  quiet(on)
  const ui = await $.ui.mount({ ...PLACE, props: { ...PLACE.props, floatRows: 14, floatColumns: 150 }, surface: 'desktop' })
  const his = (await ui.findAll({ type: 'Box' })).find(({ props }) => props.position === 'absolute')?.props
  expect(his).toEqual(expect.objectContaining({ anchor: 'above', bottom: 0 }))
  await ui.resize({ columns: 90, rows: 4 })
  await ui.setBeneath([{ x: 0, y: 0, columns: 90, rows: 4, kind: 'interface' }])
  await ui.advance(400)
  expect((await ui.findAll({ type: 'Box', in: 'clawd-0' })).some(({ props }) => 'paddingTop' in props)).toBe(false)
  await ui.unmount()
})
