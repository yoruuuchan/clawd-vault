import type { ClientPointerEvent, On } from 'claude-code'
import { expect, mock } from 'claude-code/testing'
import type { FoundElement, Mounted } from 'claude-code/testing'

import type { Everyone, Look } from '../types'
import { CREWS } from './crews'
import { test } from './patient'
import { RACKS } from './window'

const window = <S extends 'desktop' | 'terminal' | 'vscode' | 'mobile'>(surface: S, bodyColumns = 67, placement: 'dock' | 'widget' = 'dock') =>
  ({
    plugin: 'busy-clawd',
    component: 'Pane',
    requestId: 'wardrobe',
    props: { title: 'Clawd’s wardrobe', isFocused: false, bodyColumns, placement, scroll: { offset: 0, bodyRows: 40 }, view: {} },
    surface,
  }) as const
/** What stands in for Claude Code itself. It has a store, and says how often something was opened. */
const engine = (on: On): { opened: unknown[] } => {
  const seen: { opened: unknown[] } = { opened: [] }
  const kept = new Map<string, unknown>()
  mock.clock(on, { now: 1_000_000 })
  on('agent.list', () => ({ value: [] }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('ui.message', (_, e, next) => next(e))
  on('store.get', (_, e) => ({ value: kept.get(e.key) }))
  on('store.set', (_, e) => {
    kept.set(e.key, e.value)
    return { value: undefined }
  })
  on('ui.open', (_, e) => {
    seen.opened.push(e)
    return { value: { isPlaced: true } }
  })

  return seen
}

const NOBODY: Everyone = { him: {}, minis: [{}, {}, {}, {}, {}] }
const TABS = ['favourites', 'crews', 'sets', 'hat', 'clothes', 'accessory'] as const
const SLOTS = ['hat', 'clothes', 'accessory'] as const
const PEOPLE = [0, 1, 2, 3, 4, 5]
const crews = Object.entries(CREWS)
const [first, second] = [crews[0], crews[1]]
if (first === undefined || second === undefined) throw new Error('two crews are needed')
const crew = ([, { him, minis }]: (typeof crews)[number]): Everyone => ({ him, minis })
const lookOf = ({ him, minis }: Everyone, who: number): Look => (who === 0 ? him : (minis[who - 1] ?? {}))
const same = (look: Look): string => SLOTS.map(slot => look[slot] ?? '').join('.')

type Ui = Pick<Mounted<'desktop', 'Pane'>, 'find' | 'findAll' | 'press'>
const labelOf = ({ props }: FoundElement): string => String(props.label)
const buttons = async (ui: Ui, kind: string): Promise<FoundElement[]> => (await ui.findAll({ type: 'Button' })).filter(({ key }) => key?.startsWith(`${kind}-`) === true)
const go = async (ui: Ui, ...keys: string[]): Promise<void> => {
  for (const key of keys) await ui.press({ key })
}
/** Everything marked as on, by its key. */
const marked = async (ui: Ui): Promise<string[]> => (await ui.findAll({ type: 'Button' })).filter(one => labelOf(one).endsWith(', on now')).map(({ key }) => key ?? '')
/** What each of them is said to wear, as the six at the top say it. */
const worn = async (ui: Ui): Promise<string[]> => (await buttons(ui, 'who')).map(one => labelOf(one).replace(', being dressed', '').replace(/^[^,]*, /, ''))
const saysOf = (look: Look): string => SLOTS.flatMap(slot => RACKS[slot][look[slot] ?? '']?.name ?? []).join(', ') || 'nothing on'
const sayAll = (everyone: Everyone): string[] => PEOPLE.map(who => saysOf(lookOf(everyone, who)))
const starOf = async (ui: Ui): Promise<string | undefined> => {
  const star = await ui.find({ key: 'star' })
  return star && labelOf(star)
}

test('it opens when he asks for it, and never by itself', async ($, on) => {
  const { opened } = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const him = await $.ui.mount({
    plugin: 'busy-clawd',
    component: 'BesidePrompt',
    requestId: 'site:beside-prompt',
    props: { maxColumns: 12, floatRows: 14, floatColumns: 150, isWorking: false, view: {} },
    surface: 'desktop',
  })
  await $.turn.start({ text: 'hi', turnId: 't1' })
  await him.advance(500)
  const press: ClientPointerEvent = { type: 'down', x: 5, y: 3, button: 'left' }
  await him.pointer(press)
  await him.post({ outfit: {} })
  expect(opened).toEqual([])
  await him.post({ wardrobe: true })
  await him.post({ wardrobe: true })
  // It is the same one each time, beside the chat, and nobody's typing is taken away.
  expect(opened).toHaveLength(2)
  for (const one of opened) expect(one).toEqual({ id: 'wardrobe', title: 'Clawd’s wardrobe', columns: 72 })
  await him.unmount()
})

test('everything there is has one card with its name and its own picture, for him and for a mini', async ($, on) => {
  engine(on)
  const ui = await $.ui.mount(window('desktop'))
  for (const who of ['who-0', 'who-4']) {
    await go(ui, who)
    for (const slot of SLOTS) {
      await go(ui, `tab-${slot}`)
      const cards = await buttons(ui, slot)
      expect(cards.map(({ key }) => key)).toEqual(Object.keys(RACKS[slot]).map(id => `${slot}-${id}`))
      expect(cards.map(labelOf)).toEqual(Object.values(RACKS[slot]).map(({ name }) => name))
      const pictures = (await ui.findAll({ type: 'Svg' })).slice(PEOPLE.length).map(({ props }) => String(props.source))
      expect(pictures).toHaveLength(cards.length)
      expect(new Set(pictures).size).toBe(cards.length)
      for (const picture of pictures) expect(picture).toMatch(/^<svg [^<>]*>(<g [^<>]*>)?(<path fill="#[0-9a-f]{6}" d="(M-?\d+ -?\d+h\d+v\d+h-\d+z)+"\/>)+(<\/g>)?<\/svg>$/)
    }
  }
  await go(ui, 'tab-crews')
  expect((await buttons(ui, 'crew')).map(labelOf)).toEqual(crews.map(([, { name }]) => name))
  await ui.unmount()
})

test('a card puts a thing on, another in its place, and the same again takes it off', async ($, on) => {
  engine(on)
  const ui = await $.ui.mount(window('desktop'))
  for (const slot of SLOTS) {
    const [one, other] = Object.keys(RACKS[slot])
    await go(ui, `tab-${slot}`)
    expect(await marked(ui)).toEqual([])
    await go(ui, `${slot}-${one}`)
    expect(await marked(ui)).toEqual([`${slot}-${one}`])
    await go(ui, `${slot}-${other}`)
    expect(await marked(ui)).toEqual([`${slot}-${other}`])
    expect((await worn(ui))[0]).toBe(saysOf({ [slot]: other }))
    await go(ui, `${slot}-${other}`)
    expect(await marked(ui)).toEqual([])
    expect(await worn(ui)).toEqual(sayAll(NOBODY))
  }
  // One thing in each slot, all at once.
  const look: Look = Object.fromEntries(SLOTS.map(slot => [slot, Object.keys(RACKS[slot])[3]]))
  for (const slot of SLOTS) await go(ui, `tab-${slot}`, `${slot}-${look[slot]}`)
  expect(await worn(ui)).toEqual(sayAll({ ...NOBODY, him: look }))
  await ui.unmount()
})

test('only the one who is selected is dressed and undressed, and is marked', async ($, on) => {
  engine(on)
  const ui = await $.ui.mount(window('desktop'))
  const [hat = ''] = Object.keys(RACKS.hat)
  await go(ui, 'tab-hat')
  for (const who of PEOPLE) {
    await go(ui, `who-${who}`)
    expect((await buttons(ui, 'who')).map(one => labelOf(one).endsWith(', being dressed'))).toEqual(PEOPLE.map(one => one === who))
    expect(await marked(ui)).toEqual([])
    expect(await ui.find({ key: 'undress' })).toBeUndefined()
    await go(ui, `hat-${hat}`)
    expect(await worn(ui)).toEqual(PEOPLE.map(one => saysOf(one <= who ? { hat } : {})))
  }
  await go(ui, 'who-3', 'undress')
  expect(await worn(ui)).toEqual(PEOPLE.map(one => saysOf(one !== 3 ? { hat } : {})))
  await go(ui, 'undress-all')
  expect(await worn(ui)).toEqual(sayAll(NOBODY))
  // With nothing on anyone there is nothing to take off or to save.
  for (const key of ['undress', 'undress-all', 'star']) expect(await ui.find({ key })).toBeUndefined()
  await ui.unmount()
})

test('a crew is for everyone, for him or for the minis, and is marked once all six match it', async ($, on) => {
  engine(on)
  const ui = await $.ui.mount(window('desktop'))
  const [a, b] = [crew(first), crew(second)]
  await go(ui, `crew-${first[0]}`)
  expect(await worn(ui)).toEqual(sayAll(a))
  expect(await marked(ui)).toEqual([`crew-${first[0]}`])
  // The same again changes nothing.
  await go(ui, `crew-${first[0]}`)
  expect(await worn(ui)).toEqual(sayAll(a))
  await go(ui, 'for-him', `crew-${second[0]}`)
  expect(await worn(ui)).toEqual(sayAll({ him: b.him, minis: a.minis }))
  expect(await marked(ui)).toEqual([])
  await go(ui, 'for-minis', `crew-${second[0]}`)
  expect(await worn(ui)).toEqual(sayAll(b))
  expect(await marked(ui)).toEqual([`crew-${second[0]}`])
  await go(ui, 'for-everyone', `crew-${first[0]}`)
  expect(await worn(ui)).toEqual(sayAll(a))
  await ui.unmount()
})

test('there is a set for every different look in the crews, each once, and it dresses the one who is selected', async ($, on) => {
  engine(on)
  const ui = await $.ui.mount(window('desktop'))
  await go(ui, 'tab-sets')
  for (const who of [0, 2]) {
    await go(ui, `who-${who}`)
    const looks = new Set(crews.flatMap(([, { him, minis }]) => (who === 0 ? [him] : minis)).map(same))
    const sets = await buttons(ui, 'set')
    expect(sets).toHaveLength(looks.size)
    expect(new Set(sets.map(labelOf)).size).toBe(sets.length)
    const before = await worn(ui)
    const seen = new Set<string>()
    for (const { key = '' } of sets) {
      await go(ui, key)
      expect(await marked(ui)).toEqual([key])
      const now = await worn(ui)
      expect(now.filter((_, one) => one !== who)).toEqual(before.filter((_, one) => one !== who))
      seen.add(now[who] ?? '')
    }
    expect(seen).toEqual(new Set(crews.flatMap(([, { him, minis }]) => (who === 0 ? [him] : minis)).map(saysOf)))
  }
  await ui.unmount()
})

test('a look is saved with the star and taken out with it, and dresses them again', async ($, on) => {
  engine(on)
  const ui = await $.ui.mount(window('desktop'))
  await go(ui, 'tab-favourites')
  expect(await buttons(ui, 'saved')).toEqual([])
  expect(await ui.find({ type: 'Text', text: 'Save this look' })).toBeDefined()
  expect(await ui.find({ key: 'for-him' })).toBeUndefined()

  const [hat = ''] = Object.keys(RACKS.hat)
  const a = crew(first)
  const mixed: Everyone = { him: { ...a.him, hat }, minis: a.minis }
  const onlyMini: Everyone = { ...NOBODY, minis: [{}, { hat }, {}, {}, {}] }
  const save = async (...keys: string[]): Promise<void> => {
    await go(ui, ...keys)
    expect(await starOf(ui)).toBe('☆ Save this look')
    await go(ui, 'star')
    expect(await starOf(ui)).toBe('★ Remove from favourites')
  }
  await save('tab-crews', `crew-${first[0]}`)
  await save('tab-hat', `hat-${hat}`)
  await save('undress-all', 'who-2', `hat-${hat}`)
  await go(ui, 'who-0', 'tab-favourites')
  // The newest comes first, each is called after the crew it is or what he has on, and the one that is on is marked.
  const cards = await buttons(ui, 'saved')
  expect(cards.map(one => labelOf(one).replace(', on now', ''))).toEqual(['Just the minis', saysOf(mixed.him).split(', ').slice(0, 2).join(', '), first[1].name])
  expect(await marked(ui)).toEqual([cards[0]?.key])
  await go(ui, cards[2]?.key ?? '')
  expect(await worn(ui)).toEqual(sayAll(a))
  expect(await marked(ui)).toEqual([cards[2]?.key])
  await go(ui, cards[0]?.key ?? '')
  expect(await worn(ui)).toEqual(sayAll(onlyMini))
  await go(ui, cards[2]?.key ?? '', 'for-him', cards[1]?.key ?? '')
  expect(await worn(ui)).toEqual(sayAll(mixed))
  expect(await starOf(ui)).toBe('★ Remove from favourites')
  await go(ui, 'star')
  expect(await starOf(ui)).toBe('☆ Save this look')
  expect((await buttons(ui, 'saved')).map(({ key }) => key)).toEqual([cards[0]?.key, cards[2]?.key])
  await ui.unmount()
})

test('it follows what is changed elsewhere', async ($, on) => {
  engine(on)
  const ui = await $.ui.mount(window('desktop'))
  const other = await $.ui.mount(window('vscode'))
  await go(other, `crew-${second[0]}`)
  expect(await worn(ui)).toEqual(sayAll(crew(second)))
  expect(await marked(ui)).toEqual([`crew-${second[0]}`])
  expect(await starOf(ui)).toBe('☆ Save this look')
  await go(other, 'star')
  expect(await starOf(ui)).toBe('★ Remove from favourites')
  await go(other, 'star', 'undress-all')
  expect(await marked(ui)).toEqual([])
  expect(await starOf(ui)).toBeUndefined()
  await ui.unmount()
  await other.unmount()
})

test('something that is no longer there is left out, whatever it was called', async ($, on) => {
  engine(on)
  const old: Everyone = { him: { hat: 'gone', clothes: 'constructor' }, minis: [{ accessory: 'toString' }, {}, {}, {}, {}] }
  on('state.get', (_, e, next) => (['worn', 'outfit'].includes(e.key) ? { value: { value: old, version: 1 } } : e.key === 'favourites' ? { value: { value: [old], version: 1 } } : next(e)))
  const ui = await $.ui.mount(window('desktop'))
  expect(await worn(ui)).toEqual(sayAll(NOBODY))
  expect(await ui.findAll({ type: 'Svg' })).toHaveLength(PEOPLE.length + crews.length)
  await ui.unmount()
})

test('the cards fill the pane at any width without one being pushed off, and as a widget there is only the team', async ($, on) => {
  engine(on)
  for (const columns of [9, 12, 20, 27, 39, 45, 61, 62, 67, 72, 90, 140]) {
    const ui = await $.ui.mount(window('desktop', columns))
    for (const tab of ['crews', 'hat']) {
      await go(ui, `tab-${tab}`)
      const widths = (await ui.findAll({ type: 'Box' })).filter(({ props }) => props.borderStyle === 'round' && props.width !== undefined).map(({ props }) => Number(props.width))
      const [width = 0] = widths
      const many = Math.floor((columns + 0.75) / (width + 0.75))
      expect(new Set(widths).size).toBe(1)
      expect([columns, tab, width > 0 && width <= columns, many >= 1]).toEqual([columns, tab, true, true])
      // What is left over at the end of a row is too little to see, unless there is room for only a few wide ones.
      if (columns >= 39) expect([columns, tab, columns - (many * (width + 0.75) - 0.75) < 0.2]).toEqual([columns, tab, true])
    }
    await ui.unmount()
  }
  const widget = await $.ui.mount(window('desktop', 28, 'widget'))
  expect(await widget.findAll({ type: 'Button' })).toEqual([])
  expect(await widget.findAll({ type: 'Svg' })).toHaveLength(1)
  await widget.unmount()
})

test('whatever has an edge says how much room there is inside it on every side, or the app takes some and squeezes what is in it', async ($, on) => {
  engine(on)
  for (const columns of [39, 67]) {
    const ui = await $.ui.mount(window('desktop', columns))
    const edges = async (what: string): Promise<void> => {
      const boxes = (await ui.findAll({ type: 'Box' })).filter(({ props }) => props.borderStyle !== undefined)
      expect([what, boxes.length > 0]).toEqual([what, true])
      for (const { props } of boxes) {
        const across = props.padding ?? props.paddingX
        const down = props.padding ?? props.paddingY ?? (props.paddingTop !== undefined && props.paddingBottom)
        expect([columns, what, typeof across, typeof down]).toEqual([columns, what, 'number', 'number'])
      }
    }
    await go(ui, 'side-outfits')
    for (const tab of TABS) {
      await go(ui, `tab-${tab}`)
      await edges(tab)
    }
    await go(ui, 'tab-schedule')
    await edges('nothing scheduled')
    await go(ui, 'plan-add')
    await edges('its looks')
    await go(ui, `look-${first[0]}`, 'plan-which-some')
    await edges('its time')
    await go(ui, 'plan-save')
    await edges('its list')
    for (const { key = '' } of await buttons(ui, 'plan-remove')) await go(ui, key)
    await go(ui, 'side-animations', 'kind-idle', 'kind-message')
    await edges('animations')
    await ui.unmount()
  }
})

test('every tab can be drawn on every surface, with keys and names of their own, and is small enough to send', async ($, on) => {
  engine(on)
  for (const surface of ['desktop', 'terminal', 'vscode', 'mobile'] as const) {
    const ui: Ui & { drawn: () => Promise<unknown>; unmount: () => Promise<void> } = await $.ui.mount(window(surface))
    await go(ui, 'tab-crews', `crew-${first[0]}`, 'star', `crew-${second[0]}`, 'star')
    for (const tab of TABS) {
      await ui.press({ key: `tab-${tab}` })
      const found = await ui.findAll({ type: 'Button' })
      const keys = found.map(({ key }) => key)
      expect([surface, tab, keys.length - new Set(keys).size]).toEqual([surface, tab, 0])
      expect(found.every(one => labelOf(one).trim() !== '' && (one.key?.length ?? 999) <= 256)).toBe(true)
      expect(JSON.stringify(await ui.drawn()).length < 400_000).toBe(true)
      if (surface !== 'desktop') expect(await ui.findAll({ type: 'Svg' })).toEqual([])
    }
    // The stars and everything else go back to how they were, so the next one starts afresh. It works there too, as a list.
    await go(ui, 'tab-crews', 'star', `crew-${first[0]}`, 'star', 'undress-all')
    expect(await ui.find({ key: 'undress-all' })).toBeUndefined()
    await ui.unmount()
  }
})

test('a Claude Code whose buttons can not hold pictures gets the lists, and they work just the same', async ($, on) => {
  let base: string | undefined
  on('session.version', () => ({ value: { version: base ?? 'unknown', ...(base !== undefined && { base }) } }) as never)
  engine(on)
  for (const [is, hasPictures] of [['2.1.334', false], ['2.1.336', false], ['2.0.999', false], ['2.1.337', true], ['2.1.358', true], ['2.2.0', true], ['3.0.1', true], ['2.1.340-dev', true], [undefined, true]] as const) {
    base = is
    const ui = await $.ui.mount(window('desktop'))
    await go(ui, 'tab-crews')
    const labels = async (): Promise<(string | undefined)[]> => (await buttons(ui, 'crew')).filter(({ key }) => key === `crew-${first[0]}`).map(labelOf)
    const off = await labels()
    expect(off).toEqual([first[1].name])
    expect([is, (await ui.findAll({ type: 'Svg' })).length > 0]).toEqual([is, hasPictures])
    await go(ui, `crew-${first[0]}`)
    expect([is, await labels()]).toEqual([is, [hasPictures ? `${first[1].name}, on now` : `${first[1].name} (on)`]])
    await go(ui, 'undress-all')
    expect(await labels()).toEqual(off)
    await ui.unmount()
  }
})
