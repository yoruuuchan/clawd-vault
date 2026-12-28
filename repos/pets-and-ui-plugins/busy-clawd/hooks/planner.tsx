import { atom, read, update } from 'claude-code'
import type { Elements, EngineInterface } from 'claude-code'

import type { Draft, Entry, Everyone, When } from '../types'
import { CREWS } from './crews'
import { CLAY } from './pixels'
import { clockOf, dateAt, DAY_END, DAYS, fromText, HOURS, laterFrom, laterTo, MONTHS, MOST_ENTRIES, movedDates, untilText, WEEK, WEEKDAYS, weekdayOf, whenText, HERE } from './schedule'
import { terminal } from './terminal'
import { plan, planEntry, scheduleNow, skip } from './timetable'
import type { Plan } from './timetable'
import { NOBODY } from './wardrobe'

/**
 * The tab of the wardrobe that dresses them by the clock: what is scheduled, and adding to it, which is a look first and then
 * a time. What there is on it is worked out once, and drawn twice: with pictures, and as a plain list.
 */

/** What is being added or changed. It stays while another tab is looked at. */
const draft = atom({ plugin: 'busy-clawd', key: 'draft' } as const, null as Draft | null)

// ---- Ready-made ones ----

const EVENING = { from: 36, to: 44, days: DAYS.every, which: 'every' } as const
type Usual = Pick<Draft, 'from' | 'to' | 'days' | 'dates' | 'which'>
const onDates = (...dates: NonNullable<When['dates']>): Usual => ({ from: 0, to: DAY_END, days: DAYS.every, dates, which: 'dates' })
/** The teams that have a time of their own, by the names they have in `crews.ts`. It is what they are first scheduled for. */
const USUAL: { readonly [crew: string]: Usual } = {
  sleepover: { ...EVENING, from: 40, to: 12 },
  newYear: onDates([12, 31], [1, 1]),
  halloween: onDates([10, 31], [10, 31]),
  workshop: onDates([12, 1], [12, 26]),
}
const usualOf = (crew = ''): Usual => (Object.hasOwn(USUAL, crew) ? USUAL[crew] : undefined) ?? EVENING
/** Those that are ready to be switched on while nothing is scheduled. One that isn't among the teams is not offered. */
const OFFERED = ['sleepover', 'newYear'] as const
const whenOf = ({ from, to, days, dates, which }: Usual): When => ({ from, to, days, ...(which === 'dates' && dates !== undefined && { dates }) })
/** A number no other has, in any session. */
const newId = (now: number): string => `${now.toString(36)}-${Math.floor(Math.random() * 36 ** 6).toString(36)}`
/** The ready-made ones have the same all session long: one that is pressed twice is still only one. */
const offered = new Map<string, string>()
const offeredId = (crew: string, now: number): string => {
  const id = offered.get(crew) ?? newId(now)
  offered.set(crew, id)

  return id
}

// ---- What there is on it ----

/** Something to press: what it is known by, what it says, and what it does. */
export type Act = { key: string; label: string; press: () => Promise<void> }
type Choice = Act & { isOn: boolean }
type Look = Act & { name: string; everyone: Everyone }
/** Something with less and more to it. */
type Dial = { less: Act; text: string; more: Act }
type Row = { id: string; name: string; everyone: Everyone; when: string; isOn: boolean; isNow: boolean; note?: string; flip: Act; change: Act; remove: Act }
type Form = {
  name: string
  everyone: Everyone
  when: string
  which: Choice[]
  weekdays: Choice[]
  dates: { title: string; dials: Dial[] }[]
  parts: Choice[]
  hours: { title: string; dial: Dial }[]
  save: Act
  another: Act
  cancel: Act
}
export type Planner = {
  /** What is going on, in a line each, with what can be done about it. They are on every tab. */
  lines: (Act & { text: string })[]
  /** That two are on at once, and which of them counts. */
  overlap?: { text: string; act?: Act }
  next?: string
  offers: (Look & { when: string })[]
  rows: Row[]
  add?: Act
  looks?: { cards: Look[]; cancel: Act }
  form?: Form
}

/** For how long a terminal may still have what was drawn before, in milliseconds. */
const DRAWN = 150
/**
 * Puts the keyboard on something once it is drawn, if it was in the window already: what was pressed is gone. An older Claude
 * Code can't. A terminal looks for it at once, and then goes by its place in the window, so there it has to be drawn first.
 */
async function goTo($: EngineInterface, key: string): Promise<void> {
  try {
    if (terminal.isHere) await $.clock.sleep(DRAWN)
    await $.ui.focus({ requestId: 'wardrobe', key })
  } catch {
    // Then it begins at the top again.
  }
}
/** The same only for a terminal, where some of what comes before it comes or goes with what was pressed. */
export async function stayAt($: EngineInterface, key: string): Promise<void> {
  if (terminal.isHere) await goTo($, key)
}
/** Where picking a look begins. In the list `Cancel` only comes after all of them. */
const firstLook = (): string => (terminal.isHere ? 'look-now' : 'plan-cancel')
async function edit($: EngineInterface, how: (now: Draft) => Draft): Promise<void> {
  await update($, draft, now => (now === null ? now : how(now)))
}
async function open($: EngineInterface, next: Draft | null, key: string): Promise<void> {
  await update($, draft, () => next)
  void goTo($, key)
}

/** Everything the tab shows, and what each thing does. `everyone` is what they wear now, and `named` what that is called. */
export async function planner($: EngineInterface, everyone: Everyone, favourites: readonly Everyone[], named: (one: Everyone) => string): Promise<Planner> {
  const { table, plan: now } = await scheduleNow($)
  const nameOf = ({ everyone: one, crew }: { everyone: Everyone; crew?: string }): string => (crew !== undefined && CREWS[crew]?.name) || named(one)
  const current = await read($, draft)

  return {
    ...(now === undefined ? { lines: [] } : goingOn($, now, nameOf)),
    offers: table.entries.length > 0 ? [] : OFFERED.flatMap(crew => offerOf($, crew)),
    rows: table.entries.map(entry => rowOf($, entry, now, nameOf)),
    ...(table.entries.length < MOST_ENTRIES && { add: { key: 'plan-add', label: '+ Add', press: async () => open($, { ...EVENING, id: newId(await $.clock.now()), isPicking: true }, firstLook()) } }),
    ...(current?.isPicking === true && { looks: looksOf($, everyone, favourites, named) }),
    ...(current?.isPicking === false && current.look !== undefined && { form: formOf($, current, current.look, table.entries, nameOf(current.look)) }),
  }
}

type NameOf = (one: { everyone: Everyone; crew?: string }) => string
function goingOn($: EngineInterface, { now, next, at }: Plan, nameOf: NameOf): Pick<Planner, 'lines' | 'overlap' | 'next'> {
  const { span, isByHand, waiting, skipped } = now
  const lines = skipped.map(one => ({
    key: `plan-unskip-${one.entry.id}`,
    text: `${nameOf(one.entry)} skipped for today`,
    label: 'Undo',
    press: async () => {
      await plan($, { is: 'unskipped', skip: { id: one.entry.id, day: one.day } })
      void stayAt($, 'plan-skip')
    },
  }))
  if (span === undefined) return { lines, ...(next?.then.span !== undefined && { next: `Next: ${nameOf(next.then.span.entry)} ${fromText(next.at, at)}` }) }
  const name = nameOf(span.entry)
  const until = next === undefined ? ', as scheduled' : ` until ${untilText(next.at, at)}`
  const goBack = async (): Promise<void> => {
    await plan($, { is: 'undressed' })
    void stayAt($, 'plan-skip')
  }
  const leaveOut = async (): Promise<void> => {
    await skip($, span)
    void stayAt($, `plan-unskip-${span.entry.id}`)
  }
  const line = isByHand
    ? { key: 'plan-back', text: `Dressed by hand${until}`, label: `Back to ${name}`, press: goBack }
    : { key: 'plan-skip', text: `${name}${until}`, label: 'Skip for today', press: leaveOut }
  const [other] = waiting
  if (other === undefined) return { lines: [line, ...lines] }
  const isByDate = span.entry.dates !== undefined && other.entry.dates === undefined
  const first = { key: 'plan-first', label: `Put ${nameOf(other.entry)} first`, press: () => plan($, { is: 'first', id: other.entry.id }) }

  return {
    lines: [line, ...lines],
    overlap: { text: `${nameOf(other.entry)} is on now too, but ${isByDate ? 'dates go before times of day' : `${name} is higher in the list`}.`, ...(!isByDate && { act: first }) },
  }
}

function offerOf($: EngineInterface, crew: string): Planner['offers'] {
  const team = Object.hasOwn(CREWS, crew) ? CREWS[crew] : undefined
  if (team === undefined) return []
  const { name, him, minis } = team
  const [everyone, when] = [{ him, minis }, whenOf(usualOf(crew))]
  const press = async (): Promise<void> => {
    await planEntry($, { is: 'put', entry: { ...when, id: offeredId(crew, await $.clock.now()), isOn: true, everyone, crew } })
    void stayAt($, 'plan-add')
  }

  return [{ key: `plan-offer-${crew}`, label: `${name}, ${whenText(when)}`, name, everyone, when: whenText(when), press }]
}

const whichOf = ({ days, dates }: When): Draft['which'] => {
  if (dates !== undefined) return 'dates'
  const set = (['every', 'week', 'weekend'] as const).find(which => DAYS[which].length === days.length && DAYS[which].every(day => days.includes(day)))

  return set ?? 'some'
}
function rowOf($: EngineInterface, entry: Entry, now: Plan | undefined, nameOf: NameOf): Row {
  const { id, isOn, everyone, crew, from, to, days, dates } = entry
  const [name, when] = [nameOf(entry), whenText(entry)]
  const its = now?.now.span?.entry.id === id
  const note = its && now?.now.isByHand === true ? 'dressed by hand for now' : now?.now.skipped.some(one => one.entry.id === id) ? 'skipped for today' : now?.now.waiting.some(one => one.entry.id === id) ? 'waiting' : undefined
  const change: Draft = { id, look: { everyone, ...(crew !== undefined && { crew }) }, isPicking: false, which: whichOf(entry), from, to, days, ...(dates !== undefined && { dates }) }

  const switchIt = async (): Promise<void> => {
    await planEntry($, { is: 'switched', id, isOn: !isOn })
    void stayAt($, `plan-on-${id}`)
  }

  return {
    id,
    name,
    everyone,
    when,
    isOn,
    isNow: its && now?.now.isByHand === false,
    ...(note !== undefined && { note }),
    flip: { key: `plan-on-${id}`, label: `Turn ${isOn ? 'off' : 'on'}: ${name}, ${when}`, press: switchIt },
    change: { key: `plan-change-${id}`, label: 'Change', press: () => open($, change, 'plan-save') },
    remove: {
      key: `plan-remove-${id}`,
      label: 'Remove',
      press: async () => {
        await plan($, { is: 'gone', id })
        void goTo($, 'plan-add')
      },
    },
  }
}

/** Every look there is to schedule: what they wear now, the favourites and the teams. */
function looksOf($: EngineInterface, everyone: Everyone, favourites: readonly Everyone[], named: (one: Everyone) => string): NonNullable<Planner['looks']> {
  const card = (key: string, name: string, look: NonNullable<Draft['look']>): Look => ({
    key: `look-${key}`,
    label: name,
    name,
    everyone: look.everyone,
    // One that is only given another look keeps its time.
    press: async () => {
      await edit($, now => ({ ...now, ...(now.look === undefined && usualOf(look.crew)), look, isPicking: false }))
      void goTo($, 'plan-save')
    },
  })

  return {
    cards: [
      card('now', 'As they are now', { everyone }),
      ...favourites.map((one, i) => card(`saved-${i}`, `★ ${named(one)}`, { everyone: one })),
      ...Object.entries(CREWS).map(([crew, { name, him, minis }]) => card(crew, name, { everyone: { him, minis }, crew })),
    ],
    cancel: { key: 'plan-cancel', label: 'Cancel', press: async () => stopPicking($) },
  }
}
/** Back to the time, or to the list if there is none yet. */
async function stopPicking($: EngineInterface): Promise<void> {
  const hasTime = (await read($, draft))?.look !== undefined
  await update($, draft, now => (now?.look === undefined ? null : { ...now, isPicking: false }))
  void goTo($, hasTime ? 'plan-another' : 'plan-add')
}

const WHICH = [
  ['every', 'Every day'],
  ['week', 'Weekdays'],
  ['weekend', 'Weekends'],
  ['some', 'Some days'],
  ['dates', 'Dates'],
] as const
/** With these days from now on, or on dates, which is all day at first. */
const withWhich = (now: Draft, which: Draft['which'], at: number): Draft => {
  const wasDates = now.which === 'dates'
  const today = dateAt(at)
  if (which === 'dates') return { ...now, which, dates: now.dates ?? [today, today], ...(!wasDates && { from: 0, to: DAY_END }) }
  const isAllDay = now.from === 0 && now.to === DAY_END
  const days = which !== 'some' ? DAYS[which] : now.days.length === 7 ? [weekdayOf(HERE.at(at).day)] : now.days

  return { ...now, which, days, ...(wasDates && isAllDay && { from: EVENING.from, to: EVENING.to }) }
}
function formOf($: EngineInterface, now: Draft, look: NonNullable<Draft['look']>, entries: readonly Entry[], name: string): Form {
  const { from, to, days, dates, which, id } = now
  const act = (key: string, label: string, how: (now: Draft) => Draft): Act => ({ key: `plan-${key}`, label, press: () => edit($, how) })
  const hour = (key: 'from' | 'to', title: string): { title: string; dial: Dial } => {
    const by = (more: number) => (before: Draft) => ({ ...before, [key]: key === 'from' ? laterFrom(before.from, more) : laterTo(before.to, more) })

    return { title, dial: { less: act(`${key}-less`, `${title}: earlier`, by(-1)), text: clockOf(now[key]), more: act(`${key}-more`, `${title}: later`, by(1)) } }
  }
  const date = (end: 0 | 1, title: string): Form['dates'] => {
    const at = dates?.[end]
    if (which !== 'dates' || at === undefined) return []
    const dial = (unit: 'day' | 'month', text: string): Dial => {
      const by = (more: number) => (before: Draft) => (before.dates === undefined ? before : { ...before, dates: movedDates(before.dates, end, unit, more) })

      return { less: act(`${unit}-${end}-less`, `${title}: ${unit} before`, by(-1)), text, more: act(`${unit}-${end}-more`, `${title}: ${unit} after`, by(1)) }
    }

    return [{ title, dials: [dial('day', String(at[1])), dial('month', MONTHS[at[0] - 1] ?? '')] }]
  }
  const save = async (): Promise<void> => {
    const before = entries.find(one => one.id === id)
    const entry: Entry = { ...whenOf(now), id: id ?? newId(await $.clock.now()), isOn: before?.isOn ?? true, ...look }
    await planEntry($, { is: 'put', entry })
    await open($, null, 'plan-add')
  }

  return {
    name,
    everyone: look.everyone,
    when: whenText(whenOf(now)),
    which: WHICH.map(([one, title]) => ({
      key: `plan-which-${one}`,
      label: title,
      isOn: one === which,
      press: async () => {
        const at = await $.clock.now()
        await edit($, before => withWhich(before, one, at))
      },
    })),
    weekdays:
      which !== 'some'
        ? []
        : WEEK.map(day => ({
            ...act(`day-${day}`, WEEKDAYS[day], before => {
              const others = before.days.filter(one => one !== day)

              // There is always one left.
              return { ...before, days: others.length === before.days.length ? [...before.days, day] : others.length === 0 ? before.days : others }
            }),
            isOn: days.includes(day),
          })),
    dates: [...date(0, 'From'), ...date(1, 'To')],
    parts: HOURS.map(([title, first, last]) => ({ ...act(`hours-${first}-${last}`, title, before => ({ ...before, from: first, to: last })), isOn: from === first && to === last })),
    hours: [hour('from', 'From'), hour('to', 'To')],
    save: { key: 'plan-save', label: 'Save', press: save },
    another: { key: 'plan-another', label: 'Another look', press: () => open($, { ...now, isPicking: true }, firstLook()) },
    cancel: { key: 'plan-cancel', label: 'Cancel', press: () => open($, null, 'plan-add') },
  }
}

// ---- As a plain list ----

const ABOUT = 'Dress them by the clock or the calendar. When the time is over they change back.'
const PICK = 'Which look?'
const FULL = `There is no room for more than ${MOST_ENTRIES}.`
type Plain = Pick<Elements['terminal'], 'Box' | 'Button' | 'Text'>
const mark = (label: string, isOn: boolean): string => (isOn ? `${label} (on)` : label)

/** What is going on, for every tab. */
export const listLines = ({ Box, Button, Text }: Plain, { lines }: Planner) => (
  <Box flexDirection="column">
    {lines.map(({ key, label, text, press }) => (
      <Box flexWrap="wrap" columnGap={2}>
        <Text>{text}</Text>
        <Button key={key} plain label={label} onPress={press} />
      </Box>
    ))}
  </Box>
)
/** The whole tab. */
export const listPlanner = ({ Box, Button, Text }: Plain, { rows, offers, overlap, next, add, looks, form }: Planner) => {
  const button = ({ key, label, press }: Act) => <Button key={key} plain label={label} onPress={press} />
  const choice = ({ key, label, press, isOn }: Choice) => <Button key={key} plain label={mark(label, isOn)} onPress={press} />
  const dial = ({ less, text, more }: Dial) => (
    <Box columnGap={2}>
      <Text>{text}</Text>
      {button(less)}
      {button(more)}
    </Box>
  )
  if (looks !== undefined) {
    return (
      <Box flexDirection="column" marginTop={1}>
        <Text>{PICK}</Text>
        {looks.cards.map(button)}
        <Box marginTop={1}>{button(looks.cancel)}</Box>
      </Box>
    )
  }
  if (form !== undefined) {
    return (
      <Box flexDirection="column" marginTop={1}>
        <Box flexWrap="wrap" columnGap={2}>
          <Text>
            {form.name}: {form.when}
          </Text>
          {button(form.another)}
        </Box>
        <Box flexWrap="wrap" columnGap={2} marginTop={1}>{form.which.map(choice)}</Box>
        {form.weekdays.length > 0 && <Box flexWrap="wrap" columnGap={2}>{form.weekdays.map(choice)}</Box>}
        {form.dates.flatMap(({ dials }) => dials.map(dial))}
        <Box flexWrap="wrap" columnGap={2} marginTop={1}>{form.parts.map(choice)}</Box>
        {form.hours.map(one => dial(one.dial))}
        <Box columnGap={2} marginTop={1}>
          {button(form.save)}
          {button(form.cancel)}
        </Box>
      </Box>
    )
  }

  return (
    <Box flexDirection="column" marginTop={1}>
      {rows.length === 0 && <Text dimColor>{ABOUT}</Text>}
      {offers.map(button)}
      {rows.map(({ name, when, isOn, isNow, note, flip, change, remove }) => (
        <Box flexWrap="wrap" columnGap={2}>
          <Text dimColor={!isOn}>
            {mark(`${name}: ${when}`, isNow)}
            {isOn ? '' : ', turned off'}
            {note === undefined ? '' : `, ${note}`}
          </Text>
          {button({ ...flip, label: isOn ? 'Turn off' : 'Turn on' })}
          {button(change)}
          {button(remove)}
        </Box>
      ))}
      {overlap !== undefined && (
        <Box flexWrap="wrap" columnGap={2}>
          <Text dimColor>{overlap.text}</Text>
          {overlap.act !== undefined && button(overlap.act)}
        </Box>
      )}
      {next !== undefined && <Text dimColor>{next}</Text>}
      <Box marginTop={1}>{add === undefined ? <Text dimColor>{FULL}</Text> : button(add)}</Box>
    </Box>
  )
}

// ---- With pictures ----

type Picture = { source: string; width: number; height: number }
/** What the window lends: how all six are drawn at some size, how wide its cards are, and a long name on two lines. */
export type Lent = { photoOf: (everyone: Everyone, size: number) => Picture; cardWidth: (columns: number, least: number) => number; linesOf: (name: string, width: number) => string[]; columns: number; isNarrow: boolean }
type Drawn = Pick<Elements['desktop'], 'Box' | 'Button' | 'Svg' | 'Text'>
const CLEAR = '#00000000'
const faded = ({ source, ...size }: Picture): Picture => ({ source: source.replace('<svg ', '<svg opacity="0.4" '), ...size })
/** A small switch, to one side or the other. */
const switchAt = (isOn: boolean): Picture => ({
  source: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 20"><rect width="34" height="20" rx="10" fill="${isOn ? CLAY : '#8a8780'}"/><circle cx="${isOn ? 24 : 10}" cy="10" r="7" fill="#ffffff"/></svg>`,
  width: 34,
  height: 20,
})

/** What is going on, for every tab. */
export const drawLines = ({ Box, Button, Text }: Drawn, { lines }: Planner) => (
  <Box flexDirection="column" alignItems="center">
    {lines.map(({ key, label, text, press }) => (
      <Box marginTop={0.5} flexWrap="wrap" justifyContent="center" columnGap={1.5}>
        <Text color="claude">{text}</Text>
        <Button key={key} plain dimColor label={label} onPress={press} />
      </Box>
    ))}
  </Box>
)
/** The whole tab. */
export const drawPlanner = ({ Box, Button, Svg, Text }: Drawn, { photoOf, cardWidth, linesOf, columns, isNarrow }: Lent, { rows, offers, overlap, next, add, looks, form }: Planner) => {
  const width = cardWidth(columns, isNarrow ? 15 : 21.6)
  const card = ({ key, label, name, everyone, press }: Look, when?: string) => (
    <Button key={key} plain label={label} onPress={press}>
      <Box width={width} flexDirection="column" alignItems="center" borderStyle="round" borderColor={CLEAR} paddingX={0} paddingTop={0.8} paddingBottom={0.6}>
        <Svg {...photoOf(everyone, isNarrow ? 4 / 3 : 2)} alt="" />
        <Box flexDirection="column" alignItems="center" marginTop={0.6}>
          {linesOf(name, width).map(line => (
            <Text size="caption" wrap="truncate-end">
              {line}
            </Text>
          ))}
          {when !== undefined &&
            linesOf(when, width).map(line => (
              <Text size="caption" dimColor>
                {line}
              </Text>
            ))}
        </Box>
      </Box>
    </Button>
  )
  const choice = ({ key, label, press, isOn }: Choice) => (
    <Button key={key} plain label={isOn ? `${label}, chosen` : label} onPress={press}>
      <Box borderStyle="round" borderColor={isOn ? 'claude' : CLEAR} paddingX={0.9} paddingY={0.1}>
        <Text dimColor={!isOn} weight={isOn ? 'medium' : 'regular'}>
          {label}
        </Text>
      </Box>
    </Button>
  )
  /** How wide what is between less and more is, so that they stay where they are as it changes. */
  const room = (text: string): number => (/^[A-Z]/.test(text) ? 10 : text.length > 2 ? 6 : 3)
  /** A name, and then less, what it is now, and more. In a narrow window the month is under the day. */
  const dials = (title: string, all: readonly Dial[]) => (
    <Box alignItems="center" columnGap={1.5}>
      <Box width={5}>
        <Text dimColor>{title}</Text>
      </Box>
      <Box flexDirection={isNarrow ? 'column' : 'row'} columnGap={1.5} rowGap={0.4}>
        {all.map(({ less, text, more }) => (
          <Box alignItems="center" columnGap={0.75}>
            <Button key={less.key} label={less.label} onPress={less.press}>
              <Text>−</Text>
            </Button>
            <Box width={isNarrow ? Math.max(...all.map(one => room(one.text))) : room(text)} justifyContent="center">
              <Text weight="medium" tabular>
                {text}
              </Text>
            </Box>
            <Button key={more.key} label={more.label} onPress={more.press}>
              <Text>+</Text>
            </Button>
          </Box>
        ))}
      </Box>
    </Box>
  )

  if (looks !== undefined) {
    return (
      <Box flexDirection="column">
        <Box marginBottom={1} justifyContent="center" columnGap={1.5}>
          <Text weight="medium">{PICK}</Text>
          <Button key={looks.cancel.key} plain dimColor label={looks.cancel.label} onPress={looks.cancel.press} />
        </Box>
        <Box flexWrap="wrap" gap={0.75}>
          {looks.cards.map(one => card(one))}
        </Box>
      </Box>
    )
  }
  if (form !== undefined) {
    return (
      <Box flexDirection="column" alignItems="center" rowGap={1}>
        <Svg {...photoOf(form.everyone, isNarrow ? 4 / 3 : 2)} alt="" />
        <Box flexDirection="column" alignItems="center">
          <Text weight="medium">{form.name}</Text>
          <Text dimColor>{form.when}</Text>
          <Button key={form.another.key} plain dimColor label={form.another.label} onPress={form.another.press} />
        </Box>
        <Box flexWrap="wrap" justifyContent="center">
          {form.which.map(choice)}
        </Box>
        {form.weekdays.length > 0 && (
          <Box flexWrap="wrap" justifyContent="center">
            {form.weekdays.map(({ label, ...day }) => (
              <Button key={day.key} plain label={day.isOn ? `${label}, chosen` : label} onPress={day.press}>
                <Box borderStyle="round" borderColor={day.isOn ? 'claude' : CLEAR} paddingX={0.6} paddingY={0.1}>
                  <Text dimColor={!day.isOn} weight={day.isOn ? 'medium' : 'regular'}>
                    {label.slice(0, 3)}
                  </Text>
                </Box>
              </Button>
            ))}
          </Box>
        )}
        {form.dates.length > 0 && (
          <Box flexDirection="column" alignItems="center" rowGap={0.5}>
            {form.dates.map(one => dials(one.title, one.dials))}
          </Box>
        )}
        <Box flexWrap="wrap" justifyContent="center">
          {form.parts.map(choice)}
        </Box>
        <Box flexWrap="wrap" justifyContent="center" columnGap={3} rowGap={0.5}>
          {form.hours.map(one => dials(one.title, [one.dial]))}
        </Box>
        <Box marginTop={0.5} justifyContent="center" columnGap={1}>
          <Button key={form.save.key} variant="primary" label={form.save.label} onPress={form.save.press} />
          <Button key={form.cancel.key} label={form.cancel.label} onPress={form.cancel.press} />
        </Box>
      </Box>
    )
  }

  return (
    <Box flexDirection="column">
      {rows.length === 0 && (
        <Box flexDirection="column" alignItems="center" marginBottom={0.5}>
          <Text dimColor>{ABOUT}</Text>
        </Box>
      )}
      <Box flexWrap="wrap" justifyContent="center" columnGap={3} rowGap={0.75}>
        {offers.map(({ when, ...one }) => card(one, when))}
      </Box>
      <Box flexDirection="column" rowGap={0.4}>
        {rows.map(({ name, everyone, when, isOn, isNow, note, flip, change, remove }) => {
          const photo = photoOf(everyone, isNarrow ? 1 : 4 / 3)

          return (
            <Box borderStyle="round" borderColor={isNow ? 'claude' : CLEAR} paddingX={1} paddingY={0.4} alignItems="center" columnGap={1.5}>
              <Svg {...(isOn ? photo : faded(photo))} alt="" />
              <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
                <Text weight="medium" dimColor={!isOn}>
                  {name}
                </Text>
                <Text dimColor>
                  {when}
                  {note === undefined ? '' : ` (${note})`}
                </Text>
                <Box flexWrap="wrap" columnGap={1.5}>
                  {[change, remove].map(({ key, label, press }) => (
                    <Button key={key} plain dimColor label={`${label} ${name}`} onPress={press}>
                      <Text size="footnote">{label}</Text>
                    </Button>
                  ))}
                </Box>
              </Box>
              {/* Or in a narrow window it would be the switch that gives way. */}
              <Box flexShrink={0}>
                <Button key={flip.key} plain label={flip.label} onPress={flip.press}>
                  <Svg {...switchAt(isOn)} alt="" />
                </Button>
              </Box>
            </Box>
          )
        })}
      </Box>
      <Box flexDirection="column" alignItems="center" rowGap={0.5} marginTop={1}>
        {overlap !== undefined && (
          <Box flexWrap="wrap" justifyContent="center" columnGap={1.5}>
            <Text dimColor>{overlap.text}</Text>
            {overlap.act !== undefined && <Button key={overlap.act.key} plain dimColor label={overlap.act.label} onPress={overlap.act.press} />}
          </Box>
        )}
        {next !== undefined && <Text dimColor>{next}</Text>}
        {add === undefined ? <Text dimColor>{FULL}</Text> : <Button key={add.key} label={add.label} onPress={add.press} />}
      </Box>
    </Box>
  )
}
