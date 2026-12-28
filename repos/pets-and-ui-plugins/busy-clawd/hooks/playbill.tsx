import type { Elements, EngineInterface } from 'claude-code'

import { ARRIVE } from './arrivals'
import { choose, chosenNow } from './choices'
import { IDLE } from './idles'
import { fliesFor, LETTER, MESSAGE, thrownFrom } from './mail'
import type { Show } from './mail'
import { STILL_PAGE } from './nap'
import { CLAY, LEFT } from './pixels'
import type { Part } from './pixels'
import { asItCame, isTicked, tick, tickedOf, tickNone, tickOnly } from './repertoire'
import type { Chosen, Kind, Turn } from './repertoire'
import { CHEER, COMPUTER, computerAt, frame } from './scenes'
import type { Scene } from './scenes'
import type { Setting } from './settings'
import { SPENT } from './spent'
import { terminal } from './terminal'
import { SILLY } from './thoughts'

/**
 * The other side of his wardrobe: everything he can do, by the kind of moment it is for, with a tick beside each. What there
 * is on it is worked out once, and drawn twice: with pictures, and as a plain list.
 */

// ---- Every kind there is to tick ----

/** Part of a drawing: from where, how wide and how high, in his pixels. He has some room to his left in it. */
type View = readonly [x: number, y: number, w: number, h: number]
/** A kind, and a picture of him at each of it: what is drawn, how much of that is to be seen, and how large each of his pixels is, also in a narrow window. */
type Shelf = { kind: Kind; draw: (which: number, still: number) => Part[]; view: View; sizes: readonly [number, number] }
/** Right in the middle of it, unless it says otherwise. */
const stillOf = (turn: Turn & { lasts?: number }): number => turn.still ?? (turn.lasts ?? 0) / 2
/** On his feet with nothing beside him, and at a computer. */
const [ALONE, AT_WORK] = [[LEFT, 2, 46, 46], [LEFT, 0, 84, 48]] as const
/** Seen from the front, with his work beside him left out, a desk takes no more room than he does. */
const [FROM_THE_FRONT, BESIDE] = [COMPUTER.turns.findIndex(({ id }) => id === 'behind'), LEFT + 42] as const
const daft = (which: number, t: number): Part[] => {
  const isAtDesk = SILLY.turns[which]?.isAtDesk === true

  return frame(isAtDesk ? 'think' : 'ponder', t, FROM_THE_FRONT, WORK, undefined, 0, undefined, false, { silly: { which, t, into: 1 } }).filter(([x]) => !isAtDesk || x < BESIDE)
}
const WORK = { act: 'code', t: 45 } as const
const showing = (way: string, t: number): Show => ({ way, isGetting: false, age: t, t, over: 1, to: 0, isSeen: true, isSent: true })
const messaging = (which: number, t: number): Part[] => {
  const { id = '', flies } = MESSAGE.turns[which] ?? {}
  const reads = flies === true ? undefined : ({ how: 'face', age: 5, t: 5 } as const)
  const planes = flies === true ? [{ to: 0, t, flies: fliesFor(0), from: thrownFrom(computerAt(0).place, false), isDiving: false, place: 0 }] : []

  return frame('code', 45, 0, WORK, { helpers: [{ id: 0, age: 60, place: 0, ...(reads && { reads }) }], room: 1 }, 0, undefined, false, { isResting: true, show: showing(id, t), planes })
}
/** Out of usage, with the clock as it is halfway through the wait. */
const RESTING: readonly Scene[] = ['nap', 'spent', 'bar']
const resting = (which: number, t: number): Part[] => frame(RESTING[which] ?? 'nap', t, 2, { act: 'zeds', t: STILL_PAGE }, undefined, 0, undefined, false, { clock: { text: '16:05', gone: 0.5, up: 1 } })
/**
 * What there is in the window, from top to bottom. Whatever is added to the list of one of these is there by itself. A whole
 * new kind takes a line here.
 */
export const SHELVES: readonly Shelf[] = [
  { kind: ARRIVE, view: ALONE, sizes: [2, 2], draw: (which, t) => frame('idle', 0, 0, undefined, undefined, 0, undefined, false, { arriving: { which, t } }) },
  { kind: COMPUTER, view: AT_WORK, sizes: [2, 4 / 3], draw: which => frame('code', 45, which, WORK, undefined, 0, undefined, false, { isResting: true }) },
  { kind: SILLY, view: ALONE, sizes: [2, 2], draw: daft },
  { kind: MESSAGE, view: [0, 0, 134, 48], sizes: [4 / 3, 1], draw: messaging },
  { kind: LETTER, view: AT_WORK, sizes: [2, 4 / 3], draw: (which, t) => frame('reply', 45, 2, WORK, undefined, 0, undefined, false, { isResting: true, show: showing(LETTER.turns[which]?.id ?? '', t) }) },
  { kind: CHEER, view: ALONE, sizes: [2, 2], draw: (cheer, t) => frame('done', t, 0, undefined, undefined, 0, undefined, false, { cheer }) },
  { kind: IDLE, view: [LEFT + 5, 16, 44, 32], sizes: [2, 2], draw: (which, t) => frame('idle', 0, 0, undefined, undefined, 0, { which, t }) },
  { kind: SPENT, view: [0, 0, 96, 48], sizes: [2, 4 / 3], draw: resting },
]
/** Only what there is something to choose of. */
const isChoice = ({ kind }: Shelf): boolean => kind.turns.length > 1 || kind.mayBeNone === true

// ---- What there is on it ----

type Act = { key: string; label: string; press: () => Promise<void> }
/** One of a kind. `isOnly` is one that he does every time. */
type Card = { name: string; isOn: boolean; isOnly: boolean; which: number; flip: Act; only?: Act }
type Fold = { shelf: Shelf; title: string; when: string; count: string; isOpen: boolean; always?: string; note?: string; fold: Act; all: Act; none?: Act; cards: Card[] }
export type Playbill = readonly Fold[]

/** Everything on it, and what each thing does. The kinds in `open` are unfolded, and `turnOver` folds one or unfolds it. */
export async function playbill($: EngineInterface, open: readonly string[], turnOver: (kind: string) => Promise<unknown>): Promise<Playbill> {
  const chosen = await chosenNow($)

  return SHELVES.filter(isChoice).map(shelf => foldOf($, shelf, chosen, open.includes(shelf.kind.id), turnOver))
}
/** What it is called here. In a terminal it says so of one that he only does in the app. */
const nameHere = ({ name, isInApp }: Turn): string => (isInApp === true && terminal.isHere ? `${name} (in the app)` : name)
function foldOf($: EngineInterface, shelf: Shelf, chosen: Chosen, isOpen: boolean, turnOver: (kind: string) => Promise<unknown>): Fold {
  const { kind } = shelf
  const { id, title, when, turns } = kind
  const ticked = tickedOf(kind, chosen)
  const [only, other] = ticked
  const does = (key: string, label: string, how: (now: Chosen) => Chosen): Act => ({ key: `${key}-${id}`, label, press: () => choose($, how) })
  const isSingle = only !== undefined && other === undefined && turns.length > 1

  return {
    shelf,
    title,
    when,
    count: `${ticked.length} of ${turns.length}`,
    isOpen,
    ...(isSingle && { always: nameHere(only) }),
    ...(only === undefined ? { note: kind.without ?? '' } : isSingle && kind.mayBeNone !== true && { note: 'One always stays ticked.' }),
    fold: { key: `kind-${id}`, label: title, press: async () => void (await turnOver(id)) },
    all: does('all', turns.some(({ isExtra }) => isExtra === true) ? 'As it came' : 'All', now => asItCame(kind, now)),
    ...(kind.mayBeNone === true && { none: does('none', 'None', now => tickNone(kind, now)) }),
    cards: turns.map((turn, which) => {
      const isOn = ticked.includes(turn)

      return {
        name: nameHere(turn),
        isOn,
        isOnly: isSingle && isOn,
        which,
        // Another session may have ticked it by now.
        flip: does(`tick-${turn.id}`, turn.name, now => (isTicked(kind, turn, now) === isOn ? tick(kind, turn, now) : now)),
        ...(turns.length > 1 && { only: does(`only-${turn.id}`, 'Only this one', now => tickOnly(kind, turn, now)) }),
      }
    }),
  }
}

// ---- As a list ----

type Plain = Pick<Elements['terminal'], 'Box' | 'Button' | 'Text'>
export const marked = (name: string, isOn: boolean): string => (isOn ? `${name} (on)` : name)
/** The settings, which are above it. In a terminal there is more to say by some of them, and `isShort` leaves out what is under them. */
export const listSettings = ({ Box, Button, Text }: Plain, settings: readonly Setting[], isTerminal: boolean, isShort: boolean) =>
  settings.map(({ title, aside, hint, choices }) => [
    <Box flexWrap="wrap" columnGap={2}>
      <Text>{isTerminal && aside !== undefined ? `${title} ${aside}` : title}:</Text>
      {choices.map(({ key, name, isChosen, choose }) => (
        <Button key={key} plain label={marked(name, isChosen)} onPress={choose} />
      ))}
    </Box>,
    !isShort && hint !== undefined && <Text dimColor>{hint}</Text>,
  ])
/** The whole of it. Whatever is pressed, there are as many buttons before it as there were, or a terminal's keys would end up on another one. */
export const listPlaybill = ({ Box, Button, Text }: Plain, folds: Playbill, isNarrow: boolean) => (
  <Box flexDirection="column">
    {folds.map(({ title, when, count, isOpen, always, note, fold, all, none, cards }) => (
      <Box flexDirection="column" marginTop={1}>
        <Button key={fold.key} plain label={`${isOpen ? '▾' : '▸'} ${title}: ${count}`} onPress={fold.press} />
        <Text dimColor>{always === undefined ? when : `Every time: ${always}`}</Text>
        {isOpen && (
          <Box flexWrap="wrap" columnGap={2}>
            {[all, none].map(one => one !== undefined && <Button key={one.key} plain label={one.label} onPress={one.press} />)}
          </Box>
        )}
        {isOpen && isNarrow && cards.length > 1 && <Text dimColor>“only” means that one every time.</Text>}
        {isOpen && note !== undefined && <Text dimColor>{note}</Text>}
        {isOpen &&
          cards.map(({ name, isOn, flip, only }) => (
            <Box flexWrap="wrap" columnGap={2}>
              <Button key={flip.key} plain label={`[${isOn ? 'x' : ' '}] ${name}`} onPress={flip.press} />
              {only !== undefined && <Button key={only.key} plain dimColor label={isNarrow ? 'only' : only.label} onPress={only.press} />}
            </Box>
          ))}
      </Box>
    ))}
  </Box>
)

// ---- With pictures ----

type Picture = { source: string; width: number; height: number }
/** What the window lends: how something that was drawn becomes a picture, known by its key, how wide its cards are, and a long name on two lines. */
export type Lent = {
  pictureOf: (key: string, draw: () => readonly Part[], view: View, size: number) => Picture
  cardWidth: (columns: number, least: number) => number
  linesOf: (name: string, width: number) => string[]
  columns: number
  isNarrow: boolean
}
type Drawn = Pick<Elements['desktop'], 'Box' | 'Button' | 'Svg' | 'Text'>
const CLEAR = '#00000000'
/** Neither light nor dark, so that it shows on both. */
const EDGE = '#8a8780'
const faded = ({ source, ...size }: Picture): Picture => ({ source: source.replace('<svg ', '<svg opacity="0.35" '), ...size })
const icon = (size: number, inside: string): Picture => ({ source: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${inside}</svg>`, width: size, height: size })
const boxAt = (isOn: boolean): Picture =>
  icon(14, isOn ? `<rect width="16" height="16" rx="4" fill="${CLAY}"/><path d="M4 8.4 7 11.3 12.2 5" fill="none" stroke="#ffffff" stroke-width="2.2"/>` : `<rect x="1" y="1" width="14" height="14" rx="3.5" fill="none" stroke="${EDGE}" stroke-width="1.6"/>`)
const arrowAt = (isOpen: boolean): Picture => icon(12, `<path d="${isOpen ? 'M3 5.5 8 10.5 13 5.5' : 'M5.5 3 10.5 8 5.5 13'}" fill="none" stroke="${EDGE}" stroke-width="2"/>`)
/** How wide a column is, in pixels, and what a card has besides its picture. */
const [COLUMN, AROUND] = [8, 0.4] as const

/** The settings, which are above it, each with a few small words to choose from. */
export const drawSettings = ({ Box, Button, Text }: Pick<Drawn, 'Box' | 'Button' | 'Text'>, settings: readonly Setting[], isNarrow: boolean) =>
  settings.map(({ title, hint, more = '', choices }, i) => {
    const under = i === settings.length - 1 ? 1 : 0.4
    const says = isNarrow ? undefined : hint

    return [
      <Box marginBottom={says === undefined ? under : 0.3} flexWrap="wrap" justifyContent="center" columnGap={1.5} rowGap={0.4}>
        <Text size="footnote" dimColor>
          {title}
        </Text>
        {choices.map(({ key, name, isChosen, choose }) => (
          <Button key={key} plain label={`${title}: ${name}${isChosen ? ', chosen' : ''}`} onPress={choose}>
            <Text size="footnote" dimColor={!isChosen} weight={isChosen ? 'medium' : 'regular'}>
              {name}
            </Text>
          </Button>
        ))}
      </Box>,
      says !== undefined && (
        <Box marginBottom={under} justifyContent="center">
          <Text size="caption" dimColor>
            {says}
            {more}
          </Text>
        </Box>
      ),
    ]
  })

export const drawPlaybill = ({ Box, Button, Svg, Text }: Drawn, { pictureOf, cardWidth, linesOf, columns, isNarrow }: Lent, folds: Playbill) => {
  const picture = ({ kind, draw, view }: Shelf, which: number, size: number): Picture => {
    const turn = kind.turns[which]

    return pictureOf(`${kind.id}/${turn?.id}`, () => draw(which, turn === undefined ? 0 : stillOf(turn)), view, size)
  }
  const button = ({ key, label, press }: Act, title: string) => (
    <Button key={key} plain label={`${label}: ${title}`} onPress={press}>
      <Text size="footnote" dimColor>
        {label}
      </Text>
    </Button>
  )
  const inside = columns - 3.5

  return (
    <Box flexDirection="column" rowGap={0.5}>
      {folds.map(({ shelf, title, when, count, isOpen, always, note, fold, all, none, cards }) => {
        const size = shelf.sizes[isNarrow ? 1 : 0]
        const width = cardWidth(inside, (shelf.view[2] * size) / COLUMN + AROUND)
        const first = cards.find(({ isOn }) => isOn)
        const small = picture(shelf, first?.which ?? 0, shelf.view[3] > 40 ? 2 / 3 : 1)

        return (
          <Box flexDirection="column" borderStyle="round" borderColor={isOpen ? 'inactive' : 'subtle'} paddingX={1} paddingY={0.4}>
            <Button key={fold.key} plain label={`${title}, ${count}, ${isOpen ? 'unfolded' : 'folded'}`} onPress={fold.press}>
              <Box width={inside} alignItems="center" columnGap={1.25}>
                <Svg {...arrowAt(isOpen)} alt="" />
                {!isNarrow && (
                  <Box width={12} justifyContent="center">
                    <Svg {...(first === undefined ? faded(small) : small)} alt="" />
                  </Box>
                )}
                <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
                  <Text weight="medium">{title}</Text>
                  {always === undefined ? (
                    <Text size="footnote" dimColor>
                      {when}
                    </Text>
                  ) : (
                    <Text size="footnote" color="claude">{`Every time: ${always}`}</Text>
                  )}
                </Box>
                <Box flexShrink={0}>
                  <Text size="footnote" dimColor tabular>
                    {count}
                  </Text>
                </Box>
              </Box>
            </Button>
            {isOpen && (
              <Box marginTop={0.6} marginBottom={0.6} flexWrap="wrap" alignItems="center" columnGap={1.5}>
                {button(all, title)}
                {none !== undefined && button(none, title)}
                {note !== undefined && (
                  <Text size="footnote" dimColor>
                    {note}
                  </Text>
                )}
              </Box>
            )}
            {isOpen && (
              <Box flexWrap="wrap" gap={0.75}>
                {cards.map(({ name, isOn, isOnly, which, flip, only }) => {
                  const still = picture(shelf, which, size)

                  return (
                    <Box width={width} flexDirection="column" alignItems="center" borderStyle="round" borderColor={isOnly ? 'claude' : CLEAR} paddingX={0} paddingTop={0.5} paddingBottom={0.4}>
                      <Button key={flip.key} plain label={isOn ? `${name}, ticked` : name} onPress={flip.press}>
                        <Box width={width - 0.5} flexDirection="column" alignItems="center">
                          <Svg {...(isOn ? still : faded(still))} alt="" />
                          <Box marginTop={0.5} alignItems="center" columnGap={0.7}>
                            <Svg {...boxAt(isOn)} alt="" />
                            <Box flexDirection="column">
                              {linesOf(name, width - 2).map(line => (
                                <Text size="caption" dimColor={!isOn}>
                                  {line}
                                </Text>
                              ))}
                            </Box>
                          </Box>
                        </Box>
                      </Button>
                      {only !== undefined && (
                        <Button key={only.key} plain label={isOnly ? `${name}, every time` : `${only.label}: ${name}`} onPress={only.press}>
                          <Text size="caption" {...(isOnly ? { color: 'claude' } : { dimColor: true })}>
                            {isOnly ? 'Every time' : only.label}
                          </Text>
                        </Button>
                      )}
                    </Box>
                  )
                })}
              </Box>
            )}
          </Box>
        )
      })}
    </Box>
  )
}
