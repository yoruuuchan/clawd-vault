import type { On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'
import { paced, test } from './patient'
import type { Engine, FoundElement } from 'claude-code/testing'

import type { Spent } from '../types'

// Out of usage for real: drawn on the message box, while someone is at his wardrobe and ticks what he does then.

const HOUR = 3_600_000
const NOW = 1_000_000
const SURFACES = ['desktop', 'terminal'] as const
type Surface = (typeof SURFACES)[number]
const spot = (surface: Surface) =>
  ({
    plugin: 'busy-clawd',
    component: 'BesidePrompt',
    requestId: 'site:beside-prompt',
    props: surface === 'desktop' ? { maxColumns: 12, floatRows: 14, floatColumns: 150, isWorking: false, view: {} } : { maxColumns: 50, floatRows: 8, floatColumns: 40, isWorking: false, view: {} },
    surface,
  }) as const
const wardrobe = (surface: Surface) =>
  ({ plugin: 'busy-clawd', component: 'Pane', requestId: 'wardrobe', props: { title: 'Clawd’s wardrobe', isFocused: true, bodyColumns: surface === 'terminal' ? 38 : 67, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} }, surface }) as const

const engine = (on: On, kept: Map<string, unknown>): ReturnType<typeof mock.clock> => {
  const clock = mock.clock(on, { now: NOW })
  mock.env(on, { TERM: 'xterm-ghostty' })
  on('agent.list', () => ({ value: [] }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('tool.call', () => ({ result: {} }) as never)
  on('classic.StopFailure', () => ({}))
  on('session.usage', () => ({ value: { startedAt: 0, context: {}, rateLimits: [{ kind: 'five_hour', percentUsed: 100, resetsAt: new Date(NOW + 2 * HOUR).toISOString() }] } }) as never)
  on('store.get', (_, e) => ({ value: kept.get(e.key), ...(e.isVersioned === true && { version: 1 }) }) as never)
  on('store.set', (_, e) => {
    kept.set(e.key, e.value)
    return { value: undefined, ...(e.ifVersion !== undefined && { value: { isSet: true, version: 1 } }) } as never
  })

  return clock
}
type Mounted = { advance: (ms: number) => Promise<unknown>; findAll: (query: { type: 'Box' | 'Text'; in: string }) => Promise<readonly { text: string; props: Record<string, unknown> }[]>; find: (query: { type: 'Client' }) => Promise<{ props: Record<string, unknown> } | undefined> }
const look = async (ui: Mounted): Promise<string> => JSON.stringify([...(await ui.findAll({ type: 'Box', in: 'clawd-0' })), ...(await ui.findAll({ type: 'Text', in: 'clawd-0' }))].map(({ text, props }) => [text, props]))
const film = async (ui: Mounted, frames: number): Promise<Set<string>> => {
  const seen = new Set<string>()
  for (let i = 0; i < frames; i++) {
    await ui.advance(33)
    seen.add(await look(ui))
  }
  return seen
}
const toldOf = async (ui: Mounted): Promise<{ act?: string; spent?: Spent }> => ((await ui.find({ type: 'Client' }))?.props.props ?? {}) as { act?: string; spent?: Spent }
/** What there is to see him at, by something that only that has: the wood of the bar, the blue of his nightcap, or his page. */
const seenAt = (picture: string): string => (picture.includes('#8f5d3b') ? 'bar' : picture.includes('#6aabf1') ? 'nightcap' : 'slump')
/** Turned up already, at work, and then turned away for want of usage. */
const runsOut = async ($: Engine, clock: { advance: (ms: number) => Promise<unknown> }, surface: Surface): Promise<void> => {
  await $.session.start({ cwd: '/', surface, isInteractive: true })
  const first = await $.ui.mount(spot(surface))
  await clock.advance(3000)
  await first.unmount()
  await $.turn.start({ text: 'hi', turnId: 't1' })
  await $.tool.call({ tool: 'Bash', command: 'x' } as never)
  await $.classic.StopFailure({ error: 'rate_limit' } as Parameters<typeof $.classic.StopFailure>[0])
  await $.turn.complete({ turnId: 't1', answer: '', durationMs: 1, reason: 'error', isAborted: false } as Parameters<typeof $.turn.complete>[0])
}

for (const surface of SURFACES) {
  test(`ticked, unticked and "only this one" while he is out of usage, he is at it a moment later (${surface})`, async ($, on) => {
    const kept = new Map<string, unknown>()
    const clock = engine(on, kept)
    await runsOut($, clock, surface)
    const him = paced(await $.ui.mount(spot(surface)))
    const ui = await $.ui.mount(wardrobe(surface))
    await ui.press({ key: 'side-animations' })
    await ui.press({ key: 'kind-spent' })
    const labels = async (): Promise<string[]> => (await ui.findAll({ type: 'Button' })).filter(({ key }) => key?.startsWith('tick-') === true && key.endsWith('-spent')).map(({ props }: FoundElement) => String(props.label))
    const ticked = async (): Promise<boolean[]> => (await labels()).map(label => label.startsWith('[x]') || label.endsWith(', ticked'))
    const at = async (how: string): Promise<void> => {
      // Off what he is at, over to the other, and settled there. His hooks and his drawing each have a clock here.
      await clock.advance(50)
      await him.advance(6000)
      const { act, spent } = await toldOf(him)
      expect([surface, act, spent?.how, seenAt(await look(him))]).toEqual([surface, 'spent', how, how])
    }
    // The bar is there, but not ticked, as it comes. In a terminal it says that he only goes there in the app.
    expect([(await labels()).map(label => label.replace(/^\[.\] |, ticked$/g, '')), await ticked()]).toEqual([['Asleep on his keyboard', 'Nightcap and cocoa', surface === 'terminal' ? 'At the bar (in the app)' : 'At the bar'], [true, true, false]])
    const how = (await toldOf(him)).spent?.how ?? ''
    await at(how)
    const other = how === 'slump' ? 'nightcap' : 'slump'
    await ui.press({ key: `tick-${how}-spent` })
    await at(other)
    // The last one can't be unticked, and one that is ticked besides doesn't call him away.
    await ui.press({ key: `tick-${other}-spent` })
    await ui.press({ key: 'tick-bar-spent' })
    await at(other)
    // In a terminal nobody could make out who is at the bar, so there he sleeps instead.
    for (const only of ['bar', 'nightcap', 'slump', 'bar']) {
      await ui.press({ key: `only-${only}-spent` })
      expect(await ticked()).toEqual(['slump', 'nightcap', 'bar'].map(id => id === only))
      await at(only === 'bar' && surface === 'terminal' ? 'slump' : only)
    }
    await ui.press({ key: 'all-spent' })
    expect([await ticked(), kept.get('choices')]).toEqual([[true, true, false], {}])
    await clock.advance(50)
    await him.advance(6000)
    expect((await toldOf(him)).spent?.how === 'bar').toBe(false)
    await ui.unmount()
    await him.unmount()
  })

  test(`with less motion he holds still in all of them, and told to move always he goes on from there (${surface})`, async ($, on) => {
    const kept = new Map<string, unknown>()
    const clock = engine(on, kept)
    await runsOut($, clock, surface)
    const him = paced(await $.ui.mount(spot(surface)))
    await him.setMotionReduced(true)
    const ui = await $.ui.mount(wardrobe(surface))
    await ui.press({ key: 'side-animations' })
    await ui.press({ key: 'kind-spent' })
    for (const only of surface === 'desktop' ? ['slump', 'nightcap', 'bar'] : ['slump', 'nightcap']) {
      await ui.press({ key: `only-${only}-spent` })
      await clock.advance(50)
      await him.advance(1000)
      const still = await film(him, 90)
      expect([surface, only, still.size, seenAt([...still][0] ?? '')]).toEqual([surface, only, 1, only])
      await ui.press({ key: 'movement-always' })
      // He types, sips or breathes, or the two at the bar have their round.
      expect([surface, only, (await film(him, surface === 'desktop' ? 700 : 300)).size > 3]).toEqual([surface, only, true])
      expect((await toldOf(him)).spent?.how).toBe(only)
      await ui.press({ key: 'movement-system' })
      await film(him, 4)
      expect([surface, only, (await film(him, 60)).size]).toEqual([surface, only, 1])
    }
    await ui.unmount()
    await him.unmount()
  })
}
