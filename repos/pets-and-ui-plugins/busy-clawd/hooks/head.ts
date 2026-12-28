import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Doing } from '../types'
import { chosenHere } from './choices'
import { comeOrGo } from './classic'
import { keepTo, waitFor } from './clock'
import { actOf, AT_FIRST, doingOf, hear, isBusy, waitsOf, wasStopped } from './mind'
import type { Mind } from './mind'
import type { News } from './news'
import { terminal } from './terminal'
import { wakeUp, rememberDesk, takeUp } from './usage'

/**
 * Where the mind is. Whatever happens comes by here: `mind.ts` says what he makes of it, the clock is set for what he waits for
 * then, and he is told what to do. Nobody else changes what he knows.
 */
let mind = AT_FIRST
export const mindNow = (): Mind => mind

/** What he is told before there is anything to tell. */
const START: Doing = doingOf(AT_FIRST)
const crew = atom({ plugin: 'busy-clawd', key: 'crew' } as const, START)

/** Takes in what has happened, when there is nothing to tell him yet. */
export function learn($: EngineInterface, news: News): Mind {
  const was = mind
  mind = hear(was, news, { chosen: chosenHere(), random: Math.random })
  if (mind === was) return mind
  if (waitsOf(mind).some((waits, i) => waits !== waitsOf(was)[i])) keepTo($, waitsOf(mind), then => void report($, then))
  // `usage.ts` finds out whether there is any, but he may know better: something got through, or someone has written.
  if (was.line.spent !== undefined && mind.line.spent === undefined) wakeUp()
  if (mind.line.spent?.isAtDesk) rememberDesk()

  return mind
}
/**
 * When he is told of each kind of news. Most of it he is `told` if it changes what he knows, and
 * - `quiet`: only if he does something else because of it, or there is a moment to play.
 * - `anew`: whatever he was told before. If he was loaded afresh, his old copy may have written since.
 * - `again`: even if it changes nothing, as a new copy that knows less may have sent him away in the classic layout.
 */
const TELLS: Readonly<Record<News['is'], 'told' | 'quiet' | 'anew' | 'again'>> = {
  // ---- A response ----
  asked: 'quiet',
  comesUp: 'quiet',
  begins: 'anew',
  ends: 'anew',
  endedAt: 'quiet',
  toldNo: 'quiet',
  startsOver: 'told',
  reloaded: 'told',
  // ---- His own work ----
  asks: 'told',
  answered: 'quiet',
  thinks: 'again',
  writes: 'again',
  tool: 'told',
  toolOver: 'told',
  started: 'told',
  compacts: 'told',
  compacted: 'told',
  word: 'told',
  // ---- Getting through ----
  triesAgain: 'quiet',
  stuck: 'told',
  maybeThrough: 'quiet',
  through: 'told',
  failed: 'quiet',
  usage: 'told',
  // ---- His agents ----
  agentBegan: 'told',
  agentEnded: 'told',
  startsAgents: 'quiet',
  placed: 'told',
  counted: 'told',
  left: 'quiet',
  // ---- Messages ----
  sends: 'quiet',
  sent: 'told',
  letter: 'told',
  // ---- What is left running beside him ----
  leftRunning: 'told',
  theirs: 'quiet',
  listed: 'told',
  over: 'told',
  forgotten: 'told',
}
/** Takes in what has happened, and tells him if that is news to him. */
export function report($: EngineInterface, news: News): Mind {
  const was = mind
  const when = TELLS[news.is]
  learn($, news)
  if (when === 'anew') told = ''
  const isTold = when !== 'quiet' || actOf(mind) !== actOf(was) || mind.moments !== was.moments
  if (mind === was ? when === 'again' : isTold) tell($)

  return mind
}

/** What he was last told, that as it was written, and what he knew then. `/clear` takes it out of `$.state`, and he is drawn again before anything new is there. */
let latest = START
let told = ''
let knew: Mind | undefined
/** Tells him what to do. It is never waited on, so it can't hold up a reply, a tool or an agent. */
export function tell($: EngineInterface): void {
  if (terminal.isClassic) void comeOrGo($, isBusy(mind), wasStopped(mind)).catch(() => undefined)
  if (mind === knew && told !== '') return
  knew = mind
  const doing = doingOf(mind)
  const written = JSON.stringify(doing)
  if (written === told) return
  told = written
  latest = doing
  void update($, crew, tellNow).catch(() => {
    told = ''
    // Once for all that was missed, or each of them would go on trying by itself for as long as it can't be written.
    waitFor($, 'tells him again', 1000, () => tell($))
  })
}
/**
 * Read as it is written, so whichever write lands last holds the latest. Once there is a newer copy, all that this one still
 * knows better is what Claude is writing.
 */
const tellNow = (was: Doing): Doing => {
  const doing = doingOf(mind)
  if ((was.copy ?? 0) <= mind.copy) return doing

  return mind.writes === undefined ? was : { ...was, act: doing.act, task: doing.task }
}
/** Takes in something he hears while something is being drawn. Nothing can be told then, so he is told in a moment. */
export function reportSoon($: EngineInterface, news: News): void {
  const was = mind
  if (learn($, news).silly !== was.silly) waitFor($, 'tells him in a moment', 1, () => tell($))
}
/** Another conversation has taken this one's place. What was told is kept with the last one, and he is only told once it is clear who works in this. */
export function startOver($: EngineInterface): void {
  learn($, { is: 'startsOver' })
  told = ''
}

/** What he is doing, for whoever draws him. Until something new is there after `/clear` it is what he was last told. */
export async function doingNow($: EngineInterface): Promise<Doing> {
  const kept = await read($, crew)

  return kept === START ? latest : kept
}
/** After a reload he picks up where he was. */
export async function pickUp($: EngineInterface): Promise<void> {
  const last = await read($, crew)
  if (last === START) return
  if (last.spent !== undefined) takeUp(last.spent)
  learn($, { is: 'reloaded', last })
}
