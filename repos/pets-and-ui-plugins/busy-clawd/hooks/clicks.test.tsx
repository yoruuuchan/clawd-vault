import type { ClientPointerEvent, On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'

import type { Act, Doing } from '../types'
import { greet, isGreeting, press, step, typing } from './clicks'
import { IDLES } from './idles'
import { begin, betweenOf, dropOf, FINISH, FRAMES_PER_TICK, hear, idleOf, move, tick, timeOf } from './motion'
import type { Live } from './motion'
import { test } from './patient'
import { INSET } from './pixels'
import { COMPUTERS, frame, HEIGHT, HELPER_WIDTH, isScreenAct, MOST_HELPERS, PER_COLUMN, PER_ROW, WIDTH } from './scenes'
import type { Part, Scene } from './scenes'

const BLUE = '#6aabf1'
const CLAY = '#d97757'
const HAND = '#bf5f3e'
const INK = '#1f1e1d'
const LINE = '#9aa8a0'
const WORK = ['command', 'reply', 'code', 'read', 'web', 'team'] as const
const DESK = [...WORK, 'think', 'pause'] as const
/** Frames: the longest wait and a little for the eyes to come round, and a second. */
const CAP = 15
const SECOND = 30

const doing = (act: Act, helpers: number[] = [], computer = 1): Doing => ({ act, task: 'reply', computer, helpers, born: 9 })

// ---- One of him, played the way `clawd.tsx` plays him ----

type Actor = { live: Live; room: number; now: () => Part[]; skip: (frames: number) => void; next: () => Part[]; click: (x: number, y: number) => void; clickHim: () => void; clickMini: (id: number) => void }
const actor = (live: Live, room = 0, isStill = false): Actor => {
  let frames = 0
  /** Moves on without drawing, which is most of the work. */
  const skip = (count: number): void => {
    for (let i = 0; i < count; i++) {
      frames = (frames + 1) % FRAMES_PER_TICK
      if (frames === 0) tick(live, !isStill)
      move(live, room, isStill)
      step(live, isStill)
    }
  }
  const now = (): Part[] => {
    const shown = isStill && live.shown !== undefined ? { act: live.shown.act, t: 18 } : live.shown
    const helpers = isStill ? live.helpers.map(helper => ({ ...helper, age: 60, isBlinking: false })) : typing(live)
    greet(live, isStill)
    return frame(live.scene, isStill ? 18 : timeOf(live), live.computer, shown, { helpers, room }, dropOf(live), idleOf(live), !isStill && live.lids.shut > 0, isStill ? { beat: 0, isResting: true } : betweenOf(live))
  }
  const click = (x: number, y: number): void => press(live, room, down(x, y), now)
  const clickBody = (part: Part | undefined): void => {
    if (part === undefined) throw new Error('nobody there')
    // Near the top, where a hop, a desk or a book never hides him.
    click(part[0] + part[2] / 2, part[1] + Math.min(1, part[3] / 2))
  }

  return {
    live,
    room,
    now,
    skip,
    next: () => {
      skip(1)
      return now()
    },
    click,
    clickHim: () => clickBody(bodyOf(now())),
    clickMini: id => {
      const left = (room - 1 - (live.helpers.find(helper => helper.id === id)?.place ?? 0)) * HELPER_WIDTH
      clickBody(now().find(([x, , w, , color]) => w === 12 && color === CLAY && x > left && x < left + 2 + INSET))
    },
  }
}
const down = (x: number, y: number, button: ClientPointerEvent['button'] = 'left'): ClientPointerEvent => {
  const fine = { x: x / PER_COLUMN, y: y / PER_ROW }

  return { type: 'down', x: Math.floor(fine.x), y: Math.floor(fine.y), fine, ...(button && { button }) }
}
/** Nobody blinks and nothing is due, for tests about something else. */
const calm = (live: Live): Live => {
  for (const { lids } of [live, ...live.helpers]) Object.assign(lids, { shut: 0, next: 1e9 })
  if (live.scene === 'idle') live.untilIdle = 1e9

  return live
}
const asleep = (): Live => {
  const live = calm(begin(doing('idle')))
  return Object.assign(live, { scene: 'sleep', wanted: 'sleep', since: 60, aloft: 6 })
}
const idling = (which: number, t: number): Live => Object.assign(calm(begin(doing('idle'))), { idle: { which, t } })
const run = (one: Actor, frames: number): Part[][] => Array.from({ length: frames }, () => one.next())

// ---- What can be seen ----

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
/** All of him is to the left of this, and his screen to the right, with no minis. */
const SCREENS_FROM = 54
const bodyOf = (parts: readonly Part[]): Part | undefined => parts.findLast(([, , w, , color]) => w === 24 && color === CLAY)
/** What there is besides him: the screen, the bubble and anything he holds. */
const rest = (parts: readonly Part[]): Part[] => parts.filter(([x, , , , color]) => x >= SCREENS_FROM || ![CLAY, HAND, INK].includes(color))
const pieces = (parts: readonly Part[]): Part[] => parts.filter(([x, , , , color]) => x < SCREENS_FROM && [CLAY, HAND].includes(color))
/** Two eyes of three dots each, straight ahead on his face. */
const isSmiling = (parts: readonly Part[], isAhead = true): boolean => {
  const body = bodyOf(parts)
  if (body === undefined) return false
  const dots = parts.filter(([x, y, w, h, color]) => w === 2 && h === 2 && color === INK && x >= body[0] && x < body[0] + 24 && y <= body[1] + 8)
  const at = body[0] + 4

  return dots.length === 6 && (!isAhead || same(dots.map(([x]) => x), [at - 2, at, at + 2, at + 12, at + 14, at + 16]))
}
/** The top of his right arm. */
const armOf = (parts: readonly Part[]): number => parts.findLast(([, , w, h, color]) => w === 5 && h === 4 && color === CLAY)?.[1] ?? 0
const miniParts = (parts: readonly Part[], place: number, room: number): Part[] => {
  const left = (room - 1 - place) * HELPER_WIDTH
  return parts.filter(([x]) => x >= left && x < left + HELPER_WIDTH).map(([x, ...others]) => [x - left - INSET, ...others])
}
/** A mini's smile is the only thing it has in ink a whole dot high. */
const isMiniSmiling = (parts: readonly Part[]): boolean => parts.filter(([, , w, h, color]) => w === 1 && h === 1 && color === INK).length === 6
const miniHand = (parts: readonly Part[]): number => parts.find(([, , w, h, color]) => w === 2 && h === 2 && color === HAND)?.[1] ?? 0
const isInside = (parts: readonly Part[], width: number): boolean => parts.every(([x, y, w, h]) => x >= 0 && y >= 0 && x + w <= width && y + h <= HEIGHT)
/** How big a step is: how many dots change from one frame to the next. Dots are half his pixels, as the minis move by halves. */
const change = (a: readonly Part[], b: readonly Part[]): number => {
  if (same(a, b)) return 0
  const dots = (parts: readonly Part[]): Map<number, string> => {
    const all = new Map<number, string>()
    parts.forEach(([x, y, w, h, color]) => {
      for (let j = y * 2; j < (y + h) * 2; j++) for (let i = x * 2; i < (x + w) * 2; i++) all.set(j * 1000 + i, color)
    })
    return all
  }
  const [before, after] = [dots(a), dots(b)]
  let count = 0
  after.forEach((color, at) => (count += before.get(at) === color ? 0 : 1))
  before.forEach((_, at) => (count += after.has(at) ? 0 : 1))

  return count
}
const steps = (seen: readonly Part[][]): number[] => seen.slice(1).map((now, i) => change(seen[i] ?? [], now))

// ---- Him ----

test('clicked while he stands about, he smiles and waves for one to two seconds, then stands as before', () => {
  const him = actor(calm(begin(doing('idle'))))
  const standing = him.now()
  him.clickHim()
  const seen = run(him, 90)
  const smiles = seen.filter(parts => isSmiling(parts)).length
  expect(isSmiling(seen[1] ?? [])).toBe(true)
  expect([smiles >= SECOND, smiles <= 2 * SECOND]).toEqual([true, true])
  // Up as high as in the wave he does by himself, with more than one swing, a little at a time, and down again.
  const arms = seen.map(armOf)
  const turns = arms.filter((y, i) => y !== arms[i - 1]).filter((y, i, path) => y < (path[i - 1] ?? 99) && y < (path[i + 1] ?? 99))
  expect([Math.min(...arms), turns.length >= 2]).toEqual([27, true])
  expect(Math.max(...arms.slice(1).map((y, i) => Math.abs(y - (arms[i] ?? y)))) <= 2).toBe(true)
  expect(same(seen.at(-1), standing)).toBe(true)
  expect(isGreeting(him.live)).toBe(false)
})

const SMILERS = ['Waves', 'Meets a butterfly', 'Watches a sprout grow', 'Moonwalks']
test('clicked during any of his idles, he only smiles, and the idle goes on undisturbed', () => {
  IDLES.forEach(({ name, lasts }, which) => {
    // In two of them his face is out of sight for a while, so his smile comes when it shows again.
    const isHiding = name === 'Turns round' || name === 'Hides, then peeks'
    for (const from of [0.1, 0.45, 0.8, ...(isHiding ? [0.7] : [])].map(p => Math.floor(p * lasts))) {
      const [him, twin] = [actor(idling(which, from)), actor(idling(which, from))]
      him.clickHim()
      const frames = isHiding ? (lasts + 15) * 3 : 60
      let first = -1
      let smiles = 0
      for (let i = 0; i < frames; i++) {
        const [parts, others] = [him.next(), twin.next()]
        expect([name, from, i, same(pieces(parts), pieces(others)), same(rest(parts), rest(others))]).toEqual([name, from, i, true, true])
        expect(same(him.live.idle, twin.live.idle)).toBe(true)
        if (isSmiling(parts) && !isSmiling(others, false)) {
          smiles += 1
          if (first === -1) first = i
        }
      }
      // Some have him smiling by himself for part of the time.
      if (!SMILERS.includes(name)) expect([name, from, first >= 0 && (isHiding || first <= CAP + 3), smiles >= 20, smiles <= SECOND]).toEqual([name, from, true, true, true])
    }
  })
})

test('clicked while he ponders, he smiles and waves under his thought, which goes on as it was', () => {
  const [him, twin] = [actor(calm(begin(doing('ponder')))), actor(calm(begin(doing('ponder'))))]
  for (const one of [him, twin]) run(one, 10)
  him.clickHim()
  const seen: Part[][] = []
  for (let i = 0; i < 80; i++) {
    seen.push(him.next())
    expect(same(rest(seen.at(-1) ?? []).filter(([, y]) => y < 28), rest(twin.next()).filter(([, y]) => y < 28))).toBe(true)
    expect((seen.at(-1) ?? []).some(([, , w, h]) => w === 20 && h === 10)).toBe(true)
  }
  expect([seen.filter(parts => isSmiling(parts)).length >= SECOND, Math.min(...seen.map(armOf))]).toEqual([true, 27])
  expect(same(seen.at(-1), twin.now())).toBe(true)
})

test('clicked at any desk he looks straight out and smiles for about a second, hands still, and his screen carries on', () => {
  for (let computer = 0; computer < COMPUTERS; computer++) {
    for (const act of DESK) {
      const [him, twin] = [actor(calm(begin(doing(act, [], computer)))), actor(calm(begin(doing(act, [], computer))))]
      for (const one of [him, twin]) run(one, 40)
      him.clickHim()
      const seen: Part[][] = []
      for (let i = 0; i < 60; i++) {
        seen.push(him.next())
        // His screen and his thought don't know about it.
        const others = twin.next()
        const beyond = (parts: readonly Part[]): Part[] => parts.filter(([x, y]) => x >= SCREENS_FROM || y < 14)
        expect([computer, act, i, same(beyond(seen.at(-1) ?? []), beyond(others))]).toEqual([computer, act, i, true])
      }
      const smiles = seen.filter(parts => isSmiling(parts))
      expect([computer, act, smiles.length >= 20, smiles.length <= SECOND, isSmiling(seen.at(-1) ?? [])]).toEqual([computer, act, true, true, false])
      expect(seen.findIndex(parts => isSmiling(parts)) <= CAP + 3).toBe(true)
      // No wave, and nothing of him stirs while he smiles.
      expect(new Set(smiles.map(parts => JSON.stringify(pieces(parts)))).size).toBe(1)
      expect(smiles.every(parts => same(pieces(parts).map(([, y, w, h]) => [y, w, h]), pieces(frame('pause', 0, computer)).map(([, y, w, h]) => [y, w, h])))).toBe(true)
    }
  }
})

test('clicked in his sleep he opens his eyes, then waves, and stays awake: forty seconds to an idle, five minutes to sleep', () => {
  for (const since of [60, 67, 84]) {
    const him = actor(Object.assign(asleep(), { since }))
    const zs = him.now().filter(([, , , , color]) => color === LINE).length
    him.clickHim()
    const seen = run(him, 90)
    const isOpen = (parts: readonly Part[]): boolean => parts.filter(([, , w, h, color]) => w === 2 && h === 4 && color === INK).length === 2
    expect(isOpen(seen[0] ?? [])).toBe(true)
    // A short beat with his eyes just open, and only then the wave.
    const wave = seen.findIndex(parts => isSmiling(parts))
    expect([wave >= 8, wave <= CAP, seen.slice(0, wave).every(parts => isOpen(parts) && armOf(parts) === 36)]).toEqual([true, true, true])
    expect(Math.min(...seen.map(armOf))).toBe(27)
    // His Zs go a little at a time.
    const left = [zs, ...seen.map(parts => parts.filter(([, , , , color]) => color === LINE).length)]
    expect([zs > 4, left.at(-1), left.slice(1).every((n, i) => (left[i] ?? 0) - n <= 1)]).toEqual([true, 0, true])
    expect(him.live.scene).toBe('idle')
  }
  const him = actor(asleep())
  him.clickHim()
  let ticks = 0
  let idleAt = -1
  let asleepAt = -1
  while (asleepAt === -1 && ticks < 4000) {
    him.skip(3)
    ticks += 1
    if (idleAt === -1 && him.live.idle !== undefined) idleAt = ticks
    if (him.live.scene === 'sleep') asleepAt = ticks
  }
  expect([Math.abs(idleAt - 400) <= 2, asleepAt >= 3000 && asleepAt <= 3115]).toEqual([true, true])
  // Work that has just come in gets him up by itself, and nothing puts that off.
  const busy = actor(asleep())
  hear(busy.live, doing('ponder'))
  busy.clickHim()
  // As long as his snores take to go.
  run(busy, 12)
  expect([busy.live.scene, isGreeting(busy.live)]).toEqual(['ponder', false])
})

test('he ignores a click while he celebrates, ducks or is already answering one', () => {
  const party = actor(calm(begin(doing('reply'))))
  run(party, 60)
  hear(party.live, doing('done'))
  while (party.live.swap === undefined) party.next()
  // All the way down, up again and through the whole celebration.
  let frames = 0
  while (party.live.scene !== 'idle') {
    if (bodyOf(party.now()) !== undefined) party.clickHim()
    expect(isGreeting(party.live)).toBe(false)
    party.next()
    frames += 1
  }
  expect(frames > 80).toBe(true)
  // Clicked again and again, his wave is the same one, and it ends when it would have.
  const [once, often] = [actor(calm(begin(doing('idle')))), actor(calm(begin(doing('idle'))))]
  once.clickHim()
  often.clickHim()
  for (let i = 0; i < 46; i++) {
    expect(same(often.next(), once.next())).toBe(true)
    often.clickHim()
  }
})

// ---- The minis ----

test('a clicked mini stops, looks straight out, smiles and waves, then types on from where it was, and nobody else does', () => {
  const room = 3
  for (const id of [0, 1, 2]) {
    const [team, twin] = [0, 1].map(() => actor(calm(begin(doing('team', [0, 1, 2], 2))), room)) as [Actor, Actor]
    for (const one of [team, twin]) run(one, 40)
    team.clickMini(id)
    const seen: Part[][] = []
    for (let i = 0; i < 90; i++) {
      const [parts, others] = [team.next(), twin.next()]
      seen.push(miniParts(parts, id, room))
      const elsewhere = [0, 1, 2].filter(place => place !== id)
      expect(elsewhere.every(place => same(miniParts(parts, place, room), miniParts(others, place, room)))).toBe(true)
      // He doesn't look up either.
      const his = (all: Part[]): Part[] => all.filter(([x, , , , color]) => x >= room * HELPER_WIDTH && x < room * HELPER_WIDTH + SCREENS_FROM && [CLAY, HAND, INK].includes(color))
      expect(same(his(parts), his(others))).toBe(true)
    }
    const smiles = seen.filter(isMiniSmiling)
    expect([id, smiles.length >= SECOND, smiles.length <= 2 * SECOND, isMiniSmiling(seen.at(-1) ?? [])]).toEqual([id, true, true, false])
    // Its eyes are as far from one side of its face as from the other.
    const eyes = (smiles[5] ?? []).filter(([, , w, h, color]) => w === 1 && h === 1 && color === INK).map(([x]) => x)
    expect(Math.min(...eyes) - 1).toBe(13 - (Math.max(...eyes) + 1))
    // Its arm goes up beside its head, in the clear between it and its laptop, and nothing is drawn over it.
    expect(Math.min(...smiles.map(miniHand)) <= 37).toBe(true)
    smiles.forEach(parts => {
      const at = parts.findIndex(([, , w, h, color]) => w === 2 && h === 2 && color === HAND)
      const [x = 0, y = 0] = parts[at] ?? []
      expect(parts.every(([left, top, w, h, color], i) => i === at || color === CLAY || left >= x + 2 || left + w <= x || top >= y + 2 || top + h <= y)).toBe(true)
    })
    // It typed nothing meanwhile.
    const screen = (parts: readonly Part[]): string => JSON.stringify(parts.filter(([x, y]) => x >= 17 && y < 45))
    expect(new Set(smiles.map(screen)).size).toBe(1)
  }
})

test('a mini that is leaving, or still on its way up, ignores a click', () => {
  const room = MOST_HELPERS
  const team = actor(calm(begin(doing('team', [], 2))), room)
  hear(team.live, doing('team', [0], 2))
  let ups = 0
  for (let i = 0; i < 12; i++) {
    const parts = team.next()
    const top = parts.find(([x, , w, , color]) => x < room * HELPER_WIDTH && w === 12 && color === CLAY)
    if (top !== undefined) {
      team.click(top[0] + 6, top[1] + 0.5)
      ups += 1
    }
    expect(isGreeting(team.live)).toBe(false)
  }
  expect(ups >= 6).toBe(true)
  run(team, 30)
  hear(team.live, doing('team', [], 2))
  while (team.live.helpers.length > 0) {
    if (team.now().some(([x, , w, , color]) => x < room * HELPER_WIDTH && w === 12 && color === CLAY)) team.clickMini(0)
    expect(isGreeting(team.live)).toBe(false)
    team.next()
  }
})

test('a mini on its way along is clicked where it is drawn, and one that finishes partway through a wave goes at once', () => {
  const room = MOST_HELPERS
  const team = actor(calm(begin(doing('team', [0, 1, 2], 2))), room)
  hear(team.live, doing('team', [1, 2], 2))
  while (team.live.helpers.length === 3 || (team.live.helpers[1]?.place ?? 0) % 1 === 0) team.next()
  run(team, 6)
  const { place } = team.live.helpers[1] ?? { place: 0 }
  expect(place > 1 && place < 2).toBe(true)
  const left = (room - place - 1) * HELPER_WIDTH
  team.click(left + 7, 44)
  expect(isGreeting(team.live)).toBe(true)
  const seen = run(team, 60)
  expect(isMiniSmiling(miniParts(seen[35] ?? [], 1, room))).toBe(true)
  expect(seen.some(parts => isMiniSmiling(miniParts(parts, 0, room)))).toBe(false)

  const twins = [0, 1].map(() => actor(calm(begin(doing('team', [0, 1], 2))), room)) as [Actor, Actor]
  twins[0].clickMini(1)
  for (const one of twins) {
    run(one, 20)
    hear(one.live, doing('team', [0], 2))
  }
  for (let i = 1; i <= 80; i++) {
    const [parts, others] = twins.map(one => one.next()) as [Part[], Part[]]
    // Three frames for its arm to come down. Its little screen is a few letters behind, and that is all.
    const its = (all: Part[]): Part[] => miniParts(all, 1, room).filter(([x]) => x < 16)
    if (i >= 3) expect([i, same(its(parts), its(others))]).toEqual([i, true])
    expect(same(twins[0].live.helpers.map(({ id, leaving }) => [id, leaving]), twins[1].live.helpers.map(({ id, leaving }) => [id, leaving]))).toBe(true)
  }
})

// ---- Nothing waits for it ----

/**
 * Deals one of him the other's luck: how long until each next blink, and which idle it is this time. Whether it was time for
 * either is theirs alone, and is what gets compared.
 */
const deal = (from: Live, to: Live): void => {
  Object.assign(to.lids, from.lids)
  to.helpers.forEach((helper, i) => Object.assign(helper.lids, from.helpers[i]?.lids))
  if (to.idle !== undefined && from.idle !== undefined) to.idle.which = from.idle.which
  to.lately = [...from.lately]
}
/** What has nothing to do with his hands, and so must be the same in every frame. */
const course = ({ wanted, lids, helpers }: Live): string => JSON.stringify([wanted, lids.shut, helpers.map(({ lids: { shut }, ...helper }) => [helper, shut])])
/** What he goes on to do. He finishes a movement first, and clicked he may be in another one, so it may come that much sooner or later. */
const turning = ({ scene, computer, idle }: Live): string => JSON.stringify([scene, computer, idle !== undefined && idle.away === undefined])

test('however often he and the minis are clicked, every scene, idle and celebration still comes, no later than one movement takes', () => {
  const news: [number, Doing][] = [
    [200, doing('ponder', [], 1)], [260, doing('command', [], 1)], [400, doing('think', [], 1)], [430, doing('reply', [], 1)],
    [520, doing('team', [0, 1], 1)], [700, doing('team', [0, 1, 2], 1)], [760, doing('team', [1, 2], 1)], [900, doing('reply', [], 1)],
    [1000, doing('done', [], 1)], [2700, doing('ponder', [], 4)], [2740, doing('pause', [], 4)], [2800, doing('think', [], 4)], [2900, doing('read', [], 4)], [3100, doing('done', [], 4)],
  ]
  for (const every of [5, 37, 97]) {
    const [one, alone] = [actor(begin(doing('idle')), 3), actor(begin(doing('idle')), 3)]
    let greeted = 0
    const clicked: [string, number][] = []
    const others: [string, number][] = []
    for (let i = 0; i < 4000; i++) {
      news.filter(([at]) => at === i).forEach(([, what]) => [one, alone].forEach(({ live }) => hear(live, what)))
      deal(one.live, alone.live)
      if (i % every === 0) {
        if (bodyOf(one.now()) !== undefined) one.clickHim()
        one.live.helpers.filter(({ place, isHidden }) => place < 3 && isHidden !== true).forEach(({ place }) => one.click((2 - place) * HELPER_WIDTH + 7, 44))
      }
      one.skip(1)
      alone.skip(1)
      greeted += isGreeting(one.live) ? 1 : 0
      expect([every, i, course(one.live)]).toEqual([every, i, course(alone.live)])
      ;([[clicked, one], [others, alone]] as const).forEach(([list, { live }]) => {
        if (list.at(-1)?.[0] !== turning(live)) list.push([turning(live), i])
      })
    }
    expect([every, clicked.map(([what]) => what)]).toEqual([every, others.map(([what]) => what)])
    expect([every, clicked.filter(([, at], n) => Math.abs(at - (others[n]?.[1] ?? 0)) > FINISH + FRAMES_PER_TICK)]).toEqual([every, []])
    expect(greeted > 300).toBe(true)
  }
})

test('when work starts partway through, his arm is down within three frames and he goes at the same moment', () => {
  for (const [from, to] of [['idle', 'ponder'], ['idle', 'team'], ['ponder', 'command'], ['think', 'reply'], ['command', 'think']] as const) {
    for (const after of [1, 2, 3, 6, 10, 15, 22, 30, 38, 46, 49]) {
      const [him, twin] = [actor(calm(begin(doing(from)))), actor(calm(begin(doing(from))))]
      for (const one of [him, twin]) one.skip(48)
      him.clickHim()
      let since = 0
      let arm = 36
      for (let i = 0; i < 90; i++) {
        if (i === after) for (const one of [him, twin]) hear(one.live, doing(to))
        const [parts, others] = [him.next(), twin.next()]
        const isOff = twin.live.swap !== undefined || twin.live.scene !== from
        since += isOff ? 1 : 0
        if (since >= 3) expect([from, to, after, i, isGreeting(him.live)]).toEqual([from, to, after, i, false])
        // From his feet, he looks no different from then on.
        if (since >= 3 && from !== 'command') expect([from, to, after, i, same(parts, others)]).toEqual([from, to, after, i, true])
        // Down in steps rather than all at once, allowing for how far he has ducked himself.
        const drop = Math.round(dropOf(him.live))
        if ((since === 1 || since === 2) && from === 'idle') expect(armOf(parts) - drop - arm <= 4).toBe(true)
        arm = armOf(parts) - drop
      }
    }
  }
})

test('an idle that falls due during a wave starts on time, with his arm down in three frames and the smile going on', () => {
  const which = IDLES.findIndex(({ name }) => name === 'Has a coffee')
  for (const untilIdle of [0, 1, 4, 9, 14]) {
    const live = calm(begin(doing('idle')))
    live.untilIdle = untilIdle
    live.lately = IDLES.map((_, i) => i).filter(i => i !== which)
    const him = actor(live)
    him.clickHim()
    let since = 0
    let smiles = 0
    for (let i = 1; i <= 90; i++) {
      const parts = him.next()
      since += live.idle === undefined ? 0 : 1
      if (since === 1) expect(Math.ceil(i / 3)).toBe(untilIdle + 1)
      if (since >= 4) expect(armOf(parts) >= 36).toBe(true)
      smiles += isSmiling(parts) ? 1 : 0
    }
    expect([untilIdle, since > 0, smiles >= 25]).toEqual([untilIdle, true, true])
  }
})

// ---- Never a snap ----

/** The computer whose keyboard he hops about on. */
const HOPS = 1
/** Him and his face, without his screen. */
const whole = (parts: readonly Part[]): Part[] => parts.filter(([x, , , , color]) => x < SCREENS_FROM && [CLAY, HAND, INK].includes(color))
/** The poses he goes through, each once, however long he holds it. */
const path = (seen: readonly Part[][], of_: (parts: readonly Part[]) => Part[] = pieces): string[] => seen.map(parts => JSON.stringify(of_(parts))).filter((now, i, them) => now !== them[i - 1])

const frames = (from: number, count: number, by = 1): number[] => Array.from({ length: count }, (_, i) => from + i * by)
/** Every frame of a hop there and back, of a keystroke with each hand and of the end of a burst of them, and a few while he only scrolls. */
const SWEEPS: readonly (readonly [string, Act, number, readonly number[]])[] = [
  ['a hop', 'command', HOPS, frames(30, 24)],
  ['the hop back', 'command', HOPS, frames(54, 24)],
  ...[0, 2, 3, 4].map(computer => ['a keystroke', 'command', computer, [...frames(30, 12), ...frames(66, 6, 2)]] as const),
  ...[0, 1, 2, 3, 4].map(computer => ['scrolling', 'read', computer, frames(38, 6, 3)] as const),
]
for (const [what, act, computer, points] of SWEEPS) {
  test(`clicked at any point of ${what} at computer ${computer}, he comes to rest first, within half a second, and starts again from there`, () => {
    // Seven seconds of him with nobody clicking, for how big his steps ever are and what he does next.
    const plain = run(actor(calm(begin(doing(act, [], computer)))), 210)
    const most = Math.max(...steps(plain.map(whole)))
    const still = pieces(frame('pause', 0, computer))
    const heights = (parts: readonly Part[]): string => pieces(parts).map(([, y]) => y).join()
    for (const from of points) {
      const him = actor(calm(begin(doing(act, [], computer))))
      him.skip(from)
      const before = him.now()
      him.clickHim()
      const seen = run(him, 66)
      const smiles = seen.map(parts => isSmiling(parts))
      const first = smiles.indexOf(true)
      const last = smiles.lastIndexOf(true)
      const where = [computer, act, from]
      // Clicked just as he takes off, he still has the whole hop to land.
      expect([...where, 'smiles in time', first, first >= 0 && first <= CAP + 3 + (computer === HOPS ? FRAMES_PER_TICK : 0)]).toEqual([...where, 'smiles in time', first, true])
      // On the ground and off the keys the whole time he smiles.
      expect([...where, 'at rest', seen.slice(first, last + 1).every(parts => heights(parts) === heights(still))]).toEqual([...where, 'at rest', true])
      const biggest = Math.max(...steps([before, ...seen].map(whole)))
      // Coming to rest, a hand may come up in the same frame as he does: that one hand, and no more.
      expect([...where, 'no jump', most, biggest, biggest <= most + 4 * 4 * 4]).toEqual([...where, 'no jump', most, biggest, true])
      // Up to the smile and after it, he only goes through poses he goes through anyway, one after the other: he lets go of
      // the key or lands, and later starts again from right there.
      const usual = path(plain).join('|')
      const [upTo, after] = [path([before, ...seen.slice(0, first)]), path(seen.slice(last + 1))]
      const isUsual = (poses: string[]): boolean => usual.includes(poses.join('|'))
      const atRest = JSON.stringify(upTo.at(-1))
      expect([...where, isUsual(upTo) || isUsual(upTo.slice(0, -1)), isUsual(after) || isUsual(after.slice(1))]).toEqual([...where, true, true])
      expect([...where, 'same place', JSON.stringify(after[0]) === atRest]).toEqual([...where, 'same place', true])
      expect([...where, after.length >= 4 || act === 'read']).toEqual([...where, true])
    }
  })
}

test('on the big keyboard he lands before he looks up, stays down while he smiles, and takes off again from there', () => {
  const him = actor(calm(begin(doing('command', [], HOPS))))
  const ground = 20
  const top = (parts: readonly Part[]): number => bodyOf(parts)?.[1] ?? 0
  while (top(him.now()) !== ground - 5) him.next()
  him.clickHim()
  const seen = run(him, 90)
  const landed = seen.findIndex(parts => top(parts) === ground)
  const smile = seen.findIndex(parts => isSmiling(parts))
  const leaves = seen.findIndex((parts, i) => i > landed && top(parts) !== ground)
  expect([landed > 3, smile >= landed, smile <= landed + 3, leaves - landed >= SECOND]).toEqual([true, true, true, true])
  const at = seen.slice(landed, leaves).map(parts => bodyOf(parts)?.[0])
  expect([new Set(at).size, Math.abs((bodyOf(seen[leaves] ?? [])?.[0] ?? 0) - (at[0] ?? 0)) <= 2]).toEqual([1, true])
})

for (const id of [0, 1, 2]) {
  test(`clicked at any point of its typing, mini ${id} lets the key up first, never snaps, and types on from there`, () => {
    const its = (parts: readonly Part[]): Part[] => miniParts(parts, 0, 1)
    const make = (): Actor => actor(calm(begin(doing('team', [id], 2))), 1)
    const plain = run(make(), 210).map(its)
    const most = Math.max(...steps(plain))
    // Every frame of a few keystrokes, and of a pause between two bursts of them.
    for (const from of [...frames(12, 12), ...frames(48, 8, 3)]) {
      const team = make()
      team.skip(from)
      const before = its(team.now())
      team.clickMini(id)
      const seen = run(team, 84).map(its)
      const first = seen.findIndex(isMiniSmiling)
      const where = [id, from]
      expect([...where, first >= 0 && first <= CAP + 3]).toEqual([...where, true])
      const all = [before, ...seen]
      // Its body is up, not leaning on a key, all the while.
      expect(seen.slice(first, first + 40).every(parts => parts.some(([, y, w, , color]) => w === 12 && y === 37 && color === CLAY))).toBe(true)
      expect([...where, Math.max(...steps(all)) <= most]).toEqual([...where, true])
      // Its little screen goes through just what it would have shown, only later.
      const screen = (parts: readonly Part[]): Part[] => parts.filter(([x, y]) => x >= 17 && y < 45)
      const [with_, without] = [path(all, screen), path(plain.slice(from - 1), screen)]
      expect([...where, with_.length > 2, with_.findIndex((now, i) => now !== without[i])]).toEqual([...where, true, -1])
    }
  })
}

test('his eyes and a mini\'s come round to whoever clicked a dot at a time, and go back the same way', () => {
  /** Where the left eye goes while it is open, each place once. */
  const eyePath = (seen: readonly Part[][], w: number, h: number): number[] =>
    seen.map(parts => parts.find(part => part[2] === w && part[3] === h && part[4] === INK)?.[0] ?? -1).filter((x, i, all) => x !== all[i - 1])
  for (const act of ['think', 'ponder'] as const) {
    const him = actor(calm(begin(doing(act, [], 2))))
    const from = (bodyOf(him.now())?.[0] ?? 0) + (act === 'think' ? 7 : 6)
    him.clickHim()
    const way = act === 'think' ? [from, from - 1, from - 2] : [from, from - 1]
    expect([act, eyePath(run(him, 60), 2, 4)]).toEqual([act, [...way, -1, ...way.toReversed()]])
  }
  const team = actor(calm(begin(doing('team', [0], 2))), 1)
  team.clickMini(0)
  expect(eyePath(run(team, 52).map(parts => miniParts(parts, 0, 1)), 1, 2)).toEqual([4, 3.5, -1, 3.5, 4])
})

test('a blink in progress is finished, and never holds a click up for long', () => {
  for (const shut of [1, 2]) {
    const him = actor(calm(begin(doing('idle'))))
    him.live.lids.shut = shut
    him.clickHim()
    const seen = run(him, 20)
    const first = seen.findIndex(parts => isSmiling(parts))
    expect([first > 0, first <= shut * 3 + 1]).toEqual([true, true])
  }
})

test('with motion turned down, he and the minis only smile, for a second, right where they are', () => {
  const eyeless = (parts: readonly Part[]): Part[] => parts.filter(([, , , , color]) => color !== INK)
  const scenes: [Live, Scene][] = [[calm(begin(doing('idle'))), 'idle'], [calm(begin(doing('ponder'))), 'ponder'], [calm(begin(doing('command', [], HOPS))), 'command'], [asleep(), 'idle']]
  scenes.forEach(([live, scene]) => {
    const him = actor(live, 0, true)
    him.clickHim()
    const after = him.now()
    const seen = run(him, 70)
    expect([scene, live.scene, seen.every(parts => same(eyeless(parts), eyeless(after)))]).toEqual([scene, scene, true])
    expect([scene, seen.filter(parts => isSmiling(parts, false)).length]).toEqual([scene, SECOND])
    expect(same(seen.at(-1), after)).toBe(true)
  })
  const team = actor(calm(begin(doing('team', [0, 1], 2))), 2, true)
  const before = team.now()
  team.clickMini(1)
  const seen = run(team, 70)
  expect(seen.every(parts => same(eyeless(parts), eyeless(before)))).toBe(true)
  expect([0, 1].map(place => seen.filter(parts => isMiniSmiling(miniParts(parts, place, 2))).length)).toEqual([0, SECOND])
})

test('compacting, he lands and catches his breath before he smiles, sitting on his laptop, and the presses never wait for it', () => {
  for (let from = 90; from < 230; from += 5) {
    const [him, alone] = [actor(calm(begin(doing('compact')))), actor(calm(begin(doing('compact'))))]
    him.skip(from)
    alone.skip(from)
    him.clickHim()
    let smiled = 0
    for (let i = 0; i < 200; i++) {
      const parts = him.next()
      alone.skip(1)
      const p = him.live.press?.p ?? 0
      // Never in the air, nor while it goes flat under him.
      if (isSmiling(parts)) expect([from, i, p, p >= 23 && p <= 45]).toEqual([from, i, p, true])
      smiled += isSmiling(parts) ? 1 : 0
      expect([from, i, JSON.stringify(him.live.press)]).toEqual([from, i, JSON.stringify(alone.live.press)])
    }
    expect([from, smiled >= 15 && smiled <= 31]).toEqual([from, true])
  }
})

test('while he can\'t get through he still smiles at a click, and goes on trying', () => {
  for (const act of ['stuck', 'lost'] as const) {
    for (let computer = 0; computer < COMPUTERS; computer++) {
      const him = actor(calm(begin(doing(act, [], computer))))
      him.skip(100)
      him.clickHim()
      const smiles = run(him, 75).map(parts => isSmiling(parts))
      expect([act, computer, smiles.indexOf(true) >= 0 && smiles.indexOf(true) <= CAP + 6, smiles.at(-1), him.live.scene]).toEqual([act, computer, true, false, act])
    }
  }
})

test('out of usage he smiles over his cocoa, and woken he waves with his nightcap on, then has his cocoa again', () => {
  const has = (parts: readonly Part[]): boolean => parts.some(([, , w, , color]) => w === 22 && color === BLUE)
  const him = actor(calm(begin(doing('spent'))))
  // At every point of a sip and a nod.
  for (let i = 0; i < 24; i++) {
    him.skip(17)
    him.clickHim()
    const seen = run(him, 45)
    expect([i, seen.some(parts => isSmiling(parts)), seen.every(has), Math.min(...seen.map(armOf)) >= 34]).toEqual([i, true, true, true])
  }
  const snoring = actor(calm(begin(doing('spent'))))
  while (snoring.live.scene !== 'sleep') snoring.skip(3)
  snoring.skip(60)
  expect(has(snoring.now())).toBe(true)
  snoring.clickHim()
  const seen = run(snoring, 120)
  expect([seen.every(has), Math.min(...seen.map(armOf)) <= 29, snoring.live.scene, snoring.live.cocoa]).toEqual([true, true, 'spent', 1])
})

test('with everyone waving at once it all stays inside its space and small enough to draw', () => {
  for (let computer = 0; computer < COMPUTERS; computer++) {
    for (const act of WORK) {
      const crowd = actor(calm(begin(doing(act, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], computer))), MOST_HELPERS)
      run(crowd, 30)
      crowd.clickHim()
      ;[0, 1, 2, 3, 4].forEach(crowd.clickMini)
      const seen = run(crowd, 80)
      expect(seen.some(parts => [0, 1, 2, 3, 4].every(place => isMiniSmiling(miniParts(parts, place, MOST_HELPERS))))).toBe(true)
      expect(seen.every(parts => isInside(parts, WIDTH + MOST_HELPERS * HELPER_WIDTH))).toBe(true)
      expect(Math.max(...seen.map(parts => parts.length)) < 590).toBe(true)
    }
  }
})

// ---- Real presses on a mounted drawing ----

const beside = (floatColumns: number) =>
  ({
    plugin: 'busy-clawd',
    component: 'BesidePrompt',
    requestId: 'site:beside-prompt',
    props: { maxColumns: 12, floatRows: 14, floatColumns, isWorking: false, view: {} },
    surface: 'desktop',
  }) as const
/** Stands in for the rest of the engine, and counts every message that reaches the hooks module. */
const engine = (on: On): { posts: number; clock: ReturnType<typeof mock.clock> } => {
  const seen = { posts: 0, clock: mock.clock(on, { now: 1_000_000 }) }
  on('agent.list', () => ({ value: [] }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('ui.message', (_, e, next) => {
    seen.posts += 1
    return next(e)
  })

  return seen
}
type Found = { props: Record<string, unknown> }
const partsOf = (boxes: readonly Found[]): Part[] =>
  boxes
    .filter(({ props }) => typeof props.backgroundColor === 'string')
    .map(({ props }) => {
      const round = (n: unknown, per: number): number => Math.round(Number(n) * per * 2) / 2
      return [round(props.left, PER_COLUMN), round(props.top, PER_ROW), round(props.width, PER_COLUMN), round(props.height, PER_ROW), String(props.backgroundColor)]
    })
/** A drawn part's middle, as the app reports a press there. */
const onto = ([x, y, w, h]: Part, button?: ClientPointerEvent['button']): ClientPointerEvent => down(x + w / 2, y + h / 2, button)

test('a real press on him gets a smile, and the right button, hovering, letting go or empty space gets nothing', async ($, on) => {
  const engineSeen = engine(on)
  // He turns up first, once in a session.
  const first = await $.ui.mount(beside(80))
  await engineSeen.clock.advance(2_500)
  await first.unmount()
  // With room for minis but none there, and in a window with no room for any.
  for (const [floatColumns, room] of [[150, MOST_HELPERS], [80, 0]] as const) {
    const ui = await $.ui.mount(beside(floatColumns))
    const drawn = async (): Promise<Part[]> => partsOf(await ui.findAll({ type: 'Box', in: 'clawd-0' }))
    const smilesAfter = async (event: ClientPointerEvent): Promise<boolean> => {
      await ui.pointer(event)
      let has = false
      // Long enough for any blink to finish, and all of them together short of his first idle, four seconds in.
      for (let i = 0; i < 3; i++) {
        await ui.advance(100)
        has ||= isSmiling(await drawn())
      }
      return has
    }
    await ui.advance(100)
    const body = bodyOf(await drawn())
    if (body === undefined) throw new Error('he is not there')
    expect([floatColumns, body[0]]).toEqual([floatColumns, room * HELPER_WIDTH + 24])
    for (const button of ['right', 'middle'] as const) expect(await smilesAfter(onto(body, button))).toBe(false)
    for (const type of ['move', 'up', 'enter', 'leave'] as const) expect(await smilesAfter({ ...onto(body), type })).toBe(false)
    // Just past his arm, over his head, between his feet, and where the minis would be.
    const left = room * HELPER_WIDTH
    for (const [x, y] of [[left + 53, 37], [left + 36, 20], [left + 29, 47], [left / 2 + 1, 40]] as const) expect([x, y, await smilesAfter(down(x, y))]).toEqual([x, y, false])
    expect(await smilesAfter(onto(body))).toBe(true)
    await ui.unmount()
  }
  expect(engineSeen.posts).toBe(0)
})

test('a press is felt without the fraction of a cell too', async ($, on) => {
  const { clock } = engine(on)
  // He turns up first, once in a session.
  const first = await $.ui.mount(beside(80))
  await clock.advance(2_500)
  await first.unmount()
  const ui = await $.ui.mount(beside(80))
  await ui.advance(100)
  await ui.pointer({ type: 'down', x: 6, y: 3, button: 'left' })
  await ui.advance(200)
  expect(isSmiling(partsOf(await ui.findAll({ type: 'Box', in: 'clawd-0' })))).toBe(true)
  await ui.unmount()
})

test('a real press on any of several minis makes that one wave and no other, and a press on his computer is for him', async ($, on) => {
  engine(on)
  const ui = await $.ui.mount(beside(150))
  const room = MOST_HELPERS
  const drawn = async (): Promise<Part[]> => partsOf(await ui.findAll({ type: 'Box', in: 'clawd-0' }))
  const watch = async (): Promise<{ who: number[]; isHis: boolean }> => {
    const who = new Set<number>()
    let isHis = false
    for (let i = 0; i < 26; i++) {
      await ui.advance(100)
      const parts = await drawn()
      for (let place = 0; place < room; place++) if (isMiniSmiling(miniParts(parts, place, room))) who.add(place)
      isHis ||= isSmiling(parts.filter(([x]) => x >= room * HELPER_WIDTH && x < room * HELPER_WIDTH + SCREENS_FROM))
    }
    return { who: [...who], isHis }
  }
  await $.turn.start({ text: 'hi', turnId: 't1' })
  for (const id of ['a', 'b', 'c']) await $.turn.start({ text: '', turnId: id, agentId: id })
  for (let i = 0; i < 40; i++) await ui.advance(100)

  for (const place of [0, 1, 2]) {
    const left = (room - 1 - place) * HELPER_WIDTH
    const its = (await drawn()).filter(([x]) => x >= left && x < left + HELPER_WIDTH)
    const body = its.find(([, , w, , color]) => w === 12 && color === CLAY)
    const laptop = its.find(([, , w, h]) => w === 16 && h === 13)
    if (body === undefined || laptop === undefined) throw new Error(`no mini at ${place}`)
    for (const part of [body, laptop]) {
      await ui.pointer(onto(part))
      expect([place, await watch()]).toEqual([place, { who: [place], isHis: false }])
    }
    await ui.pointer(onto(body, 'right'))
    // Above its hat, and in the places nobody has taken.
    await ui.pointer(down(left + 7, 20))
    await ui.pointer(down(HELPER_WIDTH / 2, 40))
    expect([place, await watch()]).toEqual([place, { who: [], isHis: false }])
  }
  // His own screen, right at the picture's other end.
  await ui.pointer(down(room * HELPER_WIDTH + 12 + 60, 20))
  expect(await watch()).toEqual({ who: [], isHis: true })
  await ui.unmount()
})
