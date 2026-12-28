import type { EngineInterface } from 'claude-code'

import type { Cut } from '../types'
import { stateOf } from './aside'
import { callOff, waitFor } from './clock'
import { stayOn } from './entrance'
import { comeBack } from './falls'
import { learn, mindNow, report, startOver, tell } from './head'
import { lookAtPicked } from './settings'
import { isUnplaced } from './team'
import type { Listed } from './team'
import { terminal } from './terminal'
import { chooseAgain, countWait, isOutdated, isTime, lookAtUsage, spentNow, waitsFor } from './usage'

/** What nobody says, so that it has to be looked up: who his agents are, and whether there is any usage. What comes of it is news like any other. */

// ---- His agents ----

/** How Claude Code says that an agent didn't finish. */
export const HOW_CUT: Readonly<Record<string, Cut>> = { error: 'failed', refusal: 'failed', failed: 'failed', aborted: 'stopped', killed: 'stopped' }
/** What they are called is only looked at if one of them is to be found by it. */
async function listed($: EngineInterface, isByName = false): Promise<Listed[]> {
  const agents = await $.agent.list()

  return agents.map(one => {
    const { id, parentId, status, taskStatus } = one
    // One that waits, such as for an agent of its own, is still in the middle of its turn. Or that is over, and it only
    // waits for something it left running, such as a server.
    const isAtWork = status === 'running' || (status === 'waiting' && taskStatus !== 'completed')

    return { id, ...(isByName && { name: one.name }), parent: parentId, is: isAtWork ? 'working' : status === 'pending' ? 'notYet' : (HOW_CUT[status] ?? 'done') }
  })
}
/** An agent begins to work. If somebody has to look up who started it, he is told once that is known. It takes no time to speak of, and nothing waits for it. */
export async function welcome($: EngineInterface, id: string): Promise<void> {
  if (!isUnplaced(learn($, { is: 'agentBegan', id }).team, id)) return tell($)
  report($, { is: 'placed', id, all: await listed($).catch(() => []) })
}
/** Checks the count against the session's own list, for an agent that ended without a word or was already running. */
export async function recount($: EngineInterface): Promise<void> {
  const asOf = mindNow().team.heard
  report($, { is: 'counted', all: await listed($), asOf })
}
/** A message is there: to one of his own agents or, if none goes by that id or name, to another session. Without `to` it came to nothing. */
export async function sent($: EngineInterface, to?: string): Promise<void> {
  report($, { is: 'sent', to, all: to === undefined ? [] : await listed($, true).catch(() => []) })
}

// ---- Usage ----

/** Whether two more could stand beside him for a while: nobody else does, nor the little terminal. In a terminal nobody could make out what they drink. */
const isRoomForTwo = (): boolean => !terminal.isHere && mindNow().team.working.length === 0 && stateOf(mindNow().aside, 'command') !== 'running'
/** Sees whether there is any usage, and tells him if that is news. */
export async function checkUsage($: EngineInterface): Promise<void> {
  if (await lookAtUsage($, () => mindNow().isInTurn, isRoomForTwo())) report($, { is: 'usage', spent: spentNow() })
  await waitForUsage($)
}
/** Until there is usage again he looks at the clock now and then, and once it is time he only gets up if there really is some. */
export async function waitForUsage($: EngineInterface): Promise<void> {
  const wait = await waitsFor($)
  if (wait === undefined) return callOff('there may be usage again')
  waitFor($, 'there may be usage again', wait, () => {
    countWait(wait)
    void lookAtTime($).catch(() => undefined)
  })
}
async function lookAtTime($: EngineInterface): Promise<void> {
  if (await isTime($)) await checkUsage($).catch(() => waitForUsage($))
  else await waitForUsage($)
}
/** What he does out of usage isn't what he should do any more. */
async function changeOver($: EngineInterface): Promise<void> {
  if (await chooseAgain($, isRoomForTwo())) report($, { is: 'usage', spent: spentNow() })
}
/** Whether something else was ticked, or he can't do it any more. He is told in a moment, as nothing can be while something is being drawn. */
export async function seeWhatHeDoes($: EngineInterface): Promise<void> {
  if (await isOutdated($, isRoomForTwo()).catch(() => false)) $.clock.after(1, () => void changeOver($).catch(() => undefined))
}

/** Another conversation has taken this one's place: nothing of the last one goes on, but for agents that are on its list as well. */
export function takeOver($: EngineInterface): void {
  startOver($)
  void stayOn($).catch(() => undefined)
  void comeBack($).catch(() => undefined)
  void lookAtPicked($).catch(() => undefined)
  void recount($).catch(() => tell($))
  // Another conversation has no more usage than the last had. But there may be some again since then.
  if (spentNow() !== undefined) void checkUsage($).catch(() => undefined)
}
