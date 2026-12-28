import type { On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'

import type { Doing, Mail } from '../types'
import { greet, step, typing } from './clicks'
import { begin, betweenOf, dropOf, hear, idleOf, move, tick, timeOf } from './motion'
import type { Live } from './motion'
import { test } from './patient'
import { deliver } from './post'
import { frame, HELPER_WIDTH, PER_COLUMN, PER_ROW, WIDTH } from './scenes'
import type { Part } from './scenes'

const [CLAY, PAPER, INK, GOLD] = ['#d97757', '#f4f1ea', '#1f1e1d', '#f2bd4b'] as const
const HOPPER = 1

// Small jumps and flashes there once were, a frame or two long: each stays gone.

// ---- Played by hand, the way `clawd.tsx` does it ----

type Film = { live: Live; tell: (now: Partial<Doing>, inRoom?: number) => void; play: (frames: number, see?: (parts: Part[], live: Live) => void) => Part[] }
/** `turn` is 0 for a plane or jelly to be next, and 1 for a call or a walk. */
const film = (start: Partial<Doing>, turn = 0, room = 0): Film => {
  let doing: Doing = { act: 'code', task: 'code', computer: 2, helpers: [], born: 9, mail: [{ id: 2 + turn, way: 'out' }], ...start }
  let now = room
  let i = 0
  const live = begin(doing)
  const draw = (): Part[] => {
    const helpers = typing(live)
    greet(live, false)
    return frame(live.scene, timeOf(live), live.computer, live.shown, { helpers, room: now }, dropOf(live), idleOf(live), false, betweenOf(live))
  }

  return {
    live,
    tell: (news, inRoom = now) => {
      now = inRoom
      hear(live, (doing = { ...doing, ...news }))
    },
    play: (frames, see) => {
      for (const end = i + frames; i < end; i++) {
        if (i % 3 === 0) tick(live)
        deliver(live, now, false)
        move(live, now, false)
        step(live, false)
        see?.(draw(), live)
      }
      return draw()
    },
  }
}
const letter = (way: Mail['way'], id = 9): { mail: Mail[] } => ({ mail: [{ id, way }] })
const to = (...ids: number[]): { mail: Mail[] } => ({ mail: ids.map((one, i) => ({ id: 9 + i, way: 'out', to: one })) })
const bodyOf = (parts: readonly Part[]): Part | undefined => parts.findLast(([, , w, , color]) => w === 24 && color === CLAY)
const minisOf = (parts: readonly Part[]): Part[] => parts.filter(([, , w, , color]) => w === 12 && color === CLAY)

test('on the big keyboard he stays put while a letter is there, and starts hopping from that key', () => {
  const wrong: unknown[] = []
  for (const turn of [0, 1]) {
    for (const way of ['in', 'out'] as const) {
      for (const next of ['command', 'reply', 'code', 'read', 'web'] as const) {
        // Claude has something else to do before the letter has gone, as it nearly always does.
        const { live, tell, play } = film({ act: 'think', computer: HOPPER }, turn)
        play(30)
        tell(letter(way))
        play(40)
        tell({ act: next })
        let was = bodyOf(play(0))
        play(120, (parts, { show }) => {
          const now = bodyOf(parts)
          const [dx, dy] = [(now?.[0] ?? 0) - (was?.[0] ?? 0), (now?.[1] ?? 0) - (was?.[1] ?? 0)]
          // A tenth of a second of a hop is three pixels up and two along, and while he is at the letter he doesn't move at all.
          if (Math.abs(dy) > 3 || Math.abs(dx) > (show === undefined ? 2 : 0)) wrong.push([turn, way, next, live.show?.age.toFixed(1), dx, dy])
          was = now
        })
      }
    }
  }
  expect(wrong).toEqual([])
})

test('an agent there was no room for pops up from behind the message box, also after he is drawn afresh or the window was wider', () => {
  const wrong: unknown[] = []
  for (const [name, wide] of [['drawn afresh', 2], ['narrowed', 4]] as const) {
    const { tell, play } = film({ act: 'team', helpers: [0, 1, 2, 3] }, 0, wide)
    play(30)
    tell({}, 2)
    play(30)
    // The first is done, so the third may come up.
    tell({ helpers: [1, 2, 3] })
    let count = minisOf(play(0)).length
    play(120, parts => {
      const minis = minisOf(parts)
      // It stands at 37 or 38. On its way up it is seen lower first.
      if (minis.length > count && Math.max(...minis.map(([, y]) => y)) < 40) wrong.push([name, 'there at once', minis.map(([x, y]) => [x, y])])
      count = minis.length
    })
  }
  expect(wrong).toEqual([])
})

test('a paper plane lands before there is a page', () => {
  const wrong: unknown[] = []
  for (const id of [0, 1, 2]) {
    const { live, tell, play } = film({ helpers: [0, 1, 2] }, 0, 3)
    play(45)
    tell(to(id))
    // A page is ten wide with an edge around it, and nothing else in paper is, wherever a mini stands.
    play(70, parts => {
      if (live.planes.length > 0 && parts.some(([x, y, w, h, color]) => x < 3 * HELPER_WIDTH && w === 10 && h >= 4 && y < 33 && color === PAPER)) wrong.push([id, live.planes[0]?.t.toFixed(1)])
    })
  }
  expect(wrong).toEqual([])
})

test('when he calls one agent after another, the next face only comes up once the last has gone', () => {
  const hats = ['#f2bd4b', '#2f8560', '#6aabf1']
  const wrong: unknown[] = []
  const { live, tell, play } = film({ helpers: [0, 1, 2] }, 1, 3)
  play(45)
  tell(to(0, 1, 2))
  const seen: number[] = []
  play(200, parts => {
    if (live.show?.way !== 'call') return
    // Whose hat is on his screen.
    const who = hats.findIndex(hat => parts.some(([x, , w, h, color]) => x > 3 * HELPER_WIDTH + 54 && w === 8 && h === 2 && color === hat))
    if (who >= 0 && who !== seen.at(-1)) seen.push(who)
  })
  if (JSON.stringify(seen) !== '[0,1,2]') wrong.push(seen)
  expect(wrong).toEqual([])
})

test('a message that is being put away is put away once, whatever else comes up meanwhile', () => {
  const wrong: unknown[] = []
  for (const turn of [0, 1]) {
    for (const after of [3, 6, 9, 12]) {
      // The response ends, and a follow-up that was already waiting starts the next at another computer.
      const { live, tell, play } = film({ act: 'code' }, turn)
      play(45)
      tell(letter('out'))
      play(45)
      tell({ act: 'done' })
      play(after)
      tell({ act: 'ponder', computer: 4 })
      let was = live.show?.away ?? 0
      play(40, () => {
        const now = live.show?.away
        if (now !== undefined && now < was) wrong.push([turn, after, `put away ${was.toFixed(2)}, then only ${now.toFixed(2)}`])
        was = now ?? was
      })
    }
  }
  expect(wrong).toEqual([])
})

test('a plane never turns up somewhere else all at once when agents beside the one it is for leave', () => {
  let most = 0
  for (let before = 0; before <= 45; before += 5) {
    // Two agents finish, and then one that had finished before gets a message.
    const { live, tell, play } = film({ helpers: [0, 1, 2] }, 0, 5)
    play(45)
    tell({ helpers: [2] })
    play(before)
    tell(to(7))
    let was: number | undefined
    play(90, parts => {
      // The plane is all that is drawn over the minis' heads.
      const left = live.planes.length === 0 ? undefined : Math.min(...parts.filter(([x, y, , h, color]) => x < 5 * HELPER_WIDTH && y < 28 && h <= 2 && color === PAPER).map(([x]) => x))
      if (left !== undefined && was !== undefined && Number.isFinite(left) && Number.isFinite(was)) most = Math.max(most, Math.abs(left - was))
      was = left
    })
  }
  // In a frame it flies about seven pixels at most, and its nose moves a few more as it turns.
  expect(most < 20 ? 'it glides' : `it is ${most} further`).toBe('it glides')
})

test('a mini that is done takes its hop from the ground, also when a message comes just then', () => {
  const wrong: unknown[] = []
  for (let after = 0; after < 40; after += 2) {
    const { live, tell, play } = film({ helpers: [0] }, 1, 1)
    play(45)
    tell(to(0))
    play(20 + after)
    tell({ helpers: [] })
    let was: { top: number; reads: boolean } | undefined
    play(120, parts => {
      const [mini] = minisOf(parts)
      const now = mini && { top: mini[1], reads: live.helpers[0]?.reads !== undefined }
      // The message is read, and there it goes on.
      if (was?.reads === true && now?.reads === false && Math.abs(now.top - was.top) > 2) wrong.push([after, was.top, now.top])
      was = now
    })
  }
  expect(wrong).toEqual([])
})

test('a new mini is never drawn standing there before it has come up', () => {
  const live = begin({ act: 'team', task: 'code', computer: 2, helpers: [], born: 0 })
  hear(live, { act: 'team', task: 'code', computer: 2, helpers: [0, 1], born: 2 })
  // Drawn between two ticks, as after a resize.
  const parts = frame(live.scene, timeOf(live), live.computer, live.shown, { helpers: live.helpers, room: 3 })
  expect(minisOf(parts).length).toBe(0)
})

test('an agent that finished while there was no room for it does not shoot up only to duck', () => {
  const wrong: unknown[] = []
  for (let after = 0; after < 40; after++) {
    const { live, tell, play } = film({ act: 'team', helpers: [0, 1] }, 0, 1)
    // The second only waits, as it does after coming when the first was there already.
    Object.assign(live.helpers[1] ?? {}, { risen: 0 })
    play(60)
    tell({ helpers: [1] })
    play(after)
    tell({ helpers: [] })
    let was: number | undefined
    play(120, () => {
      const drop = live.helpers.find(({ id, isHidden }) => id === 1 && isHidden !== true)?.drop
      if (was !== undefined && drop !== undefined && was - drop > 6) wrong.push([after, was, drop])
      was = drop
    })
  }
  expect(wrong).toEqual([])
})

// ---- The same on a mounted drawing ----

const beside = (floatColumns: number) =>
  ({ plugin: 'busy-clawd', component: 'BesidePrompt', requestId: 'site:beside-prompt', props: { maxColumns: 12, floatRows: 14, floatColumns, isWorking: false, view: {} }, surface: 'desktop' }) as const
const engine = (on: On): void => {
  mock.clock(on, { now: 1_000_000 })
  on('agent.list', () => ({ value: [] }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
}
const partsOf = (boxes: readonly { props: Record<string, unknown> }[]): Part[] =>
  boxes
    .filter(({ props }) => typeof props.backgroundColor === 'string')
    .map(({ props }) => {
      const round = (n: unknown, per: number): number => Math.round(Number(n) * per * 2) / 2
      return [round(props.left, PER_COLUMN), round(props.top, PER_ROW), round(props.width, PER_COLUMN), round(props.height, PER_ROW), String(props.backgroundColor)]
    })

test('when the window changes width he is where he belongs at once, and stays there', async ($, on) => {
  engine(on)
  const ui = await $.ui.mount(beside(150))
  const drawn = async (): Promise<Part[]> => partsOf(await ui.findAll({ type: 'Box', in: 'clawd-0' }))
  await ui.advance(1000)
  const seen: unknown[] = []
  for (const [floatColumns, room] of [[90, 1], [150, 5], [100, 3]] as const) {
    await ui.redraw(beside(floatColumns).props as never)
    // The app measures the new region and has him drawn once more, before his next tick.
    await ui.resize({ columns: Math.floor((WIDTH + room * HELPER_WIDTH) / PER_COLUMN), rows: 4 })
    const parts = await drawn()
    seen.push([room, bodyOf(parts)?.[0], parts.every(([x, , w]) => x + w <= WIDTH + room * HELPER_WIDTH)])
    await ui.advance(500)
  }
  expect(seen).toEqual([1, 5, 3].map(room => [room, room * HELPER_WIDTH + 24, true]))
  await ui.unmount()
})

test('with motion turned down an agent that finishes neither hops nor throws sparks', async ($, on) => {
  engine(on)
  const ui = await $.ui.mount(beside(150))
  await ui.setMotionReduced(true)
  await $.turn.start({ text: 'hi', turnId: 't1' })
  for (const id of ['a', 'b']) await $.turn.start({ text: '', turnId: id, agentId: id })
  await ui.advance(1000)
  await $.turn.complete({ turnId: 'a', agentId: 'a', answer: '', reason: 'answer', isAborted: false, toolUses: [], usage: { inputTokens: 0, outputTokens: 0 } } as never)
  const looks = new Set<string>()
  let sparks = 0
  for (let i = 0; i < 60; i++) {
    await ui.advance(33)
    const minis = partsOf(await ui.findAll({ type: 'Box', in: 'clawd-0' })).filter(([x]) => x < 5 * HELPER_WIDTH)
    looks.add(JSON.stringify(minis.filter(([, , , , color]) => color !== INK)))
    sparks = Math.max(sparks, minis.filter(([, y, w, h, color]) => y < 33 && w <= 1 && h <= 1 && color === GOLD).length)
  }
  // Before, happy with it, and gone.
  expect([looks.size <= 3 ? 'still' : `${looks.size} different pictures`, sparks]).toEqual(['still', 0])
  await ui.unmount()
})

test('with motion turned down he is drawn still at once when the window changes width', async ($, on) => {
  engine(on)
  const ui = await $.ui.mount(beside(150))
  const drawn = async (): Promise<Part[]> => partsOf(await ui.findAll({ type: 'Box', in: 'clawd-0' }))
  await ui.setMotionReduced(true)
  await $.turn.start({ text: 'hi', turnId: 't1' })
  for (const id of ['a', 'b', 'c']) await $.turn.start({ text: '', turnId: id, agentId: id })
  await ui.advance(3000)
  await ui.redraw(beside(100).props as never)
  const first = JSON.stringify(await drawn())
  await ui.advance(500)
  expect(first === JSON.stringify(await drawn()) ? 'still' : 'one picture, and then another').toBe('still')
  await ui.unmount()
})

test('motion turned down partway through an idle stops that too', async ($, on) => {
  engine(on)
  const ui = await $.ui.mount(beside(150))
  const drawn = async (): Promise<string> => JSON.stringify(partsOf(await ui.findAll({ type: 'Box', in: 'clawd-0' })))
  let most = 0
  // Whichever he starts with: the shortest takes three seconds.
  for (let round = 0; round < 4; round++) {
    await ui.advance(round === 0 ? 4600 : 41_000)
    await ui.setMotionReduced(true)
    await ui.advance(200)
    const looks = new Set<string>()
    for (let i = 0; i < 80; i++) {
      await ui.advance(100)
      looks.add(await drawn())
    }
    most = Math.max(most, looks.size)
    await ui.setMotionReduced(false)
  }
  expect(most <= 2 ? 'still' : `${most} different pictures`).toBe('still')
  await ui.unmount()
})
