import type { Entry, Everyone, Skipped, Step, Timetable, When } from '../types'
import { CREWS } from './crews'
import { everyoneFrom } from './wardrobe'

/**
 * The rules about time: what is scheduled is laid over what was picked. Given the schedule and a moment, it says what they
 * wear and when that next changes. Nothing here keeps, draws or waits for anything.
 */

// ---- The time where they are ----

/** Days are counted from the first of January 1970, a Thursday, whatever the time zone, and the time of day is in minutes. */
type Wall = { day: number; minutes: number }
/** How the clock on the wall goes with the one computers count in, as `Date` has it: a time that comes twice is the first of the two. */
export type Zone = { at: (ms: number) => Wall; ms: (day: number, minutes: number) => number }
const A_DAY = 86_400_000
const MIDNIGHT = 24 * 60
const dayOf = (year: number, month: number, date: number): number => Date.UTC(year, month - 1, date) / A_DAY
const dateOf = (day: number): { year: number; month: number; date: number } => {
  const at = new Date(day * A_DAY)

  return { year: at.getUTCFullYear(), month: at.getUTCMonth() + 1, date: at.getUTCDate() }
}
/** The day of the week, from Sunday as 0. */
export const weekdayOf = (day: number): number => (((day + 4) % 7) + 7) % 7
/** The computer's own time zone, which `Date` works in here, asked afresh every time: a laptop travels. */
export const HERE: Zone = {
  at: ms => {
    const at = new Date(ms)
    return { day: dayOf(at.getFullYear(), at.getMonth() + 1, at.getDate()), minutes: at.getHours() * 60 + at.getMinutes() }
  },
  ms: (day, minutes) => {
    const { year, month, date } = dateOf(day)
    return new Date(year, month - 1, date, 0, minutes).getTime()
  },
}
/** The moment of a time on the wall. One that is skipped as the clocks go forward is when they do. */
const momentOf = (zone: Zone, day: number, minutes: number): number => {
  const ms = zone.ms(day, minutes)
  const past = (at: number): number => {
    const wall = zone.at(at)
    return (wall.day - day) * MIDNIGHT + wall.minutes - minutes
  }
  let [before, after] = [-Math.max(0, past(ms)), 0]
  while (after - before > 1) {
    const middle = Math.floor((before + after) / 2)
    if (past(ms + middle * 60_000) < 0) before = middle
    else after = middle
  }

  return ms + after * 60_000
}

// ---- When something is on ----

/** The end of a day, in half hours. */
export const DAY_END = 48
export const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6] as const
export const daysIn = (month: number): number => (month === 2 ? 29 : [4, 6, 9, 11].includes(month) ? 30 : 31)
/** Such a day in a year: the 29th of February is the 28th in most of them. */
const yearly = (year: number, [month, date]: readonly [number, number]): number => Math.min(dayOf(year, month, date), dayOf(year, month + 1, 1) - 1)
const isAllDay = ({ from, to }: When): boolean => from === 0 && to === DAY_END
/** Its dates in the year they begin in: the last may be in the next one. */
const datesFrom = (year: number, [first, last]: NonNullable<When['dates']>): readonly [number, number] => {
  const isOver = first[0] > last[0] || (first[0] === last[0] && first[1] > last[1])

  return [yearly(year, first), yearly(year + (isOver ? 1 : 0), last)]
}
const isDay = ({ days, dates }: When, day: number): boolean => {
  if (dates === undefined) return days.includes(weekdayOf(day))
  const { year } = dateOf(day)

  return [year - 1, year].some(one => {
    const [first, last] = datesFrom(one, dates)
    return first <= day && day <= last
  })
}
/** One time that something is on: the day it began, and from when to when. Whole days of a range of dates are one long time, and any other day is one of its own. */
export type Span = { entry: Entry; day: number; from: number; to: number }
const isLong = (when: When): boolean => when.dates !== undefined && isAllDay(when)
const spanOf = (entry: Entry, day: number, zone: Zone): Span => ({
  entry,
  day,
  from: momentOf(zone, day, entry.from * 30),
  to: momentOf(zone, day + (entry.to <= entry.from ? 1 : 0), entry.to * 30),
})
const longSpanOf = (entry: Entry, year: number, dates: NonNullable<When['dates']>, zone: Zone): Span => {
  const [first, last] = datesFrom(year, dates)

  return { entry, day: first, from: momentOf(zone, first, 0), to: momentOf(zone, last, MIDNIGHT) }
}
/** The time it is on now, if it is: it may have begun yesterday, or last year. */
const spanAt = (entry: Entry, now: number, zone: Zone): Span | undefined => {
  if (!entry.isOn) return undefined
  const { day } = zone.at(now)
  const { dates } = entry
  const spans =
    dates !== undefined && isLong(entry)
      ? [0, 1].map(ago => longSpanOf(entry, dateOf(day).year - ago, dates, zone))
      : [day, day - 1].filter(one => isDay(entry, one)).map(one => spanOf(entry, one, zone))

  return spans.find(({ from, to }) => from <= now && now < to)
}

/** What skipping it now is called by: the day it began, or only today out of a long one. */
export const skipOf = ({ entry, day }: Span, now: number, zone: Zone = HERE): Skipped => ({ id: entry.id, day: isLong(entry) ? zone.at(now).day : day })
const isSkipped = ({ skipped }: Timetable, span: Span, now: number, zone: Zone): boolean => {
  const { id, day } = skipOf(span, now, zone)

  return skipped.some(one => one.id === id && one.day === day)
}

/** Everything that is on now, the one that counts first: dates before times of day, and then as they are in the list. */
const onNow = (table: Timetable, now: number, zone: Zone): Span[] => {
  const all = table.entries.flatMap(entry => spanAt(entry, now, zone) ?? [])

  return [...all.filter(({ entry }) => entry.dates !== undefined), ...all.filter(({ entry }) => entry.dates === undefined)]
}
export type Now = {
  /** Whose time it is, unless nothing is on. */
  span?: Span
  /** What they wear then: what is scheduled, or what they were dressed in by hand since it began. */
  everyone?: Everyone
  isByHand: boolean
  /** What is on as well and has to wait, and what would be on but was skipped. */
  waiting: readonly Span[]
  skipped: readonly Span[]
}
/** What the schedule has them wear at this moment. With nothing on, that is up to what was picked. */
export const wearsAt = (table: Timetable, now: number, zone: Zone = HERE): Now => {
  const all = onNow(table, now, zone)
  const { byHand } = table
  // What was put on by hand stays for as long as what it was put on over, whatever else begins meanwhile.
  const over = byHand && all.find(({ entry, day }) => entry.id === byHand.id && day === byHand.day)
  if (byHand !== undefined && over !== undefined) return { span: over, everyone: byHand.everyone, isByHand: true, waiting: [], skipped: [] }
  const skipped = all.filter(span => isSkipped(table, span, now, zone))
  const [span, ...waiting] = all.filter(one => !skipped.includes(one))

  return { ...(span !== undefined && { span, everyone: span.entry.everyone }), isByHand: false, waiting, skipped }
}

/** How far ahead every start and end is looked at: a week, and a day to either side. Dates are looked up for a year ahead. */
const AHEAD = 8
/** Every moment after now at which something of this begins or ends. */
const edgesOf = (entry: Entry, now: number, zone: Zone): number[] => {
  if (!entry.isOn) return []
  const { day } = zone.at(now)
  const { dates } = entry
  const years = [-1, 0, 1].map(more => dateOf(day).year + more)
  const near = Array.from({ length: AHEAD + 2 }, (_, i) => day - 1 + i)
  const spans =
    dates !== undefined && isLong(entry)
      ? years.map(year => longSpanOf(entry, year, dates, zone))
      : [...near.filter(one => isDay(entry, one)), ...(dates === undefined ? [] : years.map(year => datesFrom(year, dates)[0]))].map(one => spanOf(entry, one, zone))

  // One day skipped out of a long time is over at midnight.
  return [...spans.filter(({ from, to }) => from < to).flatMap(({ from, to }) => [from, to]), ...(isLong(entry) ? [momentOf(zone, day, MIDNIGHT)] : [])].filter(ms => ms > now)
}
/** When next any of it begins or ends, whether they change for it or not. */
export const nextEdge = (table: Timetable, now: number, zone: Zone = HERE): number => Math.min(...table.entries.flatMap(entry => edgesOf(entry, now, zone)))
const who = ({ span, isByHand }: Now): string => (span === undefined ? '' : `${span.entry.id}/${isByHand ? span.day : ''}`)
/** What comes next, and when: something else, or back to what was picked. Nothing does if one thing is on for good, or nothing ever is. */
export const nextAt = (table: Timetable, now: number, zone: Zone = HERE): { at: number; then: Now } | undefined => {
  const is = who(wearsAt(table, now, zone))
  const edges = [...new Set(table.entries.flatMap(entry => edgesOf(entry, now, zone)))].sort((a, b) => a - b)
  for (const at of edges) {
    const then = wearsAt(table, at, zone)
    if (who(then) !== is) return { at, then }
  }

  return undefined
}
/** Whether there is anything to look at the clock for. */
export const hasPlans = ({ entries }: Timetable): boolean => entries.some(({ isOn }) => isOn)

// ---- Changing it ----

/** About how many there may be. Two sessions that each add the last one at once both get theirs. */
export const MOST_ENTRIES = 12
type Kept = { readonly [key: string]: unknown }
const objectFrom = (kept: unknown): Kept => (typeof kept === 'object' && kept !== null && !Array.isArray(kept) ? (kept as Kept) : {})
const listFrom = (kept: unknown): readonly unknown[] => (Array.isArray(kept) ? (kept as unknown[]) : [])
const idIn = (kept: unknown): unknown => objectFrom(kept).id
/**
 * What is kept with this done to it. It is worked out on what is there and not on what is understood of it: something from a
 * newer version is left as it was, and only rubbish makes way.
 */
export const stepped = (kept: unknown, step: Step): Kept => {
  const before = objectFrom(kept)
  const entries = listFrom(before.entries)
  const skipped = listFrom(before.skipped)
  const { byHand, ...rest } = before
  /** Once it is changed, whatever was done about it before is over. If it is on now, it takes the place of what they were dressed in by hand as well. */
  const without = (id: string, isNow = false): Kept => ({ ...rest, ...(byHand !== undefined && !isNow && idIn(byHand) !== id && { byHand }), skipped: skipped.filter(one => idIn(one) !== id) })
  const isThis = (id: string) => (one: unknown): boolean => idIn(one) === id
  if (step.is === 'put') {
    const { entry } = step
    const isNew = !entries.some(isThis(entry.id))

    return { ...without(entry.id, step.isNow), entries: isNew ? [entry, ...entries] : entries.map(one => (isThis(entry.id)(one) ? entry : one)) }
  }
  if (step.is === 'gone') return { ...without(step.id), entries: entries.filter(one => !isThis(step.id)(one)) }
  if (step.is === 'first') return { ...before, entries: [...entries.filter(isThis(step.id)), ...entries.filter(one => !isThis(step.id)(one))] }
  if (step.is === 'switched') return { ...without(step.id, step.isNow), entries: entries.map(one => (isThis(step.id)(one) ? { ...objectFrom(one), isOn: step.isOn } : one)) }
  if (step.is === 'dressed') return { ...before, byHand: step.byHand }
  if (step.is === 'undressed') return { ...rest }
  // One for each is enough: the time before is over.
  if (step.is === 'skipped') return { ...before, skipped: [...skipped.filter(one => !isThis(step.skip.id)(one)), step.skip] }
  if (step.is === 'unskipped') return { ...before, skipped: skipped.filter(one => !isThis(step.skip.id)(one)) }

  // Something another version left to do.
  return before
}

const isWhole = (n: unknown, from: number, to: number): n is number => Number.isInteger(n) && (n as number) >= from && (n as number) <= to
const dateFrom = (kept: unknown): readonly [number, number] | undefined => {
  const [month, date] = listFrom(kept)

  return isWhole(month, 1, 12) && isWhole(date, 1, daysIn(month)) ? [month, date] : undefined
}
const entryFrom = (kept: unknown): Entry[] => {
  const { id, isOn, everyone, crew, from, to, days, dates } = objectFrom(kept)
  const [first, last] = listFrom(dates).map(dateFrom)
  if (typeof id !== 'string' || id === '' || id.length > 40 || !isWhole(from, 0, DAY_END - 1) || !isWhole(to, 1, DAY_END)) return []
  const weekdays = EVERY_DAY.filter(day => listFrom(days).includes(day))
  // With dates that make no sense it is not simply on every week.
  if (dates !== undefined ? first === undefined || last === undefined : weekdays.length === 0) return []
  // A team is as it is drawn now, even if that has changed since. One that is not there any more is as it was.
  const team = typeof crew === 'string' && Object.hasOwn(CREWS, crew) ? CREWS[crew] : undefined

  return [
    {
      id,
      isOn: isOn !== false,
      everyone: everyoneFrom(team ?? everyone),
      ...(team !== undefined && { crew: crew as string }),
      from,
      to,
      days: weekdays,
      ...(first !== undefined && last !== undefined && { dates: [first, last] as const }),
    },
  ]
}
const skipFrom = (kept: unknown): Skipped[] => {
  const { id, day } = objectFrom(kept)

  return typeof id === 'string' && Number.isInteger(day) ? [{ id, day: day as number }] : []
}
export const NO_PLANS: Timetable = { entries: [], skipped: [] }
/** Only what makes sense of it, whatever was kept, and nothing twice. */
export const timetableFrom = (kept: unknown): Timetable => {
  const { entries, byHand, skipped } = objectFrom(kept)
  const [hand] = skipFrom(byHand)

  return {
    entries: listFrom(entries)
      .flatMap(entryFrom)
      .filter(({ id }, i, all) => all.findIndex(other => other.id === id) === i)
      .slice(0, MOST_ENTRIES * 2),
    ...(hand !== undefined && { byHand: { ...hand, everyone: everyoneFrom(objectFrom(byHand).everyone) } }),
    skipped: listFrom(skipped).flatMap(skipFrom),
  }
}

// ---- Picking a time ----

/** The parts of the day, which follow each other without a gap, and all of it. */
export const HOURS = [
  ['Morning', 12, 24],
  ['Afternoon', 24, 36],
  ['Evening', 36, 44],
  ['Night', 44, 12],
  ['All day', 0, DAY_END],
] as const
/** What there is to choose from for the days, and the days that each has. */
export const DAYS = { every: EVERY_DAY, week: [1, 2, 3, 4, 5], weekend: [0, 6] } as const
/** Half an hour or so more or less, round and round the clock. The end of a day goes by 24:00 and its beginning by 0:00. */
export const laterFrom = (from: number, by: number): number => (((from + by) % DAY_END) + DAY_END) % DAY_END
export const laterTo = (to: number, by: number): number => laterFrom(to - 1, by) + 1
/** The month and day at a moment. */
export const dateAt = (now: number, zone: Zone = HERE): readonly [number, number] => {
  const { month, date } = dateOf(zone.at(now).day)

  return [month, date]
}

// ---- The season ----

/** From the first of December until New Year's Eve, which has a look of its own, he has a hat for the season if nobody ever picked anything. */
const SEASON = [[12, 1], [12, 31]] as const
export const isInSeason = (now: number, zone: Zone = HERE): boolean => {
  const [month, date] = dateAt(now, zone)

  return month === SEASON[0][0] && date < SEASON[1][1]
}
/** When that next begins or ends. */
export const seasonEdge = (now: number, zone: Zone = HERE): number => {
  const { year } = dateOf(zone.at(now).day)

  return Math.min(...[year, year + 1].flatMap(one => SEASON.map(([month, date]) => momentOf(zone, dayOf(one, month, date), 0))).filter(ms => ms > now))
}
/** A year with a 29th of February, to count days in. */
const LEAP = 2028
const inLeap = (day: number): readonly [number, number] => {
  const start = dayOf(LEAP, 1, 1)
  const { month, date } = dateOf(start + ((((day - start) % 366) + 366) % 366))

  return [month, date]
}
const movedDate = ([month, date]: readonly [number, number], unit: 'month' | 'day', by: number): readonly [number, number] => {
  if (unit === 'day') return inLeap(dayOf(LEAP, month, date) + by)
  const then = ((((month - 1 + by) % 12) + 12) % 12) + 1

  return [then, Math.min(date, daysIn(then))]
}
/** The dates with one of them moved. The last goes along with the first, so that one day stays one day, and a week a week. */
export const movedDates = ([first, last]: NonNullable<When['dates']>, which: 0 | 1, unit: 'month' | 'day', by: number): NonNullable<When['dates']> => {
  if (which === 1) return [first, movedDate(last, unit, by)]
  const next = movedDate(first, unit, by)

  return [next, inLeap(dayOf(LEAP, ...last) + dayOf(LEAP, ...next) - dayOf(LEAP, ...first))]
}

// ---- In words ----

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
/** A week as it is read, from Monday. */
export const WEEK = [1, 2, 3, 4, 5, 6, 0] as const
const two = (n: number): string => String(n).padStart(2, '0')
/** A time of day, in half hours. */
export const clockOf = (half: number): string => `${two(Math.floor(half / 2) % 24)}:${half % 2 === 0 ? '00' : '30'}`
const timeOf = (half: number): string => (half % DAY_END === 0 ? 'midnight' : clockOf(half))
export const hoursOf = (when: When): string => (isAllDay(when) ? 'all day' : `${timeOf(when.from)} to ${timeOf(when.to)}`)
export const dateText = ([month, date]: readonly [number, number]): string => `${date} ${MONTHS[month - 1]}`
const isSet = (days: readonly number[], ...set: number[]): boolean => days.length === set.length && set.every(day => days.includes(day))
const weekText = (days: readonly number[]): string => {
  if (days.length === 7) return 'Every day'
  if (isSet(days, 1, 2, 3, 4, 5)) return 'Weekdays'
  if (isSet(days, 0, 6)) return 'Weekends'
  const week = WEEK.filter(day => days.includes(day))

  return week.length === 1 ? `${WEEKDAYS[week[0] ?? 0]}s` : week.map(day => WEEKDAYS[day]?.slice(0, 3)).join(', ')
}
/** When something is on: "Weekdays, 09:00 to 17:00", or "31 December to 1 January". */
export const whenText = (when: When): string => {
  const { days, dates } = when
  if (dates === undefined) return `${weekText(days)}, ${hoursOf(when)}`
  const [first, last] = [dateText(dates[0]), dateText(dates[1])]

  return `${first === last ? first : `${first} to ${last}`}${isAllDay(when) ? '' : `, ${hoursOf(when)}`}`
}
/** The day that a moment to come is on, as one would say it today. */
const dayText = (day: number, today: number): string => {
  const { month, date } = dateOf(day)

  return day - today === 1 ? 'tomorrow' : day - today < 7 ? (WEEKDAYS[weekdayOf(day)] ?? '') : dateText([month, date])
}
const minuteText = (minutes: number): string => `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`
/** Whether only one moment can be meant by a time of day alone: later today, or tonight. */
const isSoon = (at: Wall, now: Wall): boolean => at.day <= now.day || (at.day === now.day + 1 && at.minutes < Math.max(1, now.minutes))
/** Until when, after "until": "20:00", "midnight", "Friday 20:00" or "the end of 1 January". */
export const untilText = (at: number, now: number, zone: Zone = HERE): string => {
  const [then, today] = [zone.at(at), zone.at(now)]
  if (isSoon(then, today)) return then.minutes === 0 ? 'midnight' : minuteText(then.minutes)

  // Midnight belongs to the day that it ends.
  return then.minutes === 0 ? `the end of ${dayText(then.day - 1, today.day)}` : `${dayText(then.day, today.day)} ${minuteText(then.minutes)}`
}
/** From when: "at 20:00", "tomorrow at 20:00", or "on 31 December" as that begins. */
export const fromText = (at: number, now: number, zone: Zone = HERE): string => {
  const [then, today] = [zone.at(at), zone.at(now)]
  if (isSoon(then, today)) return then.minutes === 0 ? 'at midnight' : `at ${minuteText(then.minutes)}`
  const day = dayText(then.day, today.day)
  const on = day === 'tomorrow' ? day : `on ${day}`

  return then.minutes === 0 ? on : `${on} at ${minuteText(then.minutes)}`
}
