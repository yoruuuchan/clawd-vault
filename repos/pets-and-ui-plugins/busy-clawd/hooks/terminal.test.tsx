import type { On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import type { Doing } from '../types'
import { BLOCKS, columnsFor, NIGHT, ROWS } from './cells'
import { CREWS } from './crews'
import { paced, test } from './patient'
import { CLAY } from './pixels'
import { sillyFor } from './thoughts'

// The whole of him in a terminal: where he stands, what he is made of, what he hears, and his wardrobe.

const beside = ({ floatColumns = 40, floatRows = 8 } = {}) =>
  ({
    plugin: 'busy-clawd',
    component: 'BesidePrompt',
    requestId: 'site:beside-prompt',
    props: { maxColumns: 50, floatRows, floatColumns, isWorking: false, view: {} },
    surface: 'terminal',
  }) as const
const GHOSTTY = { TERM: 'xterm-ghostty' }
/** With as much room as Claude Code gives him in most windows, he has three rows more to go up in. Until he does he stands at the bottom of them. */
const HIGH = ROWS + 3
const engine = (on: On, variables: Record<string, string> = GHOSTTY, isPlaced = true, kept: Record<string, unknown> = {}): { opened: unknown[]; commands: unknown[]; toasts: unknown[]; clock: ReturnType<typeof mock.clock> } => {
  const [opened, commands, toasts]: [unknown[], unknown[], unknown[]] = [[], [], []]
  const clock = mock.clock(on, { now: 1_000_000 })
  mock.env(on, variables)
  mock.store(on, kept)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.message', (_, e, next) => next(e))
  on('ui.open', (_, e) => {
    opened.push(e)
    return { value: isPlaced ? { isPlaced } : { isPlaced, reason: 'nowhere' } }
  })
  on('ui.toast', (_, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })
  on('command.register', (_, e) => {
    commands.push(e)
    return { value: { command: e.name } }
  })
  on('agent.list', () => ({ value: [] }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))

  return { opened, commands, toasts, clock }
}
const wait = async (ui: { advance: (ms: number) => Promise<unknown> }, tenths: number): Promise<void> => {
  for (let i = 0; i < tenths; i++) await ui.advance(100)
}
/** Has him turn up, which he only does once, so that from the next time on he just stands there. */
const turnUp = async ($: Engine, { clock }: { clock: ReturnType<typeof mock.clock> }): Promise<void> => {
  const ui = await $.ui.mount(beside())
  await clock.advance(3000)
  await ui.unmount()
}
type Drawn = { find: (query: { type: 'Client' }) => Promise<unknown>; findAll: (query: { type: 'Text' | 'Box'; in: string }) => Promise<readonly { text: string; props: Record<string, unknown> }[]> }
const textsOf = async (ui: Drawn) => ui.findAll({ type: 'Text', in: 'clawd-0' })
/** Everything he is made of, in one line, and only what has his eyes in it. */
const lineOf = async (ui: Drawn): Promise<string> => (await textsOf(ui)).map(({ text }) => text).join('')
const lookOf = async (ui: Drawn): Promise<string> => JSON.stringify((await textsOf(ui)).filter(({ props }) => props.color === NIGHT || props.backgroundColor === NIGHT).map(({ text, props }) => [text, props.color]))

test('in a terminal he is nothing but characters, as wide and as high as he says', async ($, on) => {
  const seen = engine(on)
  await turnUp($, seen)
  const ui = await $.ui.mount(beside())
  await wait(ui, 2)
  const line = await lineOf(ui)
  expect([...line].length).toBe(ROWS * columnsFor(1))
  expect([...line].every(one => BLOCKS.includes(one))).toBe(true)
  expect((await textsOf(ui)).some(({ props }) => props.color === CLAY || props.backgroundColor === CLAY)).toBe(true)
  // Whatever he doesn't cover shows what is behind it.
  expect((await ui.findAll({ type: 'Box', in: 'clawd-0' })).some(({ props }) => 'backgroundColor' in props)).toBe(false)
  expect((await ui.find({ type: 'Client' }))?.props).toMatchObject({ width: columnsFor(1), height: HIGH })
  await ui.unmount()
})

test('without room for him he stays away, and with less room his mini does', async ($, on) => {
  engine(on)
  for (const [room, columns] of [[{ floatRows: 4 }, undefined], [{ floatRows: 5 }, columnsFor(1)], [{ floatColumns: 26 }, undefined], [{ floatColumns: 27 }, columnsFor(0)], [{ floatColumns: 36 }, columnsFor(0)], [{ floatColumns: 37 }, columnsFor(1)]] as const) {
    const ui = await $.ui.mount(beside(room))
    expect([room, (await ui.find({ type: 'Client' }))?.props.width]).toEqual([room, columns])
    expect(await ui.keepsBeneath()).toBe(columns === undefined)
    await ui.unmount()
  }
})

test('he follows a response there too, with a mini beside him while an agent works', async ($, on) => {
  const seen = engine(on)
  await turnUp($, seen)
  const ui = await $.ui.mount(beside())
  const pass = async (tenths: number): Promise<void> => {
    for (let i = 0; i < tenths; i++) await ui.advance(100)
  }
  /** Whether there is anything at all where the mini would be. */
  const hasMini = async (): Promise<boolean> => {
    const line = [...(await lineOf(ui))]
    return line.some((one, i) => i % columnsFor(1) < columnsFor(1) - columnsFor(0) && one !== ' ')
  }
  await wait(ui, 2)
  const standing = await lineOf(ui)
  await $.turn.start({ text: 'hi', turnId: 't1' })
  await pass(20)
  expect(await lineOf(ui)).not.toBe(standing)
  expect(await hasMini()).toBe(false)
  await $.turn.start({ text: '', turnId: 'a', agentId: 'a' })
  await pass(20)
  expect(await hasMini()).toBe(true)
  await $.turn.complete({ turnId: 'a', agentId: 'a', reason: 'answer', answer: 'done', durationMs: 1, isAborted: false })
  await pass(60)
  expect(await hasMini()).toBe(false)
  await ui.unmount()
})

test('a press on him gets a smile, with or without the fraction of a cell, and one beside him nothing', async ($, on) => {
  const { clock } = engine(on)
  await turnUp($, { clock })
  for (const [x, y, isHim, fine] of [[19, 7, true, undefined], [19, 7, true, { x: 19.4, y: 7.6 }], [30, 4, false, undefined], [2, 7, false, undefined]] as const) {
    const ui = await $.ui.mount(beside())
    await ui.advance(100)
    const before = await lookOf(ui)
    await ui.pointer({ type: 'down', x, y, button: 'right', ...(fine && { fine }) })
    await ui.advance(300)
    expect([x, y, await lookOf(ui)]).toEqual([x, y, before])
    await ui.pointer({ type: 'down', x, y, button: 'left', ...(fine && { fine }) })
    await ui.advance(300)
    expect([x, y, (await lookOf(ui)) !== before]).toEqual([x, y, isHim])
    await ui.unmount()
  }
})

test('he can be made of quarters instead', async ($, on) => {
  const seen = engine(on, GHOSTTY, true, { style: 'quarters' })
  await turnUp($, seen)
  const ui = await $.ui.mount(beside())
  await wait(ui, 2)
  const line = await lineOf(ui)
  expect([...line].every(one => ' ▀▄▌▐▚▞▘▝▖▗▛▜▙▟█'.includes(one))).toBe(true)
  expect(line.trim().length > 0).toBe(true)
  await ui.unmount()
})

test('what he is made of is picked in his wardrobe there, and he is it at once, in the middle of what he does', async ($, on) => {
  const seen = engine(on)
  await turnUp($, seen)
  await $.session.start(START)
  const ui = await $.ui.mount(beside())
  await $.turn.start({ text: 'hi', turnId: 't1' })
  await wait(ui, 20)
  const isCoarse = async (): Promise<boolean> => [...(await lineOf(ui))].every(one => ' ▀▄▌▐▚▞▘▝▖▗▛▜▙▟█'.includes(one))
  for (const placement of ['dock', 'inline'] as const) {
    const window = await $.ui.mount(pane(placement))
    const chosen = async (): Promise<string[]> => (await window.findAll({ type: 'Button' })).filter(({ key, props }) => key?.startsWith('style-') === true && String(props.label).endsWith('(on)')).map(({ key }) => key ?? '')
    const picture = async (): Promise<string> => (await window.findAll({ type: 'Text' })).map(({ text }) => text).join('')
    await window.press({ key: 'side-animations' })
    expect([placement, await chosen(), await isCoarse()]).toEqual([placement, ['style-auto'], false])
    const before = await picture()
    await window.press({ key: 'style-quarters' })
    // He is the same one, still at it, only made of something else. In front of him the window shows it.
    expect([placement, await chosen(), await isCoarse(), (await lineOf(ui)).trim().length > 0]).toEqual([placement, ['style-quarters'], true, true])
    expect([placement, (await picture()) === before]).toEqual([placement, placement === 'inline'])
    await wait(ui, 5)
    expect(await isCoarse()).toBe(true)
    await window.press({ key: 'style-blocks' })
    expect([placement, await chosen(), await isCoarse()]).toEqual([placement, ['style-blocks'], false])
    await window.press({ key: 'style-auto' })
    await window.unmount()
  }
  await ui.unmount()
})

test('what he only does in the app is ticked there as well, and says so', async ($, on) => {
  engine(on)
  await $.session.start(START)
  const window = await $.ui.mount(pane('dock'))
  for (const key of ['side-animations', 'kind-spent', 'only-bar-spent']) await window.press({ key })
  const says = async (): Promise<string[]> => [...(await window.findAll({ type: 'Button' })).map(({ props }) => String(props.label)), ...(await window.findAll({ type: 'Text' })).map(({ text }) => text)].filter(one => one.includes('At the bar'))
  expect(await says()).toEqual(['[x] At the bar (in the app)', 'Every time: At the bar (in the app)'])
  await window.unmount()
})

test('it means nothing in the app, so it is not in the window there', async ($, on) => {
  engine(on)
  await $.session.start({ ...START, surface: 'desktop' })
  for (const surface of ['desktop', 'vscode'] as const) {
    const window = await $.ui.mount({ ...pane('dock'), surface } as never)
    await window.press({ key: 'side-animations' })
    const keys = (await window.findAll({ type: 'Button' })).map(({ key = '' }) => key)
    expect([surface, keys.includes('movement-always'), keys.some(key => key.startsWith('style-'))]).toEqual([surface, true, false])
    await window.unmount()
  }
})

test('the app draws him as it always has, whatever he is made of in a terminal', async ($, on) => {
  const seen = engine(on, GHOSTTY, true, { style: 'quarters' })
  await turnUp($, seen)
  const ui = await $.ui.mount({ ...beside({ floatColumns: 150, floatRows: 14 }), surface: 'desktop' })
  await wait(ui, 2)
  expect(await ui.findAll({ type: 'Text', in: 'clawd-0' })).toHaveLength(0)
  expect((await ui.findAll({ type: 'Box', in: 'clawd-0' })).some(({ props }) => props.backgroundColor === CLAY)).toBe(true)
  await ui.unmount()
})

for (const [variables, isOne] of [[GHOSTTY, (one: string) => BLOCKS.includes(one)], [{ TERM: 'xterm-256color', TERM_PROGRAM: 'vscode' }, (one: string) => ' ▀▄▌▐▚▞▘▝▖▗▛▜▙▟█'.includes(one)], [{ TERM: 'xterm-256color', WT_SESSION: 'x' }, (one: string) => ' ▀▄▌▐▚▞▘▝▖▗▛▜▙▟█'.includes(one)]] as const)
  test(`left to himself he is made of what ${JSON.stringify(variables)} is sure to have`, async ($, on) => {
    const seen = engine(on, variables)
    await turnUp($, seen)
    const ui = await $.ui.mount(beside())
    await wait(ui, 2)
    await $.turn.start({ text: 'hi', turnId: 't1' })
    await wait(ui, 20)
    const line = await lineOf(ui)
    expect([...line].every(isOne)).toBe(true)
    // With blocks there are some that quarters don't have, or it wouldn't tell them apart.
    expect([...line].some(one => !' ▀▄▌▐▚▞▘▝▖▗▛▜▙▟█'.includes(one))).toBe(variables === GHOSTTY)
    await ui.unmount()
  })

for (const [variables, isPlain] of [[{ NO_COLOR: '1' }, true], [{ TERM: 'dumb' }, true], [{ FORCE_COLOR: '0' }, true], [{ NO_COLOR: '1', FORCE_COLOR: '1' }, false], [{ NO_COLOR: '' }, false]] as const)
  test(`${isPlain ? 'without' : 'with'} colors in ${JSON.stringify(variables)} there is all of him to see`, async ($, on) => {
    const seen = engine(on, { TERM: 'xterm-256color', ...variables })
    await turnUp($, seen)
    const ui = await $.ui.mount(beside())
    await wait(ui, 2)
    const texts = await textsOf(ui)
    expect(texts.some(({ props }) => 'color' in props || 'backgroundColor' in props)).toBe(!isPlain)
    // The middle of him is solid and his eyes are not. A color behind a space is nothing at all without colors.
    const him = [...(await lineOf(ui))].join('')
    expect(/█[▌▐▙▟▛▜█]{3,}/.test(him)).toBe(isPlain)
    await ui.unmount()
  })

test('a look that was picked by hand is solid without colors as well', async ($, on) => {
  const seen = engine(on, { TERM: 'xterm-256color', NO_COLOR: '1' }, true, { style: 'blocks' })
  await turnUp($, seen)
  const ui = await $.ui.mount(beside())
  await wait(ui, 2)
  expect((await textsOf(ui)).some(({ props }) => 'color' in props || 'backgroundColor' in props)).toBe(false)
  await ui.unmount()
})

test('his ink stays black in a terminal of 256 colors, which has six steps for each of red, green and blue', async ($, on) => {
  const seen = engine(on)
  await turnUp($, seen)
  const ui = await $.ui.mount(beside())
  await wait(ui, 2)
  const colors = new Set((await textsOf(ui)).flatMap(({ props }) => [props.color, props.backgroundColor]).filter(color => color !== undefined))
  const dark = [...colors].filter(color => [1, 3, 5].every(i => parseInt(String(color).slice(i, i + 2), 16) < 48))
  expect(dark.length > 0).toBe(true)
  expect(dark.filter(color => [1, 3, 5].some(i => Math.round((parseInt(String(color).slice(i, i + 2), 16) / 255) * 5) > 0))).toEqual([])
  await ui.unmount()
})

test('however wide the terminal is he asks for no more than it lets him have, with one mini', async ($, on) => {
  engine(on)
  // What Claude Code says at 80, 100, 120 and 160 columns.
  for (const maxColumns of [19, 33, 40, 53]) {
    const ui = await $.ui.mount({ ...beside(), props: { ...beside().props, maxColumns } })
    const boxes = await ui.findAll({ type: 'Box' })
    const his = boxes.find(({ props }) => props.position === 'absolute')?.props
    expect([maxColumns, his]).toEqual([maxColumns, expect.objectContaining({ anchor: 'above', right: 3, bottom: -1, width: columnsFor(1), height: HIGH })])
    // His own cell takes nothing from the message box, and he only ever stands above it: the row under what is his by rights is empty.
    expect(boxes.some(({ props }) => props.width === 0 && props.height === 0)).toBe(true)
    expect(3 + columnsFor(1) <= 40).toBe(true)
    await ui.unmount()
  }
})

test('he turns up there as well, and only once', async ($, on) => {
  const { clock } = engine(on)
  const ui = await $.ui.mount(beside())
  const looks = new Set<string>()
  for (let i = 0; i < 20; i++) {
    looks.add(await lineOf(ui))
    await ui.advance(100)
  }
  expect(looks.size > 4).toBe(true)
  await clock.advance(3000)
  await ui.unmount()
  const again = await $.ui.mount(beside())
  await again.advance(34)
  const line = await lineOf(again)
  expect(line.trim().length > 0).toBe(true)
  await again.advance(300)
  expect(await lineOf(again)).toBe(line)
  await again.unmount()
})

const START = { cwd: '/', surface: 'terminal', isInteractive: true } as const
const typed = (isFullscreen: boolean) => ({ command: 'clawd', args: '', origin: { kind: 'composer' }, presentation: { isFullscreen, columns: 120 } }) as const

test('`/clawd` is there from the start, and opens the wardrobe where it can be used by keyboard', async ($, on) => {
  const { opened, commands } = engine(on)
  await $.session.start(START)
  expect(commands).toEqual([expect.objectContaining({ name: 'clawd', immediate: true })])
  expect((await $.command.run(typed(true))).text).toBe(undefined)
  expect(opened).toEqual([expect.objectContaining({ id: 'wardrobe', focus: true, closeOnEscape: true })])
})

test('in the classic layout, where he has no place, it says in one line how to get one, and opens nothing', async ($, on) => {
  const { opened } = engine(on)
  await $.session.start(START)
  const { text = '' } = await $.command.run(typed(false))
  expect(text).toContain('/tui fullscreen')
  expect(text.includes('\n')).toBe(false)
  expect(opened).toEqual([])
})

test('in the app it opens the same window as a right-click on him, and takes no keys', async ($, on) => {
  const { opened } = engine(on)
  await $.session.start({ ...START, surface: 'desktop' })
  // The app has no layout of its own to speak of.
  expect((await $.command.run(typed(false))).text).toBe(undefined)
  const ui = await $.ui.mount({ ...beside({ floatColumns: 150, floatRows: 14 }), surface: 'desktop' })
  await ui.post({ wardrobe: true })
  expect(opened).toHaveLength(2)
  expect(opened[1]).toEqual(opened[0])
  expect(opened[0]).toEqual({ id: 'wardrobe', title: 'Clawd’s wardrobe', columns: 72 })
  await ui.unmount()
})

test('a `/clawd` that is somebody else’s does what it always did', async ($, on) => {
  const opened: unknown[] = []
  mock.clock(on, { now: 1_000_000 })
  mock.store(on)
  on('agent.list', () => ({ value: [] }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ deny: 'there is one already' }))
  on('command.run', () => ({ text: 'Theirs' }))
  on('ui.open', (_, e) => {
    opened.push(e)
    return { value: { isPlaced: true } }
  })
  await $.session.start(START)
  for (const isFullscreen of [true, false]) expect((await $.command.run(typed(isFullscreen))).text).toBe('Theirs')
  expect(opened).toEqual([])
})

test('where nothing can be opened it says so', async ($, on) => {
  engine(on, {}, false)
  await $.session.start({ cwd: '/', surface: null, isInteractive: false })
  expect((await $.command.run(typed(false))).text).toContain('can’t be opened here')
})

test('read out loud there is nothing of him in either layout, so it says that instead', async ($, on) => {
  const { opened } = engine(on)
  on('session.info', () => ({ value: { transcriptPath: '', isScreenReader: true } }))
  await $.session.start(START)
  const { text } = await $.command.run(typed(false))
  expect(text).toContain('screen reader')
  expect(text).not.toContain('/tui')
  expect(opened).toEqual([])
})

test('a right-click on him opens it as well, and one beside him does not', async ($, on) => {
  const seen = engine(on)
  const { opened } = seen
  await turnUp($, seen)
  await $.session.start(START)
  const ui = await $.ui.mount(beside())
  await wait(ui, 2)
  await ui.pointer({ type: 'down', x: 30, y: 4, button: 'right' })
  await ui.advance(100)
  expect(opened).toEqual([])
  await ui.pointer({ type: 'down', x: 19, y: 7, button: 'right' })
  await ui.advance(100)
  expect(opened).toHaveLength(1)
  await ui.unmount()
})

test('where a right-click may not open anything it says what to type', async ($, on) => {
  const { opened, toasts } = engine(on, GHOSTTY, false)
  await $.session.start(START)
  const ui = await $.ui.mount(beside())
  await ui.post({ wardrobe: true })
  await ui.advance(100)
  expect(opened).toHaveLength(1)
  expect(toasts).toEqual([expect.stringContaining('/clawd')])
  await ui.unmount()
})

const pane = (placement: 'dock' | 'inline', isFocused = true) =>
  ({
    plugin: 'busy-clawd',
    component: 'Pane',
    requestId: 'wardrobe',
    props: { title: 'Clawd’s wardrobe', isFocused, bodyColumns: 38, placement, scroll: { offset: 0, bodyRows: 30 }, view: {} },
    surface: 'terminal',
  }) as const

test('in his wardrobe everything is a button, and what is picked is on him at once', async ($, on) => {
  const seen = engine(on)
  await turnUp($, seen)
  await $.session.start(START)
  const him = paced(await $.ui.mount(beside()))
  await wait(him, 2)
  const bare = JSON.stringify((await textsOf(him)).map(({ text, props }) => [text, props]))
  for (const placement of ['dock', 'inline'] as const) {
    const ui = await $.ui.mount(pane(placement))
    const picture = async (): Promise<string> => JSON.stringify((await ui.findAll({ type: 'Text' })).filter(({ props }) => props.color !== undefined || props.backgroundColor !== undefined).map(({ text, props }) => [text, props]))
    const before = await picture()
    // Beside the chat it stands in front of him, so there is a picture of him in it.
    expect([placement, before.includes(CLAY)]).toEqual([placement, placement === 'dock'])
    await ui.press({ key: 'tab-crews' })
    const buttons = async (): Promise<unknown[]> => (await ui.findAll({ type: 'Button' })).map(({ key }) => key)
    const keys = await buttons()
    expect(keys.length > 25).toBe(true)
    await ui.press({ key: 'crew-pirates' })
    await him.advance(200)
    expect(JSON.stringify((await textsOf(him)).map(({ text, props }) => [text, props])) === bare).toBe(false)
    expect((await ui.find({ key: 'crew-pirates' }))?.props.label).toBe(`${CREWS.pirates?.name} (on)`)
    if (placement === 'dock') expect((await picture()) === before).toBe(false)
    // Nothing new before any of them, or the keys would end up on another one.
    expect((await buttons()).slice(0, keys.length)).toEqual(keys)
    await ui.press({ key: 'who-2' })
    expect((await ui.find({ key: 'who-2' }))?.props.label).toBe('Mini 2 (on)')
    if (placement === 'dock') expect((await picture()).includes(CLAY)).toBe(true)
    await ui.press({ key: 'undress-all' })
    expect(await buttons()).toEqual(keys)
    await ui.press({ key: 'who-0' })
    await him.advance(200)
    await ui.unmount()
  }
  await him.unmount()
})

test('it says which keys to use, and how to get them if they are still with the message box', async ($, on) => {
  engine(on)
  const says = async (isFocused: boolean): Promise<string> => {
    const ui = await $.ui.mount(pane('inline', isFocused))
    const [first] = await ui.findAll({ type: 'Text' })
    await ui.unmount()
    return first?.text ?? ''
  }
  expect(await says(true)).toContain('Esc')
  expect(await says(false)).toContain('ctrl+x tab')
})

test('without the variables, or without a way to add a command, he is there all the same', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.list', () => ({ value: [] }))
  on('env.get', () => ({ deny: 'no' }))
  on('command.register', () => ({ deny: 'taken' }))
  await $.session.start(START)
  await turnUp($, { clock })
  const ui = await $.ui.mount(beside())
  await wait(ui, 2)
  expect((await lineOf(ui)).trim().length > 0).toBe(true)
  await ui.unmount()
})

/** Has Claude Code draw its line with such a working word, and gives back what of it came through to where that is done. */
const spinner = (word: string, surface: 'terminal' | 'desktop' = 'terminal') =>
  ({ plugin: 'busy-clawd', component: 'Spinner', requestId: 's1', props: { word, message: null, suffix: '…', mode: 'thinking' }, surface }) as const
/** Everything he is told, and one short think after another until one of them is a silly one. */
const thinks = ($: Engine, on: On) => {
  const told: Doing[] = []
  on('state.get', { key: 'crew' }, () => ({ value: { value: told.at(-1), version: told.length } }))
  on('state.set', { key: 'crew' }, (_, e) => {
    told.push(e.value as Doing)
    return { value: { isSet: true, version: told.length } }
  })
  let turns = 0

  return async (before: () => Promise<void>, after: () => Promise<void>): Promise<number | undefined> => {
    for (let i = 0; i < 200; i++) {
      const turnId = `t${turns++}`
      await before()
      await $.turn.start({ text: 'Hello', turnId })
      await after()
      const silly = told.at(-1)?.silly
      await $.turn.complete({ turnId, answer: 'x', durationMs: 1, isAborted: false, reason: 'answer' })
      if (silly !== undefined) return silly
    }
    return undefined
  }
}

test('the working word there says which silly thing he does, whether it is known before he thinks or after', async ($, on) => {
  const seen = engine(on)
  const lines: unknown[] = []
  on('ui.render', { component: 'Spinner' }, ($, e) => {
    lines.push(e.props)
    const { Text } = $.ui.resolve(e)
    return <Text>{e.props.word}</Text>
  })
  const think = thinks($, on)
  const show = (word: string) => async (): Promise<void> => {
    await (await $.ui.mount(spinner(word))).unmount()
    await seen.clock.advance(5)
  }
  const nothing = async (): Promise<void> => undefined
  for (const word of ['Noodling', 'Percolating', 'Juggling', 'Marinating']) {
    expect([word, await think(show(word), nothing)]).toEqual([word, sillyFor('think', word)])
    // One that comes late counts from then on, whatever the last one was.
    expect([word, await think(show('Spinning'), show(word))]).toEqual([word, sillyFor('think', word)])
  }
  // Claude Code draws its line just as it would.
  expect(lines[0]).toEqual(spinner('Noodling').props)
  // In the app there is the name of a step instead, and nobody looks at it.
  await show('Percolating')()
  const app = await $.ui.mount(spinner('Noodling', 'desktop'))
  await app.unmount()
  expect(await think(nothing, nothing)).toBe(sillyFor('think', 'Percolating'))
})

test('in the schedule the keys stay where they are of use, though what was pressed may be gone', async ($, on) => {
  const seen = engine(on)
  const focused: unknown[] = []
  on('ui.focus', { plugin: 'busy-clawd' }, (_, e) => {
    focused.push(e.element)
    return {}
  })
  await turnUp($, seen)
  await $.session.start(START)
  const ui = await $.ui.mount(pane('dock'))
  const press = async (key: string): Promise<unknown> => {
    const last = focused.length
    await ui.press({ key })
    // Not at once: a terminal would still have what was there before.
    expect([key, focused.length]).toEqual([key, last])
    await seen.clock.advance(200)
    return focused.slice(last)
  }
  const keyOf = async (start: string): Promise<string> => (await ui.findAll({ type: 'Button' })).find(({ key }) => key?.startsWith(start))?.key ?? `nothing like ${start}`
  await press('tab-schedule')
  expect(await press('plan-offer-sleepover')).toEqual(['plan-add'])
  const flip = await keyOf('plan-on-')
  expect([await press(flip), await press(flip)]).toEqual([[flip], [flip]])
  expect(await press(await keyOf('plan-remove-'))).toEqual(['plan-add'])
  // All day, so that it is on whatever the time is.
  expect(await press('plan-add')).toEqual(['look-now'])
  expect(await press('look-pirates')).toEqual(['plan-save'])
  await press('plan-hours-0-48')
  expect(await press('plan-save')).toEqual(['plan-add'])
  const undo = (await keyOf('plan-on-')).replace('plan-on-', 'plan-unskip-')
  expect([await press('plan-skip'), await press(undo)]).toEqual([[undo], ['plan-skip']])
  await press('tab-hat')
  await press('hat-crown')
  expect(await press('plan-back')).toEqual(['plan-skip'])
  await ui.unmount()
})

test('a second Enter on what is at the end of the list undresses nobody else', async ($, on) => {
  const seen = engine(on)
  const focused: unknown[] = []
  on('ui.focus', { plugin: 'busy-clawd' }, (_, e) => {
    focused.push(e.element)
    return {}
  })
  await turnUp($, seen)
  await $.session.start(START)
  const ui = await $.ui.mount(pane('dock'))
  const keys = async (): Promise<string[]> => (await ui.findAll({ type: 'Button' })).map(({ key = '' }) => key)
  for (const key of ['tab-crews', 'crew-pirates', 'tab-favourites']) await ui.press({ key })
  // Without him there are only the minis to undress, and the keys are where they were.
  const before = await keys()
  await ui.press({ key: 'undress' })
  expect((await keys()).slice(0, before.length)).toEqual(before)
  // A favourite more or less is in the list above it, so they are sent after it.
  for (const time of [1, 2]) {
    await ui.press({ key: 'star' })
    await seen.clock.advance(200)
    expect(focused).toEqual(Array.from({ length: time }, () => 'star'))
  }
  // With another look for something that has its time already, it is back to that time.
  for (const key of ['tab-schedule', 'plan-add', 'look-pirates', 'plan-another', 'plan-cancel']) {
    await ui.press({ key })
    await seen.clock.advance(200)
  }
  expect(focused.at(-1)).toBe('plan-another')
  expect(await keys()).toContain('plan-another')
  await ui.unmount()
})
