import type { EngineInterface, RenderElement, RenderInput } from 'claude-code'

import { columnsFor, ROWS } from './cells'
import { chosenNow } from './choices'
import { classicNow, visitNow } from './classic'
import { wornNow } from './closet'
import { companyNow } from './company'
import { arrives } from './entrance'
import { nameOf, stageNow } from './falls'
import { doingNow } from './head'
import { seeWhatHeDoes } from './lookups'
import { movementNow } from './movement'
import { LOWER, rowsFor } from './perch'
import { HEIGHT, HELPER_WIDTH, MOST_HELPERS, PER_COLUMN, PER_ROW, WIDTH } from './scenes'
import { FROM_RIGHT, roomInClassic, roomInTerminal, styleHere, terminal } from './terminal'

/**
 * Where he stands: beside the message box or, in a terminal's classic layout, on rows of his own above it. Here is how much
 * room there is and what his drawing is given. `clawd.tsx` draws him.
 */

/** Columns kept free at the message box's left end, where the app says `5 subagents working`. */
const WORDS = 30
/** How many helpers fit to his left without coming near those words. */
const roomFor = (floatColumns: number, gutter: number): number => {
  const messageBox = floatColumns - 2 * gutter - 3
  const free = messageBox - WORDS - WIDTH / PER_COLUMN - 2

  return Math.max(0, Math.min(MOST_HELPERS, Math.floor(free / (HELPER_WIDTH / PER_COLUMN))))
}

/** Beside the message box, or nothing if there is no place for him there. */
export async function besidePrompt($: EngineInterface, e: RenderInput<'BesidePrompt'>): Promise<RenderElement | undefined> {
  if (e.surface !== 'desktop' && e.surface !== 'terminal') return undefined

  const now = await stageNow($)
  if (now.isOff) return undefined
  const { Box, Client } = $.ui.resolve(e)
  const isTerminal = e.surface === 'terminal'
  const { floatColumns, floatRows, maxColumns } = e.props
  const room = isTerminal ? roomInTerminal(floatColumns) : roomFor(floatColumns, maxColumns)
  const rows = isTerminal ? rowsFor(floatRows) : HEIGHT / PER_ROW
  if (room === undefined || rows === undefined) return undefined
  const doing = await doingNow($)
  const [everyone, movement] = await Promise.all([wornNow($), movementNow($)])
  const most = await companyNow($)
  const chosen = await chosenNow($)
  const way = await arrives($, chosen)
  await seeWhatHeDoes($)
  const columns = isTerminal ? columnsFor(room) : (WIDTH + room * HELPER_WIDTH) / PER_COLUMN

  // He stands on the message box's top edge, near its right end, at every window size.
  return (
    <Box width={0} height={0}>
      <Box position="absolute" anchor="above" right={FROM_RIGHT} bottom={isTerminal ? -LOWER : 0} width={columns} height={rows}>
        <Client key={nameOf(now)} module="./clawd.tsx" width={columns} height={rows} props={{ ...doing, room, most, everyone, ...(movement === 'always' && { moves: true }), ...(Object.keys(chosen).length > 0 && { chosen }), ...(way !== undefined && { arrives: way }), ...(isTerminal && { rows, style: await styleHere($), ...(terminal.isPlain && { isPlain: true }) }) }} />
      </Box>
    </Box>
  )
}

/** Whether what is on the screen is read out loud, where a drawing would only be in the way. */
export async function isReadOut($: EngineInterface): Promise<boolean> {
  const { isScreenReader } = await $.session.info().catch(() => ({ isScreenReader: false }))

  return isScreenReader === true
}
/** The band above the message box is the only place in a terminal's classic layout. Anywhere else he has a better one. */
export async function abovePrompt($: EngineInterface, e: RenderInput<'AbovePrompt', 'terminal'>): Promise<RenderElement | undefined> {
  terminal.isClassic = e.viewport?.isFullscreen === false
  if (!terminal.isClassic) return undefined

  const [now, here, picked] = await Promise.all([stageNow($), visitNow($), classicNow($)])
  const room = roomInClassic(e.props.bodyColumns, e.props.maxRows)
  if (now.isOff || here === 'gone' || picked === 'off' || e.props.hasSurvey || room === undefined || (await isReadOut($))) return undefined
  const { Box, Client } = $.ui.resolve(e)
  const doing = await doingNow($)
  const [everyone, movement, most, chosen] = await Promise.all([wornNow($), movementNow($), companyNow($), chosenNow($)])
  const columns = columnsFor(room)

  return (
    <Box width={e.props.bodyColumns} height={ROWS} justifyContent="flex-end">
      <Client key={nameOf(now)} module="./clawd.tsx" width={columns} height={ROWS} props={{ ...doing, room, most, everyone, ...(movement === 'always' && { moves: true }), ...(Object.keys(chosen).length > 0 && { chosen }), style: await styleHere($), ...(terminal.isPlain && { isPlain: true }), isUp: here === 'here' }} />
    </Box>
  )
}
/** The rows above the message box with his at the end, as he is to stand on it, or nothing if they are fine as they are. */
export const hisRowLast = <T extends { plugin: string }>(rows: readonly T[]): T[] | undefined => {
  const isHis = ({ plugin }: T): boolean => plugin === 'busy-clawd'
  if (!terminal.isClassic || !rows.slice(0, -1).some(isHis)) return undefined

  return [...rows.filter(row => !isHis(row)), ...rows.filter(isHis)]
}
