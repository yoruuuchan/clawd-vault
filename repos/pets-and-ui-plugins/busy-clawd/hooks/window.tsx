import { atom, read, update } from 'claude-code'
import type { EngineInterface, On } from 'claude-code'

import type { Everyone, Look, Shown } from '../types'
import { cells, inked } from './cells'
import type { Run, Style } from './cells'
import { favouritesNow, forgetLook, isSameEveryone, pickedNow, saveLook, SEASONAL, wearOn, wornNow } from './closet'
import { CREWS } from './crews'
import { drawLines, drawPlanner, listLines, listPlanner, planner, stayAt } from './planner'
import { drawPlaybill, drawSettings, listPlaybill, listSettings, marked, playbill } from './playbill'
import { BLUE, body, CLAY, eyes, GOLD, GREEN, INK, LEFT, legs, miniEyes, paint, pick, r, RED, stub } from './pixels'
import type { Part } from './pixels'
import { miniLegs, ownHat, worn } from './minis'
import { frame } from './scenes'
import { settingsNow } from './settings'
import { styleHere, terminal } from './terminal'
import { dressOver, scheduledNow } from './timetable'
import { dress, sew, WARDROBE } from './wardrobe'

/**
 * His wardrobe, a pane beside the chat. It has two sides. One is what they wear: the whole team as it is now, and under that
 * everything there is to put on, for all of them or for the one who is selected. The other is what he does: how many of the
 * minis may be about, whether he always moves, and a tick for each of his animations.
 */

const PANE = 'wardrobe'
/**
 * Opens it, and answers whether there was anywhere to. Open already, it only comes to the front. In a terminal it takes the
 * keys, unless there is something in the message box, and Escape closes it. All of it is twelve rows there, and Claude Code
 * leaves him room on top of it.
 */
export async function openWardrobe($: EngineInterface): Promise<boolean> {
  const { isPlaced } = await $.ui.open({ id: PANE, title: 'Clawd’s wardrobe', ...(terminal.isHere ? { columns: 40, rows: 12, focus: true, closeOnEscape: true } : { columns: 72 }) })

  return isPlaced
}

// ---- What they have on ----

const NOBODY: Everyone = { him: {}, minis: [{}, {}, {}, {}, {}] }
/**
 * Has them wear something else, worked out from what they have on by then and not from what was drawn. A single thing that is
 * put on over a scheduled look goes again with that look, and isn't added to what was picked before. The hat of the season,
 * which nobody picked, goes with the first thing that is picked or taken off, unless that is this very hat.
 */
async function change($: EngineInterface, how: (now: Everyone) => Everyone, isThing = false): Promise<void> {
  const [now, own, scheduled] = await Promise.all([wornNow($), pickedNow($), scheduledNow($)])
  const next = how(now)
  if (own.isUnpicked === true && scheduled === undefined) return wearOn($, next.him.hat === SEASONAL.him.hat ? how(own) : next)
  const isOwn = (who: number): boolean => idOf(lookOf(now, who)) === idOf(lookOf(own, who))
  const picked = isThing ? SEATS.reduce((all, who) => (isOwn(who) ? withLook(all, who, lookOf(next, who)) : all), own) : how(own)
  const isChoice = !isSameEveryone(picked, own) || (own.isUnpicked === true && !isThing)
  if (!isChoice && !isSameEveryone(picked, next)) await dressOver($, next)
  else await wearOn($, picked, next)
}

type Slot = keyof Look
/** Every single thing by slot, in the order it hangs in. */
export const RACKS: { readonly [slot in Slot]-?: { readonly [id: string]: { readonly name: string } } } = WARDROBE
const SLOTS = ['hat', 'clothes', 'accessory'] as const
/** What there is of a look. Something kept by another version may not be there any more. */
const partsOf = (look: Look): { slot: Slot; id: string; name: string }[] =>
  SLOTS.flatMap(slot => {
    const id = look[slot] ?? ''
    const thing = Object.hasOwn(RACKS[slot], id) ? RACKS[slot][id] : undefined

    return thing === undefined ? [] : [{ slot, id, name: thing.name }]
  })
const namesOf = (look: Look): string[] => partsOf(look).map(({ name }) => name)
/** The same for two that are the same, whatever order they were put on in. */
const idOf = (look: Look): string => SLOTS.map(slot => look[slot] ?? '').join('.')
const idOfAll = ({ him, minis }: Everyone): string => [him, ...minis].map(idOf).join('/')
const NOTHING = idOf({})

/** Who is being dressed: him, or the mini with this number, from 1. */
const lookOf = ({ him, minis }: Everyone, who: number): Look => (who === 0 ? him : (minis[who - 1] ?? {}))
const SEATS = [0, 1, 2, 3, 4, 5]
const titleOf = (who: number): string => (who === 0 ? 'Clawd' : `Mini ${who}`)
const withLook = ({ him, minis }: Everyone, who: number, look: Look): Everyone => {
  const [a, b, c, d, e] = minis.map((one, i) => (i === who - 1 ? look : one))

  return { him: who === 0 ? look : him, minis: [a ?? {}, b ?? {}, c ?? {}, d ?? {}, e ?? {}] }
}
/** A look with this in its slot instead of what was there, or without it if it is what was there. */
const withThis = (look: Look, slot: Slot, id: string): Look => {
  const { [slot]: before, ...rest } = look

  return before === id ? rest : { ...rest, [slot]: id }
}

// ---- Their pictures ----

/** Him, standing, with this on. */
const standing = (look: Look): readonly Part[] => {
  Object.assign(paint, { parts: [], origin: LEFT, drop: 0, isBlinking: false, window: undefined, into: 1, lean: 0, shrug: 0, turned: 0 })
  dress(look)
  legs(12, 44)
  stub(8, 36)
  stub(35, 36, true)
  body(12, 28)
  eyes(16, 32, 'open', 14)
  sew()
  dress()

  return paint.parts
}
/** Where the middle of his feet is in what is drawn of him, and how far around that anything of his can be. */
const [FEET_X, FEET_Y, REACH, TALL] = [36, 48, 26, 40]
/** Someone, drawn around the middle of the feet, and how far he goes to either side and up. */
type Figure = { shapes: string; wide: number; high: number }

/**
 * What was drawn, in as few shapes as there are: one for each color, of only what shows of it. Everything is drawn in halves
 * of his pixels, so that is what it is worked out in.
 */
const figureOf = (parts: readonly Part[], feet = FEET_X, reach = REACH, tall = TALL): Figure => {
  const [across, down] = [reach * 4, tall * 2]
  const inks = ['']
  const dots = new Uint8Array(across * down)
  for (const [x, y, w, h, color] of parts) {
    let ink = inks.indexOf(color)
    if (ink === -1) ink = inks.push(color) - 1
    const [left, top] = [(x - feet + reach) * 2, (y - FEET_Y + tall) * 2]
    const [from, to, end] = [Math.max(0, left), Math.min(across, left + w * 2), Math.min(down, top + h * 2)]
    if (from < to) for (let j = Math.max(0, top); j < end; j++) dots.fill(ink, j * across + from, j * across + to)
  }
  const shapes = inks.map(() => '')
  // The same run in one row after another is one piece. Each is known by its two ends and its color, and has the row it began in.
  let above = new Map<number, number>()
  for (let j = 0; j <= down; j++) {
    const here = new Map<number, number>()
    for (let i = 0, end = 0; j < down && i < across; i = end) {
      const ink = dots[j * across + i] ?? 0
      for (end = i + 1; end < across && dots[j * across + end] === ink; ) end += 1
      const run = (i * 1024 + end) * 256 + ink
      if (ink > 0) here.set(run, above.get(run) ?? j)
    }
    above.forEach((from, run) => {
      const [left, wide] = [run >> 18, ((run >> 8) & 1023) - (run >> 18)]
      if (!here.has(run)) shapes[run & 255] += `M${left - reach * 2} ${from - tall * 2}h${wide}v${j - from}h-${wide}z`
    })
    above = here
  }

  return {
    shapes: shapes.map((shape, ink) => (shape === '' ? '' : `<path fill="${inks[ink]}" d="${shape}"/>`)).join(''),
    wide: Math.max(...parts.map(([x, , w]) => Math.max(feet - x, x + w - feet))),
    high: Math.max(...parts.map(([, y]) => FEET_Y - y)),
  }
}

/** Everyone in every look, worked out the first time it is shown. */
const drawn = new Map<string, Figure>()
const MOST_DRAWN = 600
const once = (key: string, draw: () => Figure): Figure => {
  const before = drawn.get(key)
  if (before !== undefined) return before
  if (drawn.size >= MOST_DRAWN) drawn.clear()
  const figure = draw()
  drawn.set(key, figure)

  return figure
}
const himIn = (look: Look): Figure => once(idOf(look), () => figureOf(standing(look)))
/** A mini, standing, at its real size, with its own left side at `origin`. */
const miniStanding = (look: Look, who: number, origin = 0): readonly Part[] => {
  Object.assign(paint, { parts: [], origin, drop: 0, isBlinking: false, window: undefined, into: 1, lean: 0, shrug: 0, turned: 0 })
  const has = worn(look)
  miniLegs(0)
  ;[0, 12].forEach(x => {
    // Its left arm only just shows, and drawn coarsely its right one wouldn't.
    r(x > 0 && paint.isCoarse ? 13 : x, 41, 2, 2, CLAY)
    has?.arm(x, 41, x > 0)
  })
  r(1, 37, 12, 9, CLAY)
  if (has === undefined) ownHat(1, 37, pick([GOLD, GREEN, BLUE, RED, '#ee8fb4'], who - 1))
  else has.body(1, 37, 46)
  has?.face(4, 39)
  miniEyes().forEach(x => r(x, 39, 1, 2, INK))

  return paint.parts
}
const miniIn = (look: Look, who: number): Figure => once(`mini/${idOf(look) === NOTHING ? who : idOf(look)}`, () => figureOf(miniStanding(look, who), 7))
/** What is drawn, in characters, for a terminal. Nothing of him reaches the top row. */
const inCharacters = (draw: () => readonly Part[], style: Style): Run[][] => {
  Object.assign(paint, { isCoarse: true, isCoarsest: style === 'quarters' })
  const parts = draw()
  Object.assign(paint, { isCoarse: false, isCoarsest: false })

  return cells(parts, 0, style, terminal.isPlain).slice(1)
}
/** Him at a computer, which looks quite different made of one thing or the other. Just standing there he may not. */
const atWork = (): readonly Part[] => frame('code', 45, 0, { act: 'code', t: 45 }, undefined, 0, undefined, false, { isResting: true })

type Picture = { source: string; width: number; height: number }
/** Part of a drawing, in his pixels from the middle of his feet, and how large each of those is on the screen. */
type View = readonly [x: number, y: number, w: number, h: number]
const svgOf = (shapes: string, [x, y, w, h]: View, size: number): Picture => ({
  source: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${[x, y, w, h].map(n => Math.round(n * 200) / 100).join(' ')}" shape-rendering="crispEdges">${shapes}</svg>`,
  width: Math.round(w * size),
  height: Math.round(h * size),
})
/** His hats need his head, his clothes the rest of him, and a whole look all of him. */
const HEAD: View = [-18, -31, 36, 24]
const REST: View = [-18, -21, 36, 21]
const ALL: View = [-18, -31.5, 36, 31.5]
/** On most screens each of his pixels then comes out as a whole number of theirs. */
const CARD_SIZE = 8 / 3
/** Whoever reaches out of a view is seen from this much further away, in a picture as large. */
const FURTHER = 4 / 3
/** One of them alone. A mini is shown at twice its size, so that it fills the same place, but for being a little taller. */
const alone = (who: number, look: Look, [x, top, w, down]: View, size: number): Picture => {
  const { shapes, wide, high } = who === 0 ? himIn(look) : miniIn(look, who)
  const [scale, more] = who === 0 ? [1, 0] : [2, 2]
  const [y, h] = [top - more, down + more]
  const by = (wide * scale > w / 2 || high * scale > -y ? FURTHER : 1) / scale

  return svgOf(shapes, [x * by, y * by, w * by, h * by], size / by)
}

/** Part of any other drawing, by where it is in that. */
const pictureOf = (key: string, draw: () => readonly Part[], [x, y, w, h]: View, size: number): Picture => {
  const middle = x + w / 2

  return svgOf(once(`act/${key}`, () => figureOf(draw(), middle, Math.ceil(w / 2), FEET_Y)).shapes, [-w / 2, y - FEET_Y, w, h], size)
}

/** All six: him, and his minis in front of him. */
const ROOM = 17
const PHOTO: View = [-44, -31.5, 88, 47.5]
const photoOf = ({ him, minis }: Everyone, size: number): Picture =>
  svgOf(`${himIn(him).shapes}${minis.map((look, i) => `<g transform="translate(${(i - 2) * ROOM * 2} 32)">${miniIn(look, i + 1).shapes}</g>`).join('')}`, PHOTO, size)

// ---- What hangs in it ----

const TABS = [
  ['favourites', 'Favourites'],
  ['crews', 'Teams'],
  ['sets', 'Sets'],
  ['hat', 'Hats'],
  ['clothes', 'Clothes'],
  ['accessory', 'Accessories'],
  ['schedule', 'Schedule'],
] as const
const PARTS = [
  ['everyone', 'Everyone'],
  ['him', 'Just Clawd'],
  ['minis', 'Just the minis'],
] as const
const shown = atom({ plugin: 'busy-clawd', key: 'window' } as const, { tab: 'crews', who: 0, part: 'everyone' } as Shown)

type Card = { key: string; name: string; isOn: boolean; picture: Picture; wear: (now: Everyone) => Everyone; isThing?: boolean }
const crewCard = (key: string, name: string, crew: Everyone, now: Everyone, part: Shown['part'], size: number): Card => ({
  key,
  name,
  isOn: idOfAll(crew) === idOfAll(now),
  picture: photoOf(crew, size),
  wear: before => ({ him: part === 'minis' ? before.him : crew.him, minis: part === 'him' ? before.minis : crew.minis }),
})
/** What a saved look is called: the crew it is, or else what he has on. */
const nameOf = (everyone: Everyone): string =>
  idOfAll(everyone) === idOfAll(NOBODY)
    ? 'Nothing on'
    : (Object.values(CREWS).find(crew => idOfAll(crew) === idOfAll(everyone))?.name ?? (namesOf(everyone.him).slice(0, 2).join(', ') || 'Just the minis'))
/** Every different look in the crews for him or for a mini. A crew whose minis aren't all alike has its number on each. */
const setsFor = (who: number): { key: string; name: string; look: Look }[] => {
  const seen = new Set<string>()

  return Object.entries(CREWS).flatMap(([id, { name, him, minis }]) => {
    const looks = (who === 0 ? [him] : minis).filter(look => !seen.has(idOf(look)) && seen.add(idOf(look)))

    return looks.map((look, i) => ({ key: `set-${id}-${i}`, name: looks.length > 1 ? `${name} ${i + 1}` : name, look }))
  })
}
const cardsOf = (now: Everyone, favourites: readonly Everyone[], { tab, who, part }: Shown, photoSize: number): Card[] => {
  if (tab === 'favourites') return favourites.map(one => crewCard(`saved-${idOfAll(one)}`, nameOf(one), one, now, part, photoSize))
  if (tab === 'schedule') return []
  if (tab === 'crews') return Object.entries(CREWS).map(([id, crew]) => crewCard(`crew-${id}`, crew.name, crew, now, part, photoSize))
  const look = lookOf(now, who)
  if (tab === 'sets')
    return setsFor(who).map(({ key, name, look: set }) => ({
      key,
      name,
      isOn: idOf(set) === idOf(look),
      picture: alone(who, set, ALL, CARD_SIZE),
      wear: before => withLook(before, who, set),
    }))

  return Object.entries(RACKS[tab]).map(([id, { name }]) => ({
    key: `${tab}-${id}`,
    name,
    isOn: look[tab] === id,
    picture: alone(who, { [tab]: id }, tab === 'hat' ? HEAD : REST, CARD_SIZE),
    wear: before => withLook(before, who, withThis(lookOf(before, who), tab, id)),
    isThing: true,
  }))
}

// ---- The window ----

/** How wide a card is at least, with one of them on it or all six, and what is between two cards, in columns. */
const [ONE, SIX, SIX_NARROW, GAP] = [12.4, 21.6, 15, 0.75]
/** As many cards as fit next to each other, and how wide that makes each. A hair less than all there is, so none is pushed off. */
const cardWidth = (columns: number, least: number): number => {
  const many = Math.max(1, Math.floor((columns + GAP) / (least + GAP)))

  return Math.min(least * 1.6, Math.floor(((columns + GAP) / many - GAP) * 100 - 1) / 100)
}
/** A long name goes on two lines, broken as near its middle as it can be. */
const linesOf = (name: string, width: number): string[] => {
  if (name.length <= width * 1.3) return [name]
  const middle = name.length / 2
  const at = [...name.matchAll(/ /g)].map(({ index }) => index).sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0]

  return at === undefined ? [name] : [name.slice(0, at), name.slice(at + 1)]
}
/** The two sides, and what is asked for by each. */
const SIDES = [
  ['outfits', 'Outfits', false],
  ['animations', 'Animations', true],
] as const
/** Under this many columns the team stands in two rows, and the first tab is only its star. */
const NARROW = 65
const CLEAR = '#00000000'

/** Draws the window whenever it is open. */
/** The first Claude Code whose buttons can have pictures in them. An older one would draw nothing at all. */
const PICTURES = [2, 1, 337] as const
async function hasPictures($: EngineInterface): Promise<boolean> {
  const { base } = await $.session.version().catch(() => ({ base: undefined }))
  const [one = 0, two = 0, three = 0] = (/^\d+\.\d+\.\d+/.exec(base ?? '')?.[0] ?? '').split('.').map(Number)
  if (one === 0) return true
  const [major, minor, patch] = PICTURES

  return one !== major ? one > major : two !== minor ? two > minor : three >= patch
}

export function hangWardrobe(on: On): void {
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const now = await wornNow($)
    const favourites = await favouritesNow($)
    const view = await read($, shown)
    const { tab, who, part, isActing = false } = view
    const show = (next: Partial<Shown>) => () => update($, shown, before => ({ ...before, ...next }))
    const look = lookOf(now, who)
    const names = namesOf(look).join(', ') || 'nothing on'
    const isAnyoneDressed = [now.him, ...now.minis].some(one => idOf(one) !== NOTHING)
    const isSaved = favourites.some(one => idOfAll(one) === idOfAll(now))
    const undress = `Undress ${who === 0 ? 'Clawd' : `mini ${who}`}`
    const star = isSaved ? '★ Remove from favourites' : '☆ Save this look'
    const keepOrDrop = async (): Promise<void> => {
      await (isSaved ? forgetLook($, now) : saveLook($, now))
      // There may be one more or one less before it now, and what comes after it is to undress.
      void stayAt($, 'star')
    }
    const columns = e.props.bodyColumns
    const isNarrow = columns < NARROW
    const cards = cardsOf(now, favourites, view, isNarrow ? 4 / 3 : 2)
    const isForAll = tab === 'favourites' || tab === 'crews'
    const isPlanning = tab === 'schedule'
    const plans = await planner($, now, favourites, nameOf)
    const none = 'None yet. Dress them up and press ☆ Save this look.'
    const turnOver = (kind: string) => update($, shown, ({ open = [], ...before }) => ({ ...before, open: open.includes(kind) ? open.filter(one => one !== kind) : [...open, kind] }))
    const folds = isActing ? await playbill($, view.open ?? [], turnOver) : []
    const settings = isActing ? await settingsNow($, e.surface === 'terminal') : []

    // They aren't drawn anywhere else, so there it is only lists.
    if (e.surface !== 'desktop' || !(await hasPictures($))) {
      const { Box, Button, Text } = $.ui.resolve(e)
      const { isFocused, placement } = e.props
      const isTerminal = e.surface === 'terminal'
      const isInline = isTerminal && placement === 'inline'
      const keepOrUndress = (
        <Box {...(isInline ? { flexWrap: 'wrap', columnGap: 2 } : { flexDirection: 'column' })} marginTop={isTerminal ? 1 : 0}>
          {isAnyoneDressed && <Button key="star" plain label={star} onPress={keepOrDrop} />}
          {/* In a terminal it stays when it is done, or a second Enter would undress everyone. */}
          {(isTerminal ? isAnyoneDressed : idOf(look) !== NOTHING) && <Button key="undress" plain label={undress} onPress={() => change($, before => withLook(before, who, {}))} />}
          {isAnyoneDressed && <Button key="undress-all" plain label="Undress everyone" onPress={() => wearOn($, NOBODY)} />}
        </Box>
      )
      // Beside the chat it is in front of him, and there is room to show whom it dresses, or what he is made of. Above the message box he stands on top of it.
      const rows = isTerminal && placement === 'dock' ? inCharacters(isActing ? atWork : () => (who === 0 ? standing(look) : miniStanding(look, who, 18)), await styleHere($)) : []
      const picture = rows.map(row => (
        <Box height={1}>
          {row.map(inked).map(({ text, ...colors }) => (
            <Text {...colors}>{text}</Text>
          ))}
        </Box>
      ))
      const top = (
        <Box flexDirection="column">
          {isTerminal && <Text dimColor>{isFocused ? 'Tab: next  Enter: pick  Esc: close' : 'Click, or press ctrl+x tab for the keys'}</Text>}
          <Box flexWrap="wrap" columnGap={2} marginBottom={rows.length > 0 && !isActing ? 0 : 1}>
            {SIDES.map(([id, title, isIt]) => (
              <Button key={`side-${id}`} plain label={marked(title, isIt === isActing)} onPress={show({ isActing: isIt })} />
            ))}
          </Box>
        </Box>
      )
      if (isActing) {
        return (
          <Box flexDirection="column">
            {top}
            {listSettings({ Box, Button, Text }, settings, isTerminal, isInline)}
            {picture}
            {listPlaybill({ Box, Button, Text }, folds, isTerminal)}
          </Box>
        )
      }

      return (
        <Box flexDirection="column">
          {top}
          {picture}
          <Box flexWrap="wrap" columnGap={2} marginTop={rows.length > 0 ? 1 : 0}>
            {SEATS.map(one => (
              <Button key={`who-${one}`} plain label={marked(titleOf(one), one === who)} onPress={show({ who: one })} />
            ))}
          </Box>
          <Text>
            {titleOf(who)}: {names}
          </Text>
          {plans.lines.length > 0 && listLines({ Box, Button, Text }, plans)}
          {!isTerminal && keepOrUndress}
          <Box flexWrap="wrap" columnGap={2} marginTop={1}>
            {TABS.map(([id, title]) => (
              <Button key={`tab-${id}`} plain label={marked(title, id === tab)} onPress={show({ tab: id })} />
            ))}
          </Box>
          {isForAll && (
            <Box flexWrap="wrap" columnGap={2}>
              {PARTS.map(([id, title]) => (
                <Button key={`for-${id}`} plain label={marked(title, id === part)} onPress={show({ part: id })} />
              ))}
            </Box>
          )}
          {isPlanning ? (
            listPlanner({ Box, Button, Text }, plans)
          ) : (
            <Box {...(isInline ? { flexWrap: 'wrap', columnGap: 2 } : { flexDirection: 'column' })} marginTop={1}>
              {cards.length === 0 && <Text dimColor>{none}</Text>}
              {cards.map(({ key, name, isOn, wear, isThing }) => (
                <Button key={key} plain label={marked(name, isOn)} onPress={() => change($, wear, isThing)} />
              ))}
            </Box>
          )}
          {/* These come and go, and a terminal goes by how many buttons come before the one that has the keys. */}
          {isTerminal && keepOrUndress}
        </Box>
      )
    }

    const { Box, Button, Svg, Text } = $.ui.resolve(e)
    if (e.props.placement === 'widget') {
      return (
        <Box flexDirection="column" alignItems="center">
          <Svg {...photoOf(now, 2)} alt="Clawd and his minis" />
        </Box>
      )
    }

    const size = isNarrow ? 3 : 4
    const width = cardWidth(columns, isForAll ? (isNarrow ? SIX_NARROW : SIX) : ONE)
    const person = (one: number) => {
      const wears = lookOf(now, one)

      return (
        <Button
          key={`who-${one}`}
          plain
          label={`${titleOf(one)}, ${namesOf(wears).join(', ') || 'nothing on'}${one === who ? ', being dressed' : ''}`}
          onPress={show({ who: one })}
        >
          <Box flexDirection="column" alignItems="center">
            <Svg {...(one === 0 ? alone(0, wears, [-22, -31.5, 44, 31.5], size) : alone(one, wears, ALL, size / 2))} alt="" />
            <Box width={one === 0 ? 8 : 4} height={0.1} marginTop={0.8} backgroundColor={one === who ? 'claude' : CLEAR} />
          </Box>
        </Button>
      )
    }

    const sides = (
      <Box marginBottom={1} justifyContent="center">
        <Box borderStyle="round" borderColor="subtle" padding={0} columnGap={0.25}>
          {SIDES.map(([id, title, isIt]) => (
            <Button key={`side-${id}`} plain label={isIt === isActing ? `${title}, showing` : title} onPress={show({ isActing: isIt })}>
              <Box borderStyle="round" borderColor={isIt === isActing ? 'claude' : CLEAR} paddingX={2} paddingY={0.15}>
                <Text weight="medium" dimColor={isIt !== isActing}>
                  {title}
                </Text>
              </Box>
            </Button>
          ))}
        </Box>
      </Box>
    )
    if (isActing) {
      return (
        <Box flexDirection="column">
          {sides}
          {drawSettings({ Box, Button, Text }, settings, isNarrow)}
          {drawPlaybill({ Box, Button, Svg, Text }, { pictureOf, cardWidth, linesOf, columns, isNarrow }, folds)}
        </Box>
      )
    }

    return (
      <Box flexDirection="column">
        {sides}
        <Box flexWrap="wrap" justifyContent="center" alignItems="flex-end" rowGap={0.5}>
          {person(0)}
          <Box flexWrap="wrap" justifyContent="center" alignItems="flex-end">{SEATS.slice(1).map(person)}</Box>
        </Box>
        <Box marginTop={1} justifyContent="center">
          <Text>
            <Text weight="medium">{titleOf(who)}</Text>
            <Text dimColor>{`  ${names}`}</Text>
          </Text>
        </Box>
        {plans.lines.length > 0 && drawLines({ Box, Button, Svg, Text }, plans)}
        <Box marginTop={0.5} minHeight={isNarrow ? 2.4 : 1.2} flexWrap="wrap" justifyContent="center" alignItems="flex-start" columnGap={1.5} rowGap={0.4}>
          {isAnyoneDressed && <Button key="star" plain dimColor label={star} onPress={keepOrDrop} />}
          {isAnyoneDressed && (
            <Box flexWrap="wrap" justifyContent="center" columnGap={1.5} rowGap={0.4}>
              {idOf(look) !== NOTHING && <Button key="undress" plain dimColor label={undress} onPress={() => change($, before => withLook(before, who, {}))} />}
              <Button key="undress-all" plain dimColor label="Undress everyone" onPress={() => wearOn($, NOBODY)} />
            </Box>
          )}
        </Box>
        <Box marginTop={1.5} marginBottom={1.5} flexWrap="wrap" justifyContent="center" gap={0.25}>
          {TABS.map(([id, title]) => (
            <Button key={`tab-${id}`} plain label={id === tab ? `${title}, showing` : title} onPress={show({ tab: id })}>
              <Box flexDirection="column" paddingX={isNarrow ? 0.9 : 1.25} paddingTop={0.6}>
                <Text dimColor={id !== tab} weight="medium">
                  {isNarrow && id === 'favourites' ? '★' : title}
                </Text>
                <Box height={0.1} marginTop={0.6} backgroundColor={id === tab ? 'claude' : CLEAR} />
              </Box>
            </Button>
          ))}
        </Box>
        {isForAll && cards.length > 0 && (
          <Box marginBottom={1} justifyContent="center" gap={0.5}>
            {PARTS.map(([id, title]) => (
              <Button key={`for-${id}`} plain label={id === part ? `${title}, chosen` : title} onPress={show({ part: id })}>
                <Text size="footnote" dimColor={id !== part} weight={id === part ? 'medium' : 'regular'}>
                  {title}
                </Text>
              </Button>
            ))}
          </Box>
        )}
        {isPlanning && drawPlanner({ Box, Button, Svg, Text }, { photoOf, cardWidth, linesOf, columns, isNarrow }, plans)}
        {!isPlanning && cards.length === 0 && (
          <Box justifyContent="center">
            <Text dimColor>{none}</Text>
          </Box>
        )}
        <Box flexWrap="wrap" gap={GAP}>
          {cards.map(({ key, name, isOn, picture, wear, isThing }) => (
            <Button key={key} plain label={isOn ? `${name}, on now` : name} onPress={() => change($, wear, isThing)}>
              <Box width={width} flexDirection="column" alignItems="center" borderStyle="round" borderColor={isOn ? 'claude' : CLEAR} paddingX={0} paddingTop={0.8} paddingBottom={0.6}>
                <Svg {...picture} alt="" />
                <Box flexDirection="column" alignItems="center" marginTop={0.6}>
                  {linesOf(name, width).map(line => (
                    <Text size="caption" dimColor={!isOn} wrap="truncate-end">
                      {line}
                    </Text>
                  ))}
                </Box>
              </Box>
            </Button>
          ))}
        </Box>
      </Box>
    )
  })
}
