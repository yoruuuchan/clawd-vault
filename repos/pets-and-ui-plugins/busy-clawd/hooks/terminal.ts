import type { EngineInterface } from 'claude-code'

import { ACROSS, columnsFor, styleFor } from './cells'
import type { Style } from './cells'
import { HELPER_WIDTH, MOST_HELPERS } from './pixels'
import { materialNow } from './style'

/** What he knows about the terminal he is in, if he is in one: whether it has the classic layout, what goes with it best, and whether it shows no colors. */
export const terminal: { isHere: boolean; isClassic: boolean; style?: Style; isPlain: boolean } = { isHere: false, isClassic: false, isPlain: false }
/** Whether Claude Code leaves out all colors: it goes by the same three. */
const hasNoColors = (term: string | undefined, no: string | undefined, force: string | undefined): boolean =>
  force ? /^(0|false)$/.test(force) : Boolean(no) || term === 'dumb'

/**
 * What he is made of here: what was picked, or else what goes with this terminal. That is looked up once, and also if
 * something was picked, since it tells whether there are colors as well.
 */
export async function styleHere($: EngineInterface): Promise<Style> {
  let own = terminal.style
  if (own === undefined) {
    try {
      const [term, program, vte, no, force] = await Promise.all([$.env.get('TERM'), $.env.get('TERM_PROGRAM'), $.env.get('VTE_VERSION'), $.env.get('NO_COLOR'), $.env.get('FORCE_COLOR')])
      terminal.isPlain = hasNoColors(term, no, force)
      own = styleFor('auto', { term, program, vte })
    } catch {
      own = styleFor('auto')
    }
    terminal.style = own
  }
  const picked = await materialNow($)

  return picked === 'auto' ? own : picked
}

/** How far he stands from the right end of the message box, in columns. */
export const FROM_RIGHT = 3
/**
 * How many helpers fit to his left. A terminal keeps no words there, but lets nothing come further in from the right than 40
 * columns, however wide it is, and that is room for one. Without room for him it is `undefined`.
 */
export const roomInTerminal = (floatColumns: number): number | undefined => {
  const free = floatColumns - FROM_RIGHT - columnsFor(0)

  return free < 0 ? undefined : Math.min(MOST_HELPERS, Math.floor(free / (HELPER_WIDTH / ACROSS)))
}

/**
 * How high a terminal with the classic layout has to be. What grows under him there pushes him up, and whatever leaves at the
 * top stays in the terminal for good. With a list of commands open there are 15 rows under his 6, and Claude Code leaves one free.
 */
const LEAST_ROWS = 24
/** The same in the classic layout, where he has rows of his own, and all the width that Claude Code gives them. */
export const roomInClassic = (columns: number, rows: number): number | undefined => {
  const free = columns - columnsFor(0)

  return free < 0 || rows < LEAST_ROWS ? undefined : Math.min(MOST_HELPERS, Math.floor(free / (HELPER_WIDTH / ACROSS)))
}

/** What `/clawd` says if there is no place for him, or not even in the other layout as everything is read out, and if nothing can be opened at all, and what a right-click says if only that one doesn't open it. */
export const NO_PLACE = 'Clawd lives in the fullscreen layout: type /tui fullscreen. Or type /clawd on, and he comes by here while Claude works.'
export const READ_OUT = 'Clawd is only a drawing, so he isn’t there in screen reader mode.'
/** What it says in the classic layout after `/clawd on` and `/clawd off`. */
export const COMES = `Clawd now stands above the message box while Claude works, if the window is at least ${LEAST_ROWS} rows high. Type /clawd off to stop that, or /clawd for his wardrobe.`
export const STAYS_AWAY = 'Clawd stays away from this layout. Type /clawd on to have him back, or /tui fullscreen for the layout he lives in.'
export const TYPE_IT = 'Type /clawd to open Clawd’s wardrobe'
export const NOWHERE = 'Clawd’s wardrobe can’t be opened here. He is in the desktop app, and in a terminal’s fullscreen layout.'
