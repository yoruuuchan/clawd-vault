import type { EngineInterface, On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'
import type { Engine, FoundElement, Mounted } from 'claude-code/testing'

import { choose } from './choices'
import { him, IDLE } from './idles'
import type { Pastime } from './idles'
import { begin, betweenOf, dropOf, idleOf, move, tick, timeOf } from './motion'
import { test } from './patient'
import { SHELVES } from './playbill'
import { chosenFrom, tick as flip, tickedOf, tickOnly } from './repertoire'
import type { Kind, Turn } from './repertoire'
import { CLAY, r } from './pixels'
import { frame } from './scenes'
import { hangWardrobe } from './window'

// The side of his wardrobe where his animations are ticked, with pictures and as a list.

const WINDOWS = ['desktop', 'terminal', 'vscode', 'old'] as const
type Which = (typeof WINDOWS)[number]
/** Stands in for Claude Code, with a store. `old` is a desktop app from before buttons could have pictures in them. */
const engine = (on: On, which: Which, kept = new Map<string, unknown>()): Map<string, unknown> => {
  mock.clock(on, { now: 1_000_000 })
  if (which === 'old') on('session.version', () => ({ value: { version: '2.1.336', base: '2.1.336' } }) as never)
  on('agent.list', () => ({ value: [] }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('store.get', (_, e) => ({ value: kept.get(e.key), ...(e.isVersioned === true && { version: 1 }) }) as never)
  on('store.set', (_, e) => {
    kept.set(e.key, e.value)
    return { value: undefined, ...(e.ifVersion !== undefined && { value: { isSet: true, version: 1 } }) } as never
  })

  return kept
}
type Ui = Pick<Mounted<'desktop', 'Pane'>, 'find' | 'findAll' | 'press' | 'unmount'> & { drawn: () => Promise<unknown> }
const open = async ($: Engine, which: Which, bodyColumns = which === 'terminal' ? 38 : 67, placement: 'dock' | 'inline' = 'dock'): Promise<Ui> => {
  const ui: Ui = await $.ui.mount({
    plugin: 'busy-clawd',
    component: 'Pane',
    requestId: 'wardrobe',
    props: { title: 'Clawd’s wardrobe', isFocused: which === 'terminal', bodyColumns, placement, scroll: { offset: 0, bodyRows: 40 }, view: {} },
    surface: which === 'old' ? 'desktop' : which,
  } as never)
  await ui.press({ key: 'side-animations' })

  return ui
}
const go = async (ui: Ui, ...keys: string[]): Promise<void> => {
  for (const key of keys) await ui.press({ key })
}
const labelOf = ({ props }: FoundElement): string => String(props.label)
const keysOf = async (ui: Ui): Promise<string[]> => (await ui.findAll({ type: 'Button' })).map(({ key = '' }) => key)
const said = async (ui: Ui): Promise<string> => (await ui.findAll({ type: 'Text' })).map(({ text }) => text).join('\n')
const kinds: readonly Kind[] = SHELVES.map(({ kind }) => kind)
const tickKey = (kind: Kind, turn: Turn): string => `tick-${turn.id}-${kind.id}`
const onlyKey = (kind: Kind, turn: Turn): string => `only-${turn.id}-${kind.id}`
/** What is ticked of a kind, as the window has it. */
const ticked = async (ui: Ui, kind: Kind, which: Which): Promise<string[]> => {
  const all = await ui.findAll({ type: 'Button' })

  return kind.turns.flatMap(turn => {
    const label = labelOf(all.find(({ key }) => key === tickKey(kind, turn)) ?? ({ props: {} } as FoundElement))
    expect(label).toBe(which === 'desktop' ? label.replace(/^.*?(, ticked)?$/, `${turn.name}$1`) : `${label.slice(0, 3)} ${turn.name}`)
    if (which !== 'desktop') expect(['[x]', '[ ]'].includes(label.slice(0, 3))).toBe(true)
    return label.endsWith(', ticked') || label.startsWith('[x]') ? [turn.id] : []
  })
}
/** What is ticked of a kind before anyone picked anything: all of it, but for an extra. */
const idsOf = (kind: Kind): string[] => kind.turns.filter(({ isExtra }) => isExtra !== true).map(({ id }) => id)

for (const which of WINDOWS) {
  test(`${which}: every kind is there folded, says how many are ticked, and unfolds to all there is of it`, async ($, on) => {
    const kept = engine(on, which)
    const ui = await open($, which)
    const folded = await keysOf(ui)
    expect(folded.filter(key => key.startsWith('kind-'))).toEqual(kinds.map(({ id }) => `kind-${id}`))
    expect(folded.some(key => /^(tick|only|all|none)-/.test(key))).toBe(false)
    for (const kind of kinds) {
      const label = async (): Promise<string> => labelOf((await ui.find({ key: `kind-${kind.id}` })) ?? ({ props: {} } as FoundElement))
      expect(await label()).toContain(`${idsOf(kind).length} of ${kind.turns.length}`)
      expect((await said(ui)).includes(kind.when)).toBe(true)
      await go(ui, `kind-${kind.id}`)
      expect(await ticked(ui, kind, which)).toEqual(idsOf(kind))
      const keys = await keysOf(ui)
      expect([kind.id, keys.length - new Set(keys).size, keys.includes(`none-${kind.id}`)]).toEqual([kind.id, 0, kind.mayBeNone === true])
      expect(keys.filter(key => key.startsWith('only-')).length).toBe(kind.turns.length > 1 ? kind.turns.length : 0)
      await go(ui, `kind-${kind.id}`)
      expect(await keysOf(ui)).toEqual(folded)
    }
    // All of them at once.
    await go(ui, ...kinds.map(({ id }) => `kind-${id}`))
    expect(JSON.stringify(await ui.drawn()).length < 400_000).toBe(true)
    expect(kept.has('choices')).toBe(false)
    await ui.unmount()
  })

  test(`${which}: a press ticks or unticks one, only this one is one press, and all of them come back with one more`, async ($, on) => {
    const kept = engine(on, which)
    const ui = await open($, which)
    for (const kind of kinds) {
      const [first, second] = kind.turns
      if (first === undefined) throw new Error('an empty kind')
      const has = (): string[] => tickedOf(kind, chosenFrom(kept.get('choices'))).map(({ id }) => id)
      const check = async (ids: string[]): Promise<void> => expect([kind.id, await ticked(ui, kind, which), has()]).toEqual([kind.id, ids, ids])
      await go(ui, `kind-${kind.id}`)
      if (second !== undefined) {
        await go(ui, tickKey(kind, first))
        await check(idsOf(kind).slice(1))
        await go(ui, tickKey(kind, first))
        await check(idsOf(kind))
        expect(kept.get('choices')).toEqual({})
        for (const one of [second, first]) {
          await go(ui, onlyKey(kind, one))
          await check([one.id])
          expect((await said(ui)).includes(`Every time: ${one.name}`)).toBe(true)
        }
        // The last one stays if there has to be one, and it says so.
        await go(ui, tickKey(kind, first))
        await check(kind.mayBeNone === true ? [] : [first.id])
        expect([kind.id, (await said(ui)).includes('One always stays ticked.')]).toEqual([kind.id, kind.mayBeNone !== true])
        await go(ui, tickKey(kind, second))
        await check(kind.mayBeNone === true ? [second.id] : [first.id, second.id])
        await go(ui, `all-${kind.id}`)
        await check(idsOf(kind))
      }
      if (kind.mayBeNone === true) {
        await go(ui, `none-${kind.id}`)
        await check([])
        expect((await said(ui)).includes(kind.without ?? '?')).toBe(true)
        await go(ui, tickKey(kind, first), `all-${kind.id}`)
        await check(idsOf(kind))
      }
      expect([kind.id, kept.get('choices')]).toEqual([kind.id, {}])
      await go(ui, `kind-${kind.id}`)
    }
    await ui.unmount()
  })
}

test('in a terminal nothing that is pressed changes how many buttons come before it, or the keys would end up on another one', async ($, on) => {
  engine(on, 'terminal')
  for (const placement of ['dock', 'inline'] as const) {
    const ui = await open($, 'terminal', 38, placement)
    const press = async (key: string): Promise<void> => {
      const before = await keysOf(ui)
      await go(ui, key)
      const upTo = before.slice(0, before.indexOf(key) + 1)
      expect([key, (await keysOf(ui)).slice(0, upTo.length)]).toEqual([key, upTo])
    }
    await press('side-outfits')
    await press('side-animations')
    await press('company-1')
    for (const { id, turns } of kinds) {
      await press(`kind-${id}`)
      const keys = (await keysOf(ui)).filter(key => key.endsWith(`-${id}`) && !key.startsWith('kind-'))
      for (const key of [...keys.slice(0, 6), ...keys.slice(-2), `all-${id}`]) await press(key)
      expect(turns.length > 0).toBe(true)
    }
    for (const { id } of kinds) await press(`kind-${id}`)
    await ui.unmount()
  }
})

for (const which of WINDOWS) {
  test(`${which}: what he wears and what he does are on two sides, and how many minis there may be is with what he does`, async ($, on) => {
    engine(on, which)
    const ui = await open($, which)
    const has = async (start: string): Promise<boolean> => (await keysOf(ui)).some(key => key.startsWith(start))
    const seen = async (): Promise<boolean[]> => [await has('company-'), await has('kind-'), await has('tab-'), await has('who-'), await has('side-outfits')]
    expect([which, await seen()]).toEqual([which, [true, true, false, false, true]])
    // What is unfolded stays so while the other side is looked at.
    await go(ui, 'kind-letter', 'side-outfits')
    expect([which, await seen()]).toEqual([which, [false, false, true, true, true]])
    await go(ui, 'side-animations')
    expect([which, await has('tick-jelly-letter')]).toEqual([which, true])
    await ui.unmount()
  })
}

test('each has a picture of its own, in which he is to be seen', async ($, on) => {
  engine(on, 'desktop')
  for (const columns of [20, 39, 67, 90]) {
    const ui = await open($, 'desktop', columns)
    const seen = async (): Promise<string[]> => (await ui.findAll({ type: 'Svg' })).map(({ props }) => `${String(props.width)} ${String(props.source)}`).filter(one => one.includes(`fill="${CLAY}" d="M`))
    // One for each kind as well, but for a narrow window.
    const small = await seen()
    expect([columns, small.length]).toEqual([columns, columns < 65 ? 0 : kinds.length])
    for (const kind of kinds) {
      await go(ui, `kind-${kind.id}`)
      const pictures = (await seen()).filter(one => !small.includes(one)).map(one => one.replace(/^\d+ /, ''))
      expect([columns, kind.id, pictures.length, new Set(pictures).size]).toEqual([columns, kind.id, kind.turns.length, kind.turns.length])
      for (const source of pictures) expect(source).toMatch(/^<svg [^<>]*>(<path fill="#[0-9a-f]{6}" d="(M-?\d+ -?\d+h\d+v\d+h-\d+z)+"\/>)+<\/svg>$/)
      // None is wider than the window.
      const widths = (await ui.findAll({ type: 'Box' })).filter(({ props }) => props.borderStyle === 'round' && props.width !== undefined).map(({ props }) => Number(props.width))
      expect([columns, kind.id, widths.length, widths.every(width => width > 0 && width <= columns - 3)]).toEqual([columns, kind.id, kind.turns.length, true])
      await go(ui, `kind-${kind.id}`)
    }
    await ui.unmount()
  }
})

/** The window in this very file's own copy of him, so that a list can be added to. */
const ownWindow = (surface: 'desktop' | 'terminal') => {
  let draw: (($: EngineInterface, e: object) => Promise<unknown>) | undefined
  hangWardrobe(((...args: unknown[]) => void (draw = args.at(-1) as typeof draw)) as unknown as On)
  const held = new Map<string, { value: unknown; version: number }>()
  const store = {
    get: async ({ key }: { key: string }) => held.get(key) ?? { value: undefined, version: 0 },
    set: async ({ key }: { key: string }, value: unknown) => (held.set(key, { value, version: (held.get(key)?.version ?? 0) + 1 }), { isSet: true, version: 1 }),
  }
  const $ = {
    state: store,
    store: { get: async () => undefined, set: async () => ({ isSet: true, version: 1 }) },
    clock: { now: async () => 1_000_000, after: () => ({ cancel: () => undefined }) },
    session: { version: async () => ({ base: '2.1.358' }) },
    env: { get: async () => undefined },
    ui: { resolve: () => ({ Box: 'Box', Button: 'Button', Svg: 'Svg', Text: 'Text' }) },
  } as unknown as EngineInterface
  held.set('window', { value: { tab: 'crews', who: 0, part: 'everyone', isActing: true, open: ['idle'] }, version: 1 })

  return {
    $,
    drawn: async (): Promise<string> => JSON.stringify(await draw?.($, { surface, props: { bodyColumns: surface === 'desktop' ? 67 : 38, placement: 'inline', isFocused: true } })),
  }
}
test('one that is added to a list is there by itself: he does it, and it has its tick and its picture', async () => {
  const cartwheel: Pastime = { id: 'cartwheel', name: 'Does a cartwheel', lasts: 30, draw: () => (him(), r(20, 20, 8, 8, '#123456')) }
  const list = IDLE.turns as Pastime[]
  list.push(cartwheel)
  try {
    const live = begin({ act: 'idle', task: null, computer: 0, helpers: [], born: 0 }, undefined, undefined, undefined, { 'idle/*': false, 'idle/cartwheel': true })
    live.untilIdle = 0
    let hasIt = false
    for (let i = 0; i < 60; i++) {
      if (i % 3 === 0) tick(live)
      move(live, 0, false)
      hasIt ||= frame(live.scene, timeOf(live), 0, undefined, { helpers: [], room: 0 }, dropOf(live), idleOf(live), false, betweenOf(live)).some(([, , , , color]) => color === '#123456')
    }
    expect(hasIt).toBe(true)

    const [pictures, words] = [ownWindow('desktop'), ownWindow('terminal')]
    const has = async ({ drawn }: typeof words, ...what: string[]): Promise<boolean[]> => (tree => what.map(one => tree.includes(one)))(await drawn())
    expect(await has(pictures, 'Waiting for you, 28 of 28, unfolded', '"Does a cartwheel, ticked"', '"Only this one: Does a cartwheel"', 'fill=\\"#123456\\"')).toEqual([true, true, true, true])
    expect(await has(words, 'Waiting for you: 28 of 28', '"[x] Does a cartwheel"')).toEqual([true, true])
    await choose(pictures.$, now => flip(IDLE, cartwheel, now))
    expect(await has(pictures, 'Waiting for you, 27 of 28, unfolded', '"Does a cartwheel"')).toEqual([true, true])
    expect(await has(words, '"[ ] Does a cartwheel"')).toEqual([true])
    await choose(pictures.$, now => tickOnly(IDLE, cartwheel, now))
    for (const one of [pictures, words]) expect(await has(one, 'Every time: Does a cartwheel')).toEqual([true])
    await choose(pictures.$, () => ({}))
  } finally {
    list.pop()
  }
})
