import type { EngineInterface, On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import type { Doing } from '../types'
import { ARRIVALS } from './arrivals'
import { begin, betweenOf, dropOf, goOnMoving, idleOf, move, stillOf, tick, timeOf } from './motion'
import type { Live } from './motion'
import { keepMovement, movementFrom, movementNow } from './movement'
import { paced, test } from './patient'
import { CLAY, INK } from './pixels'
import { register } from './register'
import { frame } from './scenes'

// Whether he moves although less motion was asked for: nobody gets that without picking it, and it counts at once.

const spots = {
  desktop: { plugin: 'busy-clawd', component: 'BesidePrompt', requestId: 'site:beside-prompt', props: { maxColumns: 12, floatRows: 14, floatColumns: 150, isWorking: false, view: {} }, surface: 'desktop' },
  terminal: { plugin: 'busy-clawd', component: 'BesidePrompt', requestId: 'site:beside-prompt', props: { maxColumns: 50, floatRows: 8, floatColumns: 40, isWorking: false, view: {} }, surface: 'terminal' },
} as const
type Surface = keyof typeof spots
const SURFACES = ['desktop', 'terminal'] as const
const wardrobe = (surface: Surface | 'vscode') =>
  ({
    plugin: 'busy-clawd',
    component: 'Pane',
    requestId: 'wardrobe',
    props: { title: 'Clawd’s wardrobe', isFocused: true, bodyColumns: surface === 'terminal' ? 38 : 67, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
    surface,
  }) as const

/** Stands in for Claude Code, with a store that can be out of order, whose `kept` another session writes in as well. */
const engine = (on: On, kept = new Map<string, unknown>()): { kept: Map<string, unknown>; is: { broken: boolean }; clock: ReturnType<typeof mock.clock> } => {
  const is = { broken: false }
  const clock = mock.clock(on, { now: 1_000_000 })
  mock.env(on, { TERM: 'xterm-ghostty' })
  on('agent.list', () => ({ value: [] }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('store.get', (_, e) => {
    if (is.broken) throw new Error('its lock was never free')
    return { value: kept.get(e.key) }
  })
  on('store.set', (_, e) => {
    if (is.broken) throw new Error('its lock was never free')
    kept.set(e.key, e.value)
    return { value: undefined }
  })

  return { kept, is, clock }
}
const start = ($: Engine, surface: Surface) => $.session.start({ cwd: '/', surface, isInteractive: true })

type Mounted = { advance: (ms: number) => Promise<unknown>; findAll: (query: { type: 'Box' | 'Text'; in: string }) => Promise<readonly { text: string; props: Record<string, unknown> }[]>; find: (query: { type: 'Client' }) => Promise<{ props: Record<string, unknown> } | undefined> }
/** All that is drawn of him. */
const look = async (ui: Mounted): Promise<string> => JSON.stringify([...(await ui.findAll({ type: 'Box', in: 'clawd-0' })), ...(await ui.findAll({ type: 'Text', in: 'clawd-0' }))].map(({ text, props }) => [text, props]))
/** The same without his eyes, which he may well be blinking with just then. */
const stance = (picture: string): string => (JSON.parse(picture) as [string, Record<string, unknown>][]).filter(([, { color, backgroundColor }]) => (color ?? backgroundColor) === CLAY && backgroundColor !== INK).map(one => JSON.stringify(one)).join()
/** Every picture of him in so many frames. */
const film = async (ui: Mounted, frames: number): Promise<string[]> => {
  const seen: string[] = []
  for (let i = 0; i < frames; i++) {
    await ui.advance(33)
    seen.push(await look(ui))
  }
  return seen
}
const many = (pictures: readonly string[]): number => new Set(pictures).size
const toldOf = async (ui: Mounted): Promise<Record<string, unknown>> => (await ui.find({ type: 'Client' }))?.props.props as Record<string, unknown>
/** Has him turn up, so that from then on he is simply there. */
const settle = async ($: Engine, clock: { advance: (ms: number) => Promise<unknown> }, surface: Surface): Promise<void> => {
  await start($, surface)
  const ui = await $.ui.mount(spots[surface])
  await clock.advance(3000)
  await ui.unmount()
}

for (const surface of SURFACES) {
  test(`unless it is picked he holds still when less motion is asked for, and is told nothing new (${surface})`, async ($, on) => {
    const { clock } = engine(on)
    await settle($, clock, surface)
    const ui = await $.ui.mount(spots[surface])
    await ui.setMotionReduced(true)
    await ui.advance(200)
    expect('moves' in (await toldOf(ui))).toBe(false)
    // Long enough for him to find something to do.
    expect(many(await film(ui, 200))).toBe(1)
    await $.turn.start({ text: 'hi', turnId: 't1' })
    await ui.advance(200)
    expect(many(await film(ui, 60))).toBe(1)
    await ui.unmount()
  })

  test(`picked in his wardrobe he moves at once, and holds still again at once, on the spot (${surface})`, async ($, on) => {
    const { kept, clock } = engine(on)
    await settle($, clock, surface)
    const him = paced(await $.ui.mount(spots[surface]))
    await him.setMotionReduced(true)
    await him.advance(1000)
    const ui = await $.ui.mount(wardrobe(surface))
    await ui.press({ key: 'side-animations' })
    const chosen = async (): Promise<string[]> => (await ui.findAll({ type: 'Button' })).filter(({ key, props }) => key?.startsWith('movement-') === true && /chosen|\(on\)/.test(String(props.label))).map(({ key }) => key ?? '')
    const standing = await look(him)
    expect(await chosen()).toEqual(['movement-system'])

    await ui.press({ key: 'movement-always' })
    expect([await chosen(), kept.get('movement')]).toEqual([['movement-always'], 'always'])
    // He goes on from where he stands: he doesn't turn up again.
    const first = await film(him, 3)
    expect([(await toldOf(him)).arrives, stance(standing) !== '', first.every(one => stance(one) === stance(standing))]).toEqual([undefined, true, true])
    // Blinks, and something to pass the time with.
    expect(many(await film(him, 300)) > 3).toBe(true)

    // At his desk he types, and stops within a tenth of a second.
    await $.turn.start({ text: 'hi', turnId: 't1' })
    for (const id of ['a', 'b']) await $.turn.start({ text: '', turnId: id, agentId: id })
    await him.advance(3000)
    expect(many(await film(him, 60)) > 3).toBe(true)
    await ui.press({ key: 'movement-system' })
    expect([await chosen(), kept.get('movement')]).toEqual([['movement-system'], 'system'])
    await film(him, 4)
    expect(many(await film(him, 90))).toBe(1)
    await ui.press({ key: 'movement-always' })
    await film(him, 4)
    expect(many(await film(him, 60)) > 3).toBe(true)
    await ui.unmount()
    await him.unmount()
  })

  test(`with it kept from before he turns up as he does for everyone, also if he is drawn before anything was looked up (${surface})`, async ($, on) => {
    engine(on, new Map<string, unknown>([['movement', 'always'], ['arrival', 2]]))
    // Not even his session has started yet.
    const him = paced(await $.ui.mount(spots[surface]))
    await him.setMotionReduced(true)
    const { arrives, moves } = await toldOf(him)
    expect([typeof arrives, moves]).toEqual(['number', true])
    const lasts = ARRIVALS[Number(arrives)]?.lasts ?? 0
    expect(many(await film(him, lasts)) > 5).toBe(true)
    await him.unmount()
  })
}

test('while motion is welcome it makes no difference to him', async ($, on) => {
  const { clock } = engine(on)
  await settle($, clock, 'desktop')
  const him = paced(await $.ui.mount(spots.desktop))
  const ui = await $.ui.mount(wardrobe('desktop'))
  await ui.press({ key: 'side-animations' })
  await $.turn.start({ text: 'hi', turnId: 't1' })
  await him.advance(2000)
  for (const key of ['movement-always', 'movement-system']) {
    const before = await look(him)
    await ui.press({ key })
    // Nothing is drawn for it, and he is at it all along.
    expect(await look(him)).toBe(before)
    // A thought takes its time.
    expect(many(await film(him, 150)) > 3).toBe(true)
  }
  await ui.unmount()
  await him.unmount()
})

test('another session has it from its next message, and one that picks something itself keeps that', async ($, on) => {
  const { kept, clock } = engine(on)
  await settle($, clock, 'desktop')
  const him = paced(await $.ui.mount(spots.desktop))
  const moves = async (): Promise<unknown> => (await toldOf(him)).moves
  // Picked in the other one, which writes in the same store.
  kept.set('movement', 'always')
  await him.advance(500)
  expect(await moves()).toBe(undefined)
  await $.turn.start({ text: 'hi', turnId: 't1' })
  await him.advance(100)
  expect(await moves()).toBe(true)
  const ui = await $.ui.mount(wardrobe('desktop'))
  await ui.press({ key: 'side-animations' })
  await ui.press({ key: 'movement-system' })
  expect([await moves(), kept.get('movement')]).toEqual([undefined, 'system'])
  await $.turn.start({ text: 'again', turnId: 't2' })
  await him.advance(100)
  expect(await moves()).toBe(undefined)
  await ui.unmount()
  await him.unmount()
})

test('with a store that is out of order he follows the system, what is picked counts here, and it is put away once it can be', async ($, on) => {
  const { kept, is, clock } = engine(on)
  is.broken = true
  await settle($, clock, 'desktop')
  const him = paced(await $.ui.mount(spots.desktop))
  const moves = async (): Promise<unknown> => (await toldOf(him)).moves
  await him.setMotionReduced(true)
  await him.advance(500)
  expect([await moves(), many(await film(him, 60))]).toEqual([undefined, 1])
  const ui = await $.ui.mount(wardrobe('desktop'))
  await ui.press({ key: 'side-animations' })
  // Back and forth as well: each of them is heard.
  for (const [key, is] of [['always', true], ['system', undefined], ['always', true]] as const) {
    await ui.press({ key: `movement-${key}` })
    await him.advance(100)
    expect([key, await moves(), kept.has('movement')]).toEqual([key, is, false])
  }
  await $.turn.start({ text: 'hi', turnId: 't1' })
  await him.advance(100)
  expect([await moves(), kept.has('movement')]).toEqual([true, false])
  is.broken = false
  await $.turn.start({ text: 'again', turnId: 't2' })
  await him.advance(100)
  expect([await moves(), kept.get('movement')]).toEqual([true, 'always'])
  await ui.unmount()
  await him.unmount()
})

test('whatever nonsense is kept, he follows the system', async ($, on) => {
  const nonsense = [undefined, null, true, 1, '', 'ALWAYS', 'Always', 'never', ['always'], { is: 'always' }, NaN]
  for (const kept of nonsense) expect(movementFrom(kept)).toBe('system')
  expect([movementFrom('always'), movementFrom('system')]).toEqual(['always', 'system'])
  const { kept, clock } = engine(on, new Map<string, unknown>([['movement', { is: 'always' }]]))
  await settle($, clock, 'desktop')
  const him = paced(await $.ui.mount(spots.desktop))
  for (const [i, one] of nonsense.entries()) {
    kept.set('movement', one)
    await $.turn.start({ text: 'hi', turnId: `t${i}` })
    await him.advance(50)
    expect([one, (await toldOf(him)).moves]).toEqual([one, undefined])
  }
  await him.unmount()
})

test('it is in the lists as well, each choice with a name of its own, and the window still fits when it is narrow', async ($, on) => {
  engine(on)
  for (const surface of ['terminal', 'vscode'] as const) {
    const ui = await $.ui.mount(wardrobe(surface))
    await ui.press({ key: 'side-animations' })
    const labels = async (): Promise<unknown[]> => (await ui.findAll({ type: 'Button' })).filter(({ key }) => key?.startsWith('movement-')).map(({ props }) => props.label)
    expect([surface, await labels()]).toEqual([surface, ['Follow the system (on)', 'Always']])
    await ui.press({ key: 'movement-always' })
    expect([surface, await labels()]).toEqual([surface, ['Follow the system', 'Always (on)']])
    await ui.press({ key: 'movement-system' })
    await ui.unmount()
  }
  for (const [bodyColumns, says] of [[67, true], [39, false], [20, false]] as const) {
    const pane = wardrobe('desktop')
    const ui = await $.ui.mount({ ...pane, props: { ...pane.props, bodyColumns } })
    const labels = (await ui.findAll({ type: 'Button' })).filter(({ key }) => key?.startsWith('movement-')).map(({ props }) => props.label)
    expect(labels).toEqual(['Movement: Follow the system, chosen', 'Movement: Always'])
    // What it means is said where that takes one line.
    expect([bodyColumns, (await ui.findAll({ type: 'Text' })).some(({ text }) => text.startsWith('Always: even if'))]).toEqual([bodyColumns, says])
    // Whatever doesn't fit beside the rest goes on the next line.
    const rows = (await ui.findAll({ type: 'Box' })).filter(({ props, text }) => props.columnGap === 1.5 && text.startsWith('Movement'))
    expect(rows.map(({ props }) => props.flexWrap)).toEqual(['wrap'])
    await ui.unmount()
  }
})

/** One frame of him, the `i`th since something began, as `clawd.tsx` has it: where his body is. */
const bodyAt = (live: Live, i: number, isStill: boolean): readonly [number, number] => {
  if (i % 3 === 0) tick(live, !isStill)
  move(live, 0, isStill)
  const parts = frame(live.scene, isStill ? 18 : timeOf(live), live.computer, live.shown, { helpers: [], room: 0 }, dropOf(live), isStill ? undefined : idleOf(live), false, isStill ? stillOf(live) : betweenOf(live))
  const [x = 0, y = 0] = parts.findLast(([, , w, , color]) => w === 24 && color === CLAY) ?? []

  return [x, y]
}
test('told to move he starts from where he stands, whatever he would have been at by then', () => {
  const at = (act: Doing['act'], computer: number): Doing => ({ act, task: 'code', computer, helpers: [], born: 0 })
  for (const act of ['code', 'reply', 'think', 'stuck', 'idle'] as const) {
    // On the big keyboard, where he hops from key to key, and at a desk.
    for (const computer of [1, 2]) {
      for (let held = 30; held < 130; held += 7) {
        const live = begin(at(act, computer))
        let before = bodyAt(live, 0, true)
        for (let i = 1; i < held; i++) before = bodyAt(live, i, true)
        goOnMoving(live)
        // Up to one step of a hop in every frame.
        for (let i = held; i < held + 40; i++) {
          const [x, y] = bodyAt(live, i, false)
          expect([act, computer, held, i, Math.abs(x - before[0]) <= 2, Math.abs(y - before[1]) <= 4]).toEqual([act, computer, held, i, true, true])
          before = [x, y]
        }
      }
    }
  }
  // An idle that was cut short isn't gone on with halfway.
  const live = begin(at('idle', 0))
  live.idle = { which: 0, t: 12, free: 0 }
  goOnMoving(live)
  expect(live.idle).toBe(undefined)
})

test('a slow store undoes nothing that was picked meanwhile, and another conversation forgets nothing that it could not be told', async () => {
  const held = new Map<string, { value: unknown; version: number }>()
  const answers: (() => void)[] = []
  const hooks = new Map<string, ($: EngineInterface, e: object, next: () => unknown) => unknown>()
  register(((event: string, ...rest: unknown[]) => void hooks.set(event, rest.at(-1) as never)) as unknown as On, {} as never)
  const $ = {
    state: {
      get: async ({ key }: { key: string }) => held.get(key) ?? { value: undefined, version: 0 },
      set: async ({ key }: { key: string }, value: unknown) => {
        const version = (held.get(key)?.version ?? 0) + 1
        held.set(key, { value, version })
        return { isSet: true, version }
      },
    },
    clock: { now: async () => 1_000_000, after: () => ({ cancel: () => undefined }) },
    agent: { list: async () => [] },
    store: {
      get: (key: string) => new Promise(answer => answers.push(() => answer(key === 'movement' ? 'system' : undefined))),
      set: () => Promise.reject(new Error('its lock was never free')),
    },
  } as unknown as EngineInterface
  const rest = async (): Promise<void> => {
    for (let i = 0; i < 200; i++) await Promise.resolve()
  }
  void hooks.get('turn.start')?.($, { turnId: 't', text: '' }, () => ({}))
  await rest()
  await keepMovement($, 'always')
  answers.splice(0).forEach(answer => answer())
  await rest()
  expect([held.get('movement')?.value, await movementNow($)]).toEqual(['always', 'always'])
  void hooks.get('session.load')?.($, { door: 'clear' }, () => (held.clear(), { id: 'new' }))
  await rest()
  // Nor does he wait there for a store that has yet to answer.
  expect([held.get('movement'), await movementNow($)]).toEqual([undefined, 'always'])
})
