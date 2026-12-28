import type { On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { columnsFor, ROWS } from './cells'
import { classicFrom } from './classic'
import { paced, test } from './patient'
import { CLAY } from './pixels'
import { roomInClassic } from './terminal'

// A terminal's classic layout: he only comes there if that was picked, only while Claude works, and leaves nothing behind.

const band = ({ bodyColumns = 95, maxRows = 30, hasSurvey = false, isFullscreen = false } = {}) =>
  ({
    plugin: 'busy-clawd',
    component: 'AbovePrompt',
    requestId: 'site:above-prompt',
    props: { hasSurvey, isCollapsed: false, isWorking: false, maxRows, bodyColumns, scroll: { offset: 0, bodyRows: maxRows }, view: {} },
    surface: 'terminal',
    viewport: { columns: bodyColumns + 5, rows: maxRows, isFullscreen },
  }) as const
const beside = { plugin: 'busy-clawd', component: 'BesidePrompt', requestId: 'site:beside-prompt', props: { maxColumns: 50, floatRows: 8, floatColumns: 40, isWorking: false, view: {} }, surface: 'terminal' } as const
const START = { cwd: '/', surface: 'terminal', isInteractive: true } as const

/** Stands in for Claude Code, with a store that can be out of order. */
const engine = (on: On, kept = new Map<string, unknown>(), variables: Record<string, string> = { TERM: 'xterm-ghostty' }) => {
  const is = { broken: false }
  const opened: unknown[] = []
  const clock = mock.clock(on, { now: 1_000_000 })
  mock.env(on, variables)
  on('agent.list', () => ({ value: [] }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.compact', () => ({ skip: 'nothing to do' }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('ui.open', (_, e) => {
    opened.push(e)
    return { value: { isPlaced: true } }
  })
  on('store.get', (_, e) => {
    if (is.broken) throw new Error('its lock was never free')
    return { value: kept.get(e.key) }
  })
  on('store.set', (_, e) => {
    if (is.broken) throw new Error('its lock was never free')
    kept.set(e.key, e.value)
    return { value: undefined }
  })

  return { kept, is, opened, clock }
}
const ON = () => new Map<string, unknown>([['classic', 'on']])
const type = async ($: Engine, args: string, isFullscreen = false): Promise<string | undefined> =>
  (await $.command.run({ command: 'clawd', args, origin: { kind: 'composer' }, presentation: { isFullscreen, columns: 120 } })).text
const begin = ($: Engine, turnId = 't1') => $.turn.start({ text: 'hi', turnId })
const over = ($: Engine, reason: 'answer' | 'aborted' = 'answer', turnId = 't1') => $.turn.complete({ turnId, answer: 'x', durationMs: 1, isAborted: reason === 'aborted', reason })

type Mounted = { find: (query: { type: 'Client' }) => Promise<{ props: Record<string, unknown> } | undefined>; findAll: (query: { type: 'Text'; in: string }) => Promise<readonly { text: string; props: Record<string, unknown> }[]>; advance: (ms: number) => Promise<unknown> }
const isThere = async (ui: Mounted): Promise<boolean> => (await ui.find({ type: 'Client' })) !== undefined
const picture = async (ui: Mounted): Promise<string> => JSON.stringify((await ui.findAll({ type: 'Text', in: 'clawd-0' })).map(({ text, props }) => [text, props]))
/** How many of his characters there are. */
const muchOf = async (ui: Mounted): Promise<number> => (await ui.findAll({ type: 'Text', in: 'clawd-0' })).reduce((sum, { text }) => sum + [...text].filter(one => one !== ' ').length, 0)
/** The row his top is in, counted from the top, or one past the last if there is nothing of him. */
const topOf = async (ui: Mounted): Promise<number> => {
  const at = [...(await ui.findAll({ type: 'Text', in: 'clawd-0' })).map(({ text }) => text).join('')].findIndex(one => one !== ' ')
  return at === -1 ? ROWS : Math.floor(at / columnsFor(5))
}
/** Time goes by for him and for Claude Code alike. */
const pass = async (ui: Mounted, clock: { advance: (ms: number) => Promise<unknown> }, ms: number): Promise<void> => {
  for (let i = 0; i < ms; i += 50) {
    await ui.advance(50)
    await clock.advance(50)
  }
}

test('nobody has him there without picking it, whatever is in the store', async ($, on) => {
  expect(['on', 'off', undefined, null, true, 1, 'yes', {}].map(classicFrom)).toEqual(['on', ...Array(7).fill('off')])
  const { clock } = engine(on)
  await $.session.start(START)
  const ui = await $.ui.mount(band())
  expect(await ui.keepsBeneath()).toBe(true)
  await begin($)
  await pass(ui, clock, 500)
  expect([await isThere(ui), await ui.keepsBeneath()]).toEqual([false, true])
  await ui.unmount()
})

test('picked, he is there while Claude works and at no other time, at the right end', async ($, on) => {
  const { clock } = engine(on, ON())
  await $.session.start(START)
  const ui = await $.ui.mount(band())
  await pass(ui, clock, 500)
  expect([await isThere(ui), await ui.keepsBeneath()]).toEqual([false, true])
  await begin($)
  await pass(ui, clock, 600)
  expect((await ui.find({ type: 'Client' }))?.props).toMatchObject({ width: columnsFor(5), height: ROWS })
  // Within what is his, so that he is clear of what Claude Code draws at the end.
  expect((await ui.findAll({ type: 'Box' })).some(({ props }) => props.width === 95 && props.justifyContent === 'flex-end')).toBe(true)
  expect((await picture(ui)).includes(CLAY)).toBe(true)
  await over($)
  await pass(ui, clock, 600)
  expect([await isThere(ui), await ui.keepsBeneath()]).toEqual([false, true])
  // And again.
  await begin($, 't2')
  await pass(ui, clock, 600)
  expect(await isThere(ui)).toBe(true)
  await ui.unmount()
})

test('he comes up from behind the message box a little at a time, and goes down there again', async ($, on) => {
  const { clock } = engine(on, ON())
  await $.session.start(START)
  const ui = await $.ui.mount(band())
  await begin($)
  await ui.advance(1)
  /** Where his top is in one frame after another. */
  const film = async (): Promise<number[]> => {
    const tops: number[] = []
    for (let i = 0; i < 10; i++) {
      tops.push(await topOf(ui))
      await ui.advance(33)
    }
    return tops
  }
  // His thought is above him and comes and goes by itself, so a step may well be two rows.
  const steps = (tops: readonly number[]): number => new Set(tops).size
  const up = await film()
  const stands = up.at(-1) ?? ROWS
  expect([up[0], stands <= 2, steps(up) > 3, [...up].sort((a, b) => b - a)]).toEqual([ROWS, true, true, up])
  await pass(ui, clock, 1000)
  await over($)
  const down = await film()
  expect([down[0], down.at(-1), steps(down) > 3, [...down].sort((a, b) => a - b)]).toEqual([stands, ROWS, true, down])
  await clock.advance(400)
  expect(await isThere(ui)).toBe(false)
  await ui.unmount()
})

test('when less motion is asked for he is simply there, and simply gone', async ($, on) => {
  const { clock } = engine(on, ON())
  await $.session.start(START)
  const ui = await $.ui.mount(band())
  await ui.setMotionReduced(true)
  await begin($)
  await ui.advance(1)
  const first = await picture(ui)
  expect(first.includes(CLAY)).toBe(true)
  await pass(ui, clock, 1000)
  expect(await picture(ui)).toBe(first)
  await ui.unmount()
})

test('cut short, he is gone at once, as Claude Code may be about to end', async ($, on) => {
  const { clock } = engine(on, ON())
  await $.session.start(START)
  const ui = await $.ui.mount(band())
  await begin($)
  await pass(ui, clock, 600)
  await over($, 'aborted')
  await ui.advance(1)
  expect(await isThere(ui)).toBe(false)
  await ui.unmount()
})

test('he stays while his agents work on, and is gone at once when they are stopped', async ($, on) => {
  const { clock } = engine(on, ON())
  await $.session.start(START)
  const ui = await $.ui.mount(band())
  for (const [reason, isAtOnce] of [['answer', false], ['aborted', true]] as const) {
    await begin($, `t-${reason}`)
    await $.turn.start({ text: '', turnId: reason, agentId: reason })
    await over($, 'answer', `t-${reason}`)
    await pass(ui, clock, 2000)
    expect([reason, await isThere(ui)]).toEqual([reason, true])
    await $.turn.complete({ turnId: reason, agentId: reason, reason, answer: '', durationMs: 1, isAborted: reason === 'aborted' })
    await ui.advance(1)
    expect([reason, await isThere(ui)]).toEqual([reason, !isAtOnce])
    await pass(ui, clock, 600)
    expect([reason, await isThere(ui)]).toEqual([reason, false])
  }
  await ui.unmount()
})

test('a new message while he is on his way down brings him back up, and he stays', async ($, on) => {
  const { clock } = engine(on, ON())
  await $.session.start(START)
  const ui = await $.ui.mount(band())
  await begin($)
  await pass(ui, clock, 600)
  await over($)
  await pass(ui, clock, 150)
  await begin($, 't2')
  await pass(ui, clock, 1500)
  expect([await isThere(ui), (await muchOf(ui)) > 20]).toEqual([true, true])
  await ui.unmount()
})

test('he gives way to a survey, and stays away where he could be pushed off the top', async ($, on) => {
  const { clock } = engine(on, ON())
  await $.session.start(START)
  await (await $.ui.mount(band())).unmount()
  await begin($)
  await clock.advance(100)
  for (const [room, is] of [[{}, true], [{ hasSurvey: true }, false], [{ maxRows: 24 }, true], [{ maxRows: 23 }, false], [{ bodyColumns: columnsFor(0) }, true], [{ bodyColumns: columnsFor(0) - 1 }, false]] as const) {
    const ui = await $.ui.mount(band(room))
    expect([room, await isThere(ui), await ui.keepsBeneath()]).toEqual([room, is, !is])
    await ui.unmount()
  }
  // As many minis as fit, and never more than five.
  expect([columnsFor(0) - 1, columnsFor(0), columnsFor(1), columnsFor(3), 95, 300].map(columns => roomInClassic(columns, 40))).toEqual([undefined, 0, 1, 3, 5, 5])
})

test('the fullscreen layout has him where he always was, and nothing in the band', async ($, on) => {
  const { clock, opened } = engine(on, ON())
  await $.session.start(START)
  const above = await $.ui.mount(band({ isFullscreen: true }))
  const him = await $.ui.mount(beside)
  await begin($)
  await pass(him, clock, 600)
  expect([await isThere(above), await above.keepsBeneath(), await isThere(him)]).toEqual([false, true, true])
  expect('isUp' in ((await him.find({ type: 'Client' }))?.props.props as object)).toBe(false)
  // There the command only ever opens his wardrobe.
  for (const args of ['', 'on', 'off']) expect(await type($, args, true)).toBe(undefined)
  expect(opened).toHaveLength(3)
  await above.unmount()
  await him.unmount()
})

test('there he only comes and goes, and in the fullscreen layout he only goes up and down: never both', async ($, on) => {
  const { clock } = engine(on, ON())
  await $.session.start(START)
  const told = async (ui: Mounted): Promise<object> => (await ui.find({ type: 'Client' }))?.props.props as object
  const above = await $.ui.mount(band())
  await begin($)
  await pass(above, clock, 600)
  const here = await told(above)
  expect(['isUp' in here, 'rows' in here, 'arrives' in here]).toEqual([true, false, false])
  await above.unmount()
  const him = await $.ui.mount(beside)
  await pass(him, clock, 100)
  const there = await told(him)
  expect(['isUp' in there, 'rows' in there]).toEqual([false, true])
  await him.unmount()
})

test('without colors he is solid there as well', async ($, on) => {
  const { clock } = engine(on, ON(), { TERM: 'xterm-256color', NO_COLOR: '1' })
  await $.session.start(START)
  const ui = await $.ui.mount(band())
  await begin($)
  await pass(ui, clock, 600)
  const texts = await ui.findAll({ type: 'Text', in: 'clawd-0' })
  expect(texts.some(({ props }) => 'color' in props || 'backgroundColor' in props)).toBe(false)
  expect(/█[▌▐▙▟▛▜█]{3,}/.test(texts.map(({ text }) => text).join(''))).toBe(true)
  await ui.unmount()
})

test('what he is made of is picked in his wardrobe there too, and counts at once', async ($, on) => {
  const { clock } = engine(on, ON())
  await $.session.start(START)
  const ui = paced(await $.ui.mount(band()))
  await begin($)
  await pass(ui, clock, 600)
  const isQuarters = async (): Promise<boolean> => (await ui.findAll({ type: 'Text', in: 'clawd-0' })).every(({ text }) => [...text].every(one => ' ▀▄▌▐▚▞▘▝▖▗▛▜▙▟█'.includes(one)))
  expect(await isQuarters()).toBe(false)
  const pane = await $.ui.mount({ plugin: 'busy-clawd', component: 'Pane', requestId: 'wardrobe', props: { title: 'Clawd’s wardrobe', isFocused: true, bodyColumns: 90, placement: 'inline', scroll: { offset: 0, bodyRows: 12 }, view: {} }, surface: 'terminal' })
  await pane.press({ key: 'side-animations' })
  await pane.press({ key: 'style-quarters' })
  await pass(ui, clock, 200)
  expect(await isQuarters()).toBe(true)
  await pane.unmount()
  await ui.unmount()
})

test('where everything is read out loud he stays away, whatever was picked, and says why', async ($, on) => {
  const { clock, kept } = engine(on, ON())
  on('session.info', () => ({ value: { transcriptPath: '', isScreenReader: true } }))
  await $.session.start(START)
  const ui = await $.ui.mount(band())
  await begin($)
  await pass(ui, clock, 600)
  expect([await isThere(ui), await ui.keepsBeneath()]).toEqual([false, true])
  for (const args of ['', 'on', 'off']) expect(await type($, args)).toContain('screen reader')
  expect(kept.get('classic')).toBe('on')
  await ui.unmount()
})

test('`/clawd` names both ways in one line, and turns him on and off by typing', async ($, on) => {
  const { kept, opened, clock } = engine(on)
  await $.session.start(START)
  const ui = await $.ui.mount(band())
  const said = (await type($, '')) ?? ''
  expect([said.includes('/tui fullscreen'), said.includes('/clawd on'), said.includes('\n'), said.length < 160]).toEqual([true, true, false, true])
  expect(opened).toEqual([])
  await begin($)
  await pass(ui, clock, 300)
  expect(await isThere(ui)).toBe(false)
  // In the middle of something he is there at once.
  expect(await type($, ' On ')).toContain('/clawd off')
  await pass(ui, clock, 600)
  expect([kept.get('classic'), await isThere(ui)]).toEqual(['on', true])
  // Now that he comes there, there is someone to dress.
  expect(await type($, '')).toBe(undefined)
  expect(opened).toEqual([expect.objectContaining({ id: 'wardrobe', focus: true, closeOnEscape: true })])
  expect(await type($, 'off')).toContain('/clawd on')
  await ui.advance(1)
  expect([kept.get('classic'), await isThere(ui)]).toEqual(['off', false])
  await ui.unmount()
})

test('what is picked in one session counts in the others from their next message, and a store out of order stops nobody', async ($, on) => {
  const { kept, is, clock } = engine(on)
  await $.session.start(START)
  const ui = await $.ui.mount(band())
  kept.set('classic', 'on')
  await begin($)
  await pass(ui, clock, 600)
  expect(await isThere(ui)).toBe(true)
  await over($)
  is.broken = true
  await type($, 'off')
  await begin($, 't2')
  await pass(ui, clock, 600)
  expect([kept.get('classic'), await isThere(ui)]).toEqual(['on', false])
  await over($, 'answer', 't2')
  is.broken = false
  await begin($, 't3')
  await pass(ui, clock, 600)
  expect([kept.get('classic'), await isThere(ui)]).toEqual(['off', false])
  await ui.unmount()
})

test('before Claude Code ends in the middle of something he is off the screen, and nothing brings him back meanwhile', async ($, on) => {
  const { clock } = engine(on, ON())
  const there: boolean[] = []
  on('command.run', { command: ['exit', 'tui'] }, async () => {
    there.push(await isThere(ui))
    return { text: 'bye' }
  })
  await $.session.start(START)
  const ui = await $.ui.mount(band())
  const leave = (command: string) => $.command.run({ command, args: '', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 120 } })
  for (const command of ['exit', 'tui']) {
    await begin($, command)
    await pass(ui, clock, 600)
    expect(await isThere(ui)).toBe(true)
    const left = leave(command)
    await clock.advance(50)
    await $.turn.start({ text: '', turnId: 'a', agentId: 'a' })
    await clock.advance(100)
    expect((await left).text).toBe('bye')
    await $.turn.complete({ turnId: 'a', agentId: 'a', reason: 'answer', answer: '', durationMs: 1, isAborted: false })
  }
  expect(there).toEqual([false, false])
  // Turned off, he has no reason to keep anyone waiting.
  await type($, 'off')
  expect((await leave('exit')).text).toBe('bye')
  await ui.unmount()
})

test('whatever else is in the band goes above him, and is otherwise left as it is', async ($, on) => {
  engine(on, ON())
  const seen: unknown[] = []
  on('ui.render', { component: 'AbovePromptList' }, ($, e) => {
    // Asked for the band alone, there is nobody in it.
    if (e.props.rows.length > 0) seen.push(e.props.rows.map(({ plugin }) => plugin))
    const { Box } = $.ui.resolve(e)
    return <Box />
  })
  await $.session.start(START)
  const rowOf = (plugin: string) => ({ plugin, tree: { type: 'Text', props: {}, children: [plugin] } })
  const list = async (isFullscreen: boolean, plugins: readonly string[]): Promise<void> => {
    await (await $.ui.mount(band({ isFullscreen }))).unmount()
    const one = band({ isFullscreen })
    await (await $.ui.mount({ ...one, component: 'AbovePromptList', props: { ...one.props, rows: plugins.map(rowOf) } } as never)).unmount()
  }
  await list(false, ['a', 'busy-clawd', 'z'])
  await list(false, ['a', 'busy-clawd'])
  await list(false, ['z', 'a'])
  await list(true, ['busy-clawd', 'z'])
  expect(seen).toEqual([['a', 'z', 'busy-clawd'], ['a', 'busy-clawd'], ['z', 'a'], ['busy-clawd', 'z']])
})

test('it is in his wardrobe in a terminal, beside the other two, and not in the app', async ($, on) => {
  const { kept } = engine(on)
  await $.session.start(START)
  const pane = (surface: 'terminal' | 'desktop') => ({ plugin: 'busy-clawd', component: 'Pane', requestId: 'wardrobe', props: { title: 'Clawd’s wardrobe', isFocused: true, bodyColumns: surface === 'terminal' ? 38 : 67, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} }, surface }) as const
  const ui = await $.ui.mount(pane('terminal'))
  await ui.press({ key: 'side-animations' })
  const labels = async (): Promise<unknown[]> => (await ui.findAll({ type: 'Button' })).filter(({ key }) => key?.startsWith('classic-') === true).map(({ props }) => props.label)
  expect(await labels()).toEqual(['Off (on)', 'While Claude works'])
  await ui.press({ key: 'classic-on' })
  expect([await labels(), kept.get('classic')]).toEqual([['Off', 'While Claude works (on)'], 'on'])
  await ui.unmount()
  const app = await $.ui.mount(pane('desktop'))
  expect((await app.findAll({ type: 'Button' })).some(({ key }) => key?.startsWith('classic-') === true)).toBe(false)
  await app.unmount()
})
