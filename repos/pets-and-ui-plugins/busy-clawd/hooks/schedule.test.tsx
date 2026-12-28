import { expect } from 'claude-code/testing'

import type { Entry, Everyone, Step, Timetable, When } from '../types'
import { CREWS } from './crews'
import { test } from './patient'
import { DAY_END, daysIn, EVERY_DAY, fromText, hasPlans, HERE, HOURS, laterFrom, laterTo, movedDates, nextAt, nextEdge, NO_PLANS, skipOf, stepped, timetableFrom, untilText, wearsAt, weekdayOf, whenText } from './schedule'
import type { Zone } from './schedule'
import { NOBODY } from './wardrobe'

// ---- The time somewhere else, by the rules of that place: the computer that runs this may be anywhere ----
// Only nights that are over: a country may still think again about the next ones, and not every computer has heard of it.

const DAY = 86_400_000
const zoneOf = (timeZone: string): Zone => {
  const format = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' })
  /** What the clock on the wall says, as if it were in London in winter. */
  const wall = (ms: number): number => {
    const part = Object.fromEntries(format.formatToParts(ms).map(({ type, value }) => [type, Number(value)]))
    return Date.UTC(part.year ?? 0, (part.month ?? 1) - 1, part.day, part.hour, part.minute, part.second)
  }
  const known = new Map<number, number>()
  const cached = (ms: number): number => {
    const was = known.get(ms) ?? wall(ms)
    known.set(ms, was)
    return was
  }

  return {
    at: ms => {
      const at = cached(Math.floor(ms / 1000) * 1000)
      return { day: Math.floor(at / DAY), minutes: Math.floor((at % DAY) / 60_000) }
    },
    // As `Date` has it: a time that comes twice is the first, and one that is skipped goes by the clock before the change.
    ms: (day, minutes) => {
      const says = day * DAY + minutes * 60_000
      const [before, after] = [says - (cached(says - DAY) - (says - DAY)), says - (cached(says + DAY) - (says + DAY))]
      return cached(before) === says || cached(after) !== says ? before : after
    },
  }
}
const [PERTH, SYDNEY, NEW_YORK, LORD_HOWE, HAVANA, KATHMANDU] = ['Australia/Perth', 'Australia/Sydney', 'America/New_York', 'Australia/Lord_Howe', 'America/Havana', 'Asia/Kathmandu'].map(zoneOf) as [Zone, Zone, Zone, Zone, Zone, Zone]
/** A moment there, from what the calendar and the clock on the wall say. */
const at = (zone: Zone, date: string, time = '00:00'): number => {
  const [hours = 0, minutes = 0] = time.split(':').map(Number)
  return zone.ms(Date.parse(`${date}T00:00:00Z`) / DAY, hours * 60 + minutes)
}
/** And the other way round. */
const says = (zone: Zone, ms: number | undefined): string | undefined => {
  if (ms === undefined) return undefined
  const { day, minutes } = zone.at(ms)
  return `${new Date(day * DAY).toISOString().slice(0, 10)} ${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

// ---- What is scheduled ----

const wearing = (hat: string): Everyone => ({ him: { hat }, minis: [{}, {}, {}, {}, {}] })
const half = (time: string): number => Number(time.slice(0, 2)) * 2 + (time.endsWith('30') ? 1 : 0)
const [WEEKDAYS, WEEKENDS] = [
  [1, 2, 3, 4, 5],
  [0, 6],
]
const entry = (id: string, from: string, to: string, more: Partial<Entry> = {}): Entry => ({ id, isOn: true, everyone: wearing('crown'), from: half(from), to: half(to), days: EVERY_DAY, ...more })
const PYJAMAS = entry('pyjamas', '20:00', '06:00')
const NEW_YEAR = entry('newYear', '00:00', '24:00', { dates: [[12, 31], [1, 1]] })
const having = (...entries: Entry[]): Timetable => ({ ...NO_PLANS, entries })
/** Whose time it is. */
const idAt = (table: Timetable, zone: Zone, date: string, time?: string): string | undefined => {
  const { span, isByHand } = wearsAt(table, at(zone, date, time), zone)
  return span && `${span.entry.id}${isByHand ? ' by hand' : ''}`
}
const nextText = (table: Timetable, zone: Zone, date: string, time?: string): string | undefined => says(zone, nextAt(table, at(zone, date, time), zone)?.at)

test('from the evening until the morning after, on every day', () => {
  const table = having(PYJAMAS)
  // The 27th of December 2026 is a Sunday.
  for (const [time, is, next] of [
    ['00:00', 'pyjamas', '2026-12-27 06:00'],
    ['05:59', 'pyjamas', '2026-12-27 06:00'],
    ['06:00', undefined, '2026-12-27 20:00'],
    ['19:59', undefined, '2026-12-27 20:00'],
    ['20:00', 'pyjamas', '2026-12-28 06:00'],
    ['23:59', 'pyjamas', '2026-12-28 06:00'],
  ] as const) {
    expect([time, idAt(table, PERTH, '2026-12-27', time), nextText(table, PERTH, '2026-12-27', time)]).toEqual([time, is, next])
  }
  expect(wearsAt(table, at(PERTH, '2026-12-27', '21:00'), PERTH).everyone).toEqual(PYJAMAS.everyone)
  expect(wearsAt(table, at(PERTH, '2026-12-27', '12:00'), PERTH)).toEqual({ isByHand: false, waiting: [], skipped: [] })
})

test('a night belongs to the day it begins on', () => {
  const [week, weekend] = [having({ ...PYJAMAS, days: WEEKDAYS }), having({ ...PYJAMAS, days: WEEKENDS })]
  // From Friday the 25th to Monday the 28th.
  for (const [date, time, inWeek, inWeekend] of [
    ['2026-12-25', '01:00', true, false],
    ['2026-12-25', '21:00', true, false],
    ['2026-12-26', '05:30', true, false],
    ['2026-12-26', '21:00', false, true],
    ['2026-12-27', '05:30', false, true],
    ['2026-12-27', '21:00', false, true],
    ['2026-12-28', '05:30', false, true],
    ['2026-12-28', '21:00', true, false],
  ] as const) {
    expect([date, time, idAt(week, PERTH, date, time) !== undefined, idAt(weekend, PERTH, date, time) !== undefined]).toEqual([date, time, inWeek, inWeekend])
  }
  expect(nextText(week, PERTH, '2026-12-26', '07:00')).toBe('2026-12-28 20:00')
  // One day of the week, looked at just after it is over.
  expect(nextText(having(entry('one', '09:00', '09:30', { days: [3] })), PERTH, '2026-12-30', '09:30')).toBe('2027-01-06 09:00')
})

test('all day, right up to midnight, or from one time to the same the next day', () => {
  const sundays = having(entry('sundays', '00:00', '24:00', { days: [0] }))
  expect([idAt(sundays, PERTH, '2026-12-26', '23:59'), idAt(sundays, PERTH, '2026-12-27'), idAt(sundays, PERTH, '2026-12-27', '23:59'), idAt(sundays, PERTH, '2026-12-28')]).toEqual([undefined, 'sundays', 'sundays', undefined])
  expect(nextText(sundays, PERTH, '2026-12-27', '08:00')).toBe('2026-12-28 00:00')
  const round = having(entry('round', '06:00', '06:00', { days: [0] }))
  expect([idAt(round, PERTH, '2026-12-27', '05:59'), idAt(round, PERTH, '2026-12-27', '06:00'), idAt(round, PERTH, '2026-12-28', '05:59'), idAt(round, PERTH, '2026-12-28', '06:00')]).toEqual([undefined, 'round', 'round', undefined])
  // On for good, there is nothing to wait for.
  expect(nextText(having(entry('always', '00:00', '24:00')), PERTH, '2026-12-27')).toBeUndefined()
  expect(nextText(having(entry('always', '06:00', '06:00')), PERTH, '2026-12-27')).toBeUndefined()
})

test('dates come back every year, over the end of one as well', () => {
  const table = having(NEW_YEAR)
  for (const [date, is, next] of [
    ['2026-12-30', undefined, '2026-12-31 00:00'],
    ['2026-12-31', 'newYear', '2027-01-02 00:00'],
    ['2027-01-01', 'newYear', '2027-01-02 00:00'],
    ['2027-01-02', undefined, '2027-12-31 00:00'],
    ['2027-07-01', undefined, '2027-12-31 00:00'],
    ['2028-01-01', 'newYear', '2028-01-02 00:00'],
  ] as const) {
    expect([date, idAt(table, PERTH, date, '00:00'), idAt(table, PERTH, date, '23:59'), nextText(table, PERTH, date, '12:00')]).toEqual([date, is, is, next])
  }
  const within = having(entry('within', '00:00', '24:00', { dates: [[12, 1], [12, 26]] }))
  expect([idAt(within, PERTH, '2026-11-30', '23:59'), idAt(within, PERTH, '2026-12-01'), idAt(within, PERTH, '2026-12-26', '23:59'), idAt(within, PERTH, '2026-12-27')]).toEqual([undefined, 'within', 'within', undefined])
  // Whatever day of the week it is, and whatever was picked for that before.
  expect(idAt(having({ ...NEW_YEAR, days: [] }), PERTH, '2026-12-31')).toBe('newYear')
})

test('the 29th of February is the 28th when there is none', () => {
  const leap = having(entry('leap', '00:00', '24:00', { dates: [[2, 29], [2, 29]] }))
  expect(['2027-02-27', '2027-02-28', '2027-03-01', '2028-02-28', '2028-02-29', '2028-03-01'].map(date => idAt(leap, PERTH, date, '12:00'))).toEqual([undefined, 'leap', undefined, undefined, 'leap', undefined])
  expect(nextText(leap, PERTH, '2027-03-01')).toBe('2028-02-29 00:00')
})

test('dates with hours are on for each of those days, and the night after the last is theirs too', () => {
  const table = having({ ...NEW_YEAR, from: half('20:00'), to: half('02:00') })
  for (const [date, time, is, next] of [
    ['2026-12-30', '21:00', undefined, '2026-12-31 20:00'],
    ['2026-12-31', '01:00', undefined, '2026-12-31 20:00'],
    ['2026-12-31', '23:00', 'newYear', '2027-01-01 02:00'],
    ['2027-01-01', '01:59', 'newYear', '2027-01-01 02:00'],
    ['2027-01-01', '12:00', undefined, '2027-01-01 20:00'],
    ['2027-01-02', '01:59', 'newYear', '2027-01-02 02:00'],
    ['2027-01-02', '02:00', undefined, '2027-12-31 20:00'],
  ] as const) {
    expect([date, time, idAt(table, PERTH, date, time), nextText(table, PERTH, date, time)]).toEqual([date, time, is, next])
  }
})

test('dates go before a time of day, and otherwise the one that is higher in the list', () => {
  const [early, late] = [entry('early', '18:00', '22:00'), entry('late', '21:00', '23:00')]
  expect([idAt(having(early, late), PERTH, '2026-12-27', '21:30'), idAt(having(late, early), PERTH, '2026-12-27', '21:30')]).toEqual(['early', 'late'])
  const both = wearsAt(having(PYJAMAS, NEW_YEAR), at(PERTH, '2026-12-31', '21:00'), PERTH)
  expect([both.span?.entry.id, both.waiting.map(({ entry: { id } }) => id)]).toEqual(['newYear', ['pyjamas']])
  // As one ends the other is on until its own end, and what changes next is told by who it is and not by any start or end.
  const table = having(late, early)
  expect(['18:00', '21:00', '22:00', '23:00'].map(time => [idAt(table, PERTH, '2026-12-27', time), nextText(table, PERTH, '2026-12-27', time)?.slice(11)])).toEqual([
    ['early', '21:00'],
    ['late', '23:00'],
    ['late', '23:00'],
    [undefined, '18:00'],
  ])
  expect(nextText(having(PYJAMAS, NEW_YEAR), PERTH, '2026-12-31', '21:00')).toBe('2027-01-02 00:00')
  expect(idAt(having(PYJAMAS, NEW_YEAR), PERTH, '2027-01-02')).toBe('pyjamas')
  // Two that follow each other leave no gap.
  const day = having(...HOURS.slice(0, 4).map(([name, from, to]) => entry(name, '00:00', '24:00', { from, to })))
  for (let half = 0; half < DAY_END; half++) expect(wearsAt(day, at(PERTH, '2026-12-27') + half * 1_800_000, PERTH)).toMatchObject({ span: {}, waiting: [] })
  expect([idAt(day, PERTH, '2026-12-27', '05:59'), idAt(day, PERTH, '2026-12-27', '06:00')]).toEqual(['Night', 'Morning'])
})

test('what is turned off is never on, and with nothing turned on there is nothing to look at the clock for', () => {
  const off = having({ ...PYJAMAS, isOn: false })
  expect([idAt(off, PERTH, '2026-12-27', '21:00'), nextText(off, PERTH, '2026-12-27'), hasPlans(off), hasPlans(having(PYJAMAS)), hasPlans(NO_PLANS)]).toEqual([undefined, undefined, false, true, false])
})

test('dressed by hand, that stays until the time is over, and the next time it is as scheduled again', () => {
  const now = wearsAt(having(PYJAMAS), at(PERTH, '2026-12-27', '21:00'), PERTH)
  const byHand = { id: 'pyjamas', day: now.span?.day ?? 0, everyone: wearing('beret') }
  const table: Timetable = { ...having(PYJAMAS), byHand }
  for (const [date, time, is, next] of [
    ['2026-12-27', '21:00', 'pyjamas by hand', '2026-12-28 06:00'],
    ['2026-12-28', '05:59', 'pyjamas by hand', '2026-12-28 06:00'],
    ['2026-12-28', '06:00', undefined, '2026-12-28 20:00'],
    ['2026-12-28', '20:00', 'pyjamas', '2026-12-29 06:00'],
    // A clock that is set back a day has not been there yet.
    ['2026-12-26', '21:00', 'pyjamas', '2026-12-27 06:00'],
  ] as const) {
    expect([date, time, idAt(table, PERTH, date, time), nextText(table, PERTH, date, time)]).toEqual([date, time, is, next])
  }
  expect(wearsAt(table, at(PERTH, '2026-12-27', '23:00'), PERTH).everyone).toEqual(byHand.everyone)
  // On at any hour, it is over at the same time a day later.
  const always = { ...having(entry('always', '00:00', '24:00')), byHand: { ...byHand, id: 'always' } }
  expect([idAt(always, PERTH, '2026-12-27', '21:00'), nextText(always, PERTH, '2026-12-27', '21:00'), idAt(always, PERTH, '2026-12-28')]).toEqual(['always by hand', '2026-12-28 00:00', 'always'])
  // Whatever else begins meanwhile waits until then.
  const more = { ...having(entry('party', '22:00', '23:00'), NEW_YEAR, PYJAMAS), byHand: { ...byHand, day: byHand.day + 4 } }
  expect([idAt(more, PERTH, '2026-12-31', '22:30'), nextText(more, PERTH, '2026-12-31', '22:30')]).toEqual(['pyjamas by hand', '2027-01-01 06:00'])
  // What it was put on over is turned off or gone, and so is that.
  expect(idAt({ ...table, entries: [{ ...PYJAMAS, isOn: false }] }, PERTH, '2026-12-27', '21:00')).toBeUndefined()
  expect(idAt({ ...table, entries: [] }, PERTH, '2026-12-27', '21:00')).toBeUndefined()
  // Over dates it stays for all of them.
  const dates = { ...having(NEW_YEAR), byHand: { id: 'newYear', day: byHand.day + 4, everyone: wearing('beret') } }
  expect([idAt(dates, PERTH, '2027-01-01', '12:00'), nextText(dates, PERTH, '2026-12-31', '12:00'), idAt(dates, PERTH, '2027-12-31', '12:00')]).toEqual(['newYear by hand', '2027-01-02 00:00', 'newYear'])
})

test('skipped for today, it is as if it were not there until it is over, and the next one in line has its turn', () => {
  const skipping = (table: Timetable, date: string, time: string): Timetable => {
    const now = at(PERTH, date, time)
    const { span } = wearsAt(table, now, PERTH)
    return { ...table, skipped: span === undefined ? [] : [skipOf(span, now, PERTH)] }
  }
  // After midnight, "today" is still that night, and the evening to come is another.
  for (const [date, time] of [
    ['2026-12-27', '21:00'],
    ['2026-12-28', '01:00'],
  ] as const) {
    const table = skipping(having(PYJAMAS), date, time)
    expect(['21:00', '23:59'].map(one => idAt(table, PERTH, '2026-12-27', one))).toEqual([undefined, undefined])
    expect([idAt(table, PERTH, '2026-12-28', '05:59'), idAt(table, PERTH, '2026-12-28', '20:00'), nextText(table, PERTH, '2026-12-28', '01:00')]).toEqual([undefined, 'pyjamas', '2026-12-28 20:00'])
    expect(wearsAt(table, at(PERTH, '2026-12-27', '22:00'), PERTH).skipped.map(one => one.entry.id)).toEqual(['pyjamas'])
  }
  // Out of several days it is only this one, until midnight.
  const dates = skipping(having(NEW_YEAR, PYJAMAS), '2026-12-31', '12:00')
  expect([idAt(dates, PERTH, '2026-12-31', '12:00'), idAt(dates, PERTH, '2026-12-31', '21:00'), idAt(dates, PERTH, '2027-01-01')]).toEqual([undefined, 'pyjamas', 'newYear'])
  expect([nextText(dates, PERTH, '2026-12-31', '12:00'), nextText(dates, PERTH, '2026-12-31', '21:00')]).toEqual(['2026-12-31 20:00', '2027-01-01 00:00'])
  // The very same day a year later it is on.
  expect(idAt(dates, PERTH, '2027-12-31', '12:00')).toBe('newYear')
})

test('as the clocks go forward or back, it is still from the time to the time on the wall', () => {
  const table = having(PYJAMAS)
  for (const [zone, before, after, hours] of [
    // Forward in the night.
    [NEW_YORK, '2026-03-07', '2026-03-08', 9],
    [SYDNEY, '2026-10-03', '2026-10-04', 9],
    [LORD_HOWE, '2026-10-03', '2026-10-04', 9.5],
    // Back.
    [NEW_YORK, '2026-10-31', '2026-11-01', 11],
    [SYDNEY, '2026-04-04', '2026-04-05', 11],
    [LORD_HOWE, '2026-04-04', '2026-04-05', 10.5],
    // An ordinary night, and a zone that is a quarter of an hour off.
    [KATHMANDU, '2026-12-27', '2026-12-28', 10],
  ] as const) {
    const from = at(zone, before, '20:00')
    const next = nextAt(table, from, zone)
    expect([before, says(zone, next?.at), ((next?.at ?? 0) - from) / 3_600_000]).toEqual([before, `${after} 06:00`, hours])
    expect([idAt(table, zone, before, '19:59'), idAt(table, zone, after, '05:59'), idAt(table, zone, after, '06:00')]).toEqual([undefined, 'pyjamas', undefined])
  }
})

test('a time that comes twice is only on once, and one that never comes does not get him stuck', () => {
  // In New York the clock goes from 2:00 back to 1:00 on the first of November, and from 2:00 on to 3:00 on the eighth of March.
  const twice = having(entry('twice', '01:00', '01:30'))
  const midnight = at(NEW_YORK, '2026-11-01')
  const on = Array.from({ length: 5 * 60 }, (_, minute) => wearsAt(twice, midnight + minute * 60_000, NEW_YORK).span !== undefined)
  expect([on.filter(Boolean).length, on.indexOf(true)]).toEqual([30, 60])
  for (const [from, to] of [
    ['02:00', '02:30'],
    ['02:30', '03:00'],
    ['01:30', '02:30'],
    ['02:30', '03:30'],
  ] as const) {
    const table = having(entry('never', from, to))
    let now = at(NEW_YORK, '2026-03-07', '12:00')
    // It goes on to the days after, and never stands still.
    for (let i = 0; i < 6; i++) {
      const { at: next = 0 } = nextAt(table, now, NEW_YORK) ?? {}
      expect([from, i, next > now]).toEqual([from, i, true])
      now = next
    }
    expect(says(NEW_YORK, now)?.slice(0, 10)).toBe(from.startsWith('02') && to < '03:30' ? '2026-03-11' : '2026-03-10')
  }
  // Of an hour that is half skipped the other half is left.
  const half = having(entry('half', '02:30', '03:30'))
  expect(['01:59', '03:00', '03:29', '03:30'].map(time => idAt(half, NEW_YORK, '2026-03-08', time))).toEqual([undefined, 'half', 'half', undefined])
  // In Havana there was no midnight on the eighth of March 2026, and the first hour of the second of November 2025 came twice.
  const sunday = having(entry('sunday', '00:00', '24:00', { days: [0] }), entry('saturday', '00:00', '24:00', { days: [6] }))
  expect([says(HAVANA, nextAt(sunday, at(HAVANA, '2026-03-07', '12:00'), HAVANA)?.at), nextText(sunday, HAVANA, '2026-03-08', '12:00')]).toEqual(['2026-03-08 01:00', '2026-03-09 00:00'])
  expect(nextText(sunday, HAVANA, '2025-11-01', '12:00')).toBe('2025-11-02 00:00')
})

/** The same numbers every time. */
const dice = (seed: number) => (sides: number): number => {
  seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648
  return Math.floor((seed / 2_147_483_648) * sides)
}
const anything = (roll: (sides: number) => number): Timetable => {
  const entries = Array.from({ length: 1 + roll(5) }, (_, i): Entry => {
    const isAllDay = roll(4) === 0
    const month = 11 + roll(3)
    const dates = [[month > 12 ? month - 12 : month, 1 + roll(28)], [1 + roll(2) * 11, 1 + roll(28)]] as const
    return {
      ...entry(String(i), '00:00', '24:00'),
      isOn: roll(6) > 0,
      from: isAllDay ? 0 : roll(48),
      to: isAllDay ? 48 : 1 + roll(48),
      days: EVERY_DAY.filter(day => roll(2) === 0 || day === i),
      ...(roll(3) === 0 && { dates }),
    }
  })
  const day = Date.UTC(2026, 11, 20) / DAY + roll(20)
  return { entries, ...(roll(2) === 0 && { byHand: { id: String(roll(entries.length)), day, everyone: wearing('beret') } }), skipped: roll(2) === 0 ? [{ id: String(roll(entries.length)), day }] : [] }
}

test('whatever is scheduled, nothing changes before the next change, and then something does', () => {
  const roll = dice(7)
  // Around New Year, and around a change of the clocks in the north and in the south.
  for (const [zone, around] of [
    [PERTH, '2026-12-20'],
    [NEW_YORK, '2026-10-28'],
    [LORD_HOWE, '2026-10-01'],
    [HAVANA, '2026-03-04'],
  ] as const) {
    for (let i = 0; i < 25; i++) {
      const table = anything(roll)
      const now = at(zone, around) + roll(9 * 96) * 900_000 + roll(900_000)
      const key = (ms: number): string => {
        const { span, isByHand } = wearsAt(table, ms, zone)
        return `${span?.entry.id}${isByHand}`
      }
      const next = nextAt(table, now, zone)?.at ?? Number.POSITIVE_INFINITY
      expect([next > now, nextEdge(table, now, zone) <= next]).toEqual([true, true])
      const quarters = Array.from({ length: 9 * 96 }, (_, k) => (Math.floor(now / 900_000) + 1 + k) * 900_000)
      const first = quarters.find(ms => key(ms) !== key(now))
      // What goes on and off again at the same moment is no change, so a next day's by hand or skip may come between.
      if (first !== undefined) expect([i, next]).toEqual([i, first])
      else expect([i, next > (quarters.at(-1) ?? 0)]).toEqual([i, true])
    }
  }
})

test('what is on agrees with the clock on the wall and a calendar, worked out another way', () => {
  const roll = dice(11)
  const isOn = ({ from, to, days, dates, isOn: isTurnedOn }: Entry, date: Date, now: number): boolean => {
    const isDay = (day: Date): boolean => {
      if (dates === undefined) return days.includes(day.getUTCDay())
      const number = (month: number, one: number): number => month * 100 + one
      const [is, first, last] = [number(day.getUTCMonth() + 1, day.getUTCDate()), number(...dates[0]), number(...dates[1])]
      return first <= last ? first <= is && is <= last : is >= first || is <= last
    }
    const yesterday = new Date(date.getTime() - DAY)
    return isTurnedOn && (from < to ? isDay(date) && from <= now && now < to : (isDay(date) && now >= from) || (isDay(yesterday) && now < to))
  }
  // The last three are around the clocks going forward.
  for (const [zone, around, days] of [
    [PERTH, '2026-11-01', 100],
    [NEW_YORK, '2026-03-07', 3],
    [LORD_HOWE, '2026-10-03', 3],
    [HAVANA, '2026-03-07', 3],
  ] as const) {
    for (let i = 0; i < 1000; i++) {
      const { entries } = anything(roll)
      const ms = at(zone, around) + roll(days * 24 * 60) * 60_000
      const { day, minutes } = zone.at(ms)
      const on = entries.filter(one => isOn(one, new Date(day * DAY), Math.floor(minutes / 30)))
      const first = on.find(({ dates }) => dates !== undefined) ?? on[0]
      expect([around, i, wearsAt({ entries, skipped: [] }, ms, zone).span?.entry.id]).toEqual([around, i, first?.id])
    }
  }
})

test('by `Date`, the computer it runs on has the same time as by the rules of its own time zone', () => {
  const own = zoneOf(new Intl.DateTimeFormat().resolvedOptions().timeZone)
  const start = Date.UTC(2026, 0, 1)
  for (let hour = 0; hour < 24 * 800; hour += 5) {
    const ms = start + hour * 3_600_000 + 60_000 * (hour % 60)
    expect([ms, HERE.at(ms)]).toEqual([ms, own.at(ms)])
    const { day, minutes } = HERE.at(ms)
    expect([ms, HERE.ms(day, minutes)]).toEqual([ms, own.ms(day, minutes)])
  }
  expect([HERE.ms(20_000, 48 * 30), HERE.at(HERE.ms(20_000, 90))]).toEqual([HERE.ms(20_001, 0), { day: 20_000, minutes: 90 }])
  expect(weekdayOf(Date.UTC(2026, 11, 27) / DAY)).toBe(0)
})

// ---- What is kept ----

const all = (kept: unknown, ...steps: Step[]): unknown => steps.reduce<unknown>(stepped, kept)

test('each thing that is done to it is only about one entry, and done twice is as if done once', () => {
  const [a, b, c] = [entry('a', '01:00', '02:00'), entry('b', '02:00', '03:00'), entry('c', '03:00', '04:00')]
  const start = all(undefined, { is: 'put', entry: a }, { is: 'put', entry: b }, { is: 'put', entry: c })
  const ids = (kept: unknown): string => timetableFrom(kept).entries.map(({ id, isOn }) => (isOn ? id : id.toUpperCase())).join('')
  // The newest comes first, as with the favourites.
  expect(ids(start)).toBe('cba')
  const steps: Step[] = [
    { is: 'put', entry: { ...b, from: 9 } },
    { is: 'put', entry: entry('d', '05:00', '06:00') },
    { is: 'gone', id: 'a' },
    { is: 'first', id: 'a' },
    { is: 'switched', id: 'c', isOn: false },
    { is: 'dressed', byHand: { id: 'b', day: 5, everyone: wearing('beret') } },
    { is: 'undressed' },
    { is: 'skipped', skip: { id: 'b', day: 5 } },
    { is: 'unskipped', skip: { id: 'b', day: 5 } },
  ]
  expect(steps.map(step => ids(all(start, step)))).toEqual(['cba', 'dcba', 'cb', 'acb', 'Cba', 'cba', 'cba', 'cba', 'cba'])
  for (const step of steps) expect([step.is, all(start, step, step)]).toEqual([step.is, all(start, step)])
  // What two sessions do to different ones comes to the same, whoever is first.
  for (const [i, one] of steps.slice(0, 3).entries()) for (const other of steps.slice(4, 5)) expect([i, ids(all(start, one, other))]).toEqual([i, ids(all(start, other, one))])
  // Nothing happens to one that was taken out over there, but for being put back if it is changed here.
  expect([ids(all(start, { is: 'gone', id: 'c' }, { is: 'switched', id: 'c', isOn: true })), ids(all(start, { is: 'gone', id: 'c' }, { is: 'first', id: 'c' })), ids(all(start, { is: 'gone', id: 'b' }, { is: 'put', entry: b }))]).toEqual(['ba', 'ba', 'bca'])
})

test('once it is changed, or taken out, what was done about it before is over', () => {
  const byHand = { id: 'pyjamas', day: 5, everyone: wearing('beret') }
  const kept = all(undefined, { is: 'put', entry: PYJAMAS }, { is: 'put', entry: NEW_YEAR }, { is: 'skipped', skip: { id: 'pyjamas', day: 5 } }, { is: 'skipped', skip: { id: 'newYear', day: 6 } }, { is: 'dressed', byHand })
  const left = (step: Step): unknown => {
    const { byHand: by, skipped } = timetableFrom(all(kept, step))
    return [by?.id, ...skipped.map(({ id }) => id)]
  }
  expect(left({ is: 'first', id: 'pyjamas' })).toEqual(['pyjamas', 'pyjamas', 'newYear'])
  for (const step of [{ is: 'gone', id: 'pyjamas' }, { is: 'switched', id: 'pyjamas', isOn: false }, { is: 'put', entry: PYJAMAS }] as const) expect([step.is, left(step)]).toEqual([step.is, [undefined, 'newYear']])
  // Another one only ends what was put on by hand if it is on now itself.
  expect([left({ is: 'put', entry: NEW_YEAR }), left({ is: 'put', entry: NEW_YEAR, isNow: true })]).toEqual([
    ['pyjamas', 'pyjamas'],
    [undefined, 'pyjamas'],
  ])
  expect(left({ is: 'skipped', skip: { id: 'pyjamas', day: 9 } })).toEqual(['pyjamas', 'newYear', 'pyjamas'])
})

test('nonsense makes way, and something from a newer version is left as it is', () => {
  for (const kept of [undefined, null, 0, 'schedule', true, [], [PYJAMAS], {}, { entries: 7 }, { entries: 'pyjamas', skipped: {}, byHand: [] }, { entries: [null, 3, 'x', {}, { id: 'x' }, { ...PYJAMAS, id: '' }, { ...PYJAMAS, id: 5 }], byHand: { id: 3 }, skipped: [null, { id: 'x' }, { id: 'x', day: 1.5 }] }]) {
    expect([kept, timetableFrom(kept)]).toEqual([kept, NO_PLANS])
    expect(timetableFrom(stepped(kept, { is: 'put', entry: PYJAMAS })).entries).toEqual([PYJAMAS])
  }
  // Each of these is something no version has ever kept.
  const odd: Record<string, unknown>[] = [{ from: -1 }, { from: 48 }, { from: 1.5 }, { from: '20' }, { to: 0 }, { to: 49 }, { days: [] }, { days: [7] }, { days: 'every' }, { dates: null }, { dates: [] }, { dates: [[12, 31]] }, { dates: [[13, 1], [1, 1]] }, { dates: [[2, 30], [3, 1]] }, { dates: [[4, 31], [5, 1]] }, { dates: 'Easter' }]
  for (const one of odd) expect([one, timetableFrom({ entries: [{ ...PYJAMAS, ...one }, NEW_YEAR] }).entries.map(({ id }) => id)]).toEqual([one, ['newYear']])
  expect(timetableFrom({ entries: [PYJAMAS, { ...NEW_YEAR, id: 'pyjamas' }] }).entries).toEqual([PYJAMAS])
  const { entries } = timetableFrom({ entries: [{ ...PYJAMAS, days: [6, 0, 0, 'x'], everyone: { him: { hat: 'nothing-like-it' } }, shoes: 'red' }] })
  expect(entries).toEqual([{ ...PYJAMAS, days: [0, 6], everyone: NOBODY }])
  // A newer version has a kind of time this one doesn't know, and more to say about it all.
  const newer = { entries: [{ id: 'moon', phase: 'full' }, { ...PYJAMAS, music: 'a lullaby' }], skipped: [{ id: 'moon', until: 'dawn' }], mood: 'sleepy' }
  const after = all(newer, { is: 'put', entry: NEW_YEAR }, { is: 'switched', id: 'pyjamas', isOn: false }, { is: 'skipped', skip: { id: 'newYear', day: 3 } }, { is: 'first', id: 'pyjamas' }, { is: 'sung' } as unknown as Step)
  expect(after).toEqual({ entries: [{ ...PYJAMAS, music: 'a lullaby', isOn: false }, NEW_YEAR, { id: 'moon', phase: 'full' }], skipped: [{ id: 'moon', until: 'dawn' }, { id: 'newYear', day: 3 }], mood: 'sleepy' })
})

test('a team is worn as it is drawn now, and as it was if it is gone', () => {
  const { sleepover } = CREWS
  if (sleepover === undefined) throw new Error('there are no pyjamas')
  const [known, gone] = timetableFrom({ entries: [{ ...PYJAMAS, crew: 'sleepover' }, { ...NEW_YEAR, crew: 'toString' }] }).entries
  expect([known?.everyone, known?.crew]).toEqual([{ him: sleepover.him, minis: sleepover.minis }, 'sleepover'])
  expect([gone?.everyone, gone?.crew]).toEqual([NEW_YEAR.everyone, undefined])
})

// ---- Picking a time, and saying it ----

test('stepping through times and dates goes round, and one day stays one day', () => {
  const round = <T,>(from: T, step: (now: T) => T, times: number): T[] => {
    const seen = [from]
    for (let i = 0; i < times; i++) seen.push(step(seen.at(-1) as T))
    return seen
  }
  for (const by of [1, -1]) {
    const [froms, tos] = [round(0, now => laterFrom(now, by), 48), round(DAY_END, now => laterTo(now, by), 48)]
    expect([froms.at(-1), new Set(froms).size, Math.min(...froms), Math.max(...froms)]).toEqual([0, 48, 0, 47])
    expect([tos.at(-1), new Set(tos).size, Math.min(...tos), Math.max(...tos)]).toEqual([48, 48, 1, 48])
  }
  type Dates = NonNullable<When['dates']>
  const [one, newYear]: [Dates, Dates] = [[[12, 27], [12, 27]], [[12, 31], [1, 1]]]
  const days = round(one, now => movedDates(now, 0, 'day', 1), 366)
  expect([days.at(-1), new Set(days.map(String)).size, days.every(([first, last]) => String(first) === String(last))]).toEqual([one, 366, true])
  expect([movedDates(newYear, 0, 'day', -1), movedDates(newYear, 0, 'month', 1), movedDates(newYear, 1, 'day', 1), movedDates(newYear, 1, 'month', -1)]).toEqual([
    [[12, 30], [12, 31]],
    [[1, 31], [2, 1]],
    [[12, 31], [1, 2]],
    [[12, 31], [12, 1]],
  ])
  // The end of a longer month is the end of a shorter one, and there is a 29th of February to be had.
  expect([movedDates([[1, 31], [1, 31]], 0, 'month', 1), movedDates([[3, 31], [3, 31]], 1, 'month', 1)]).toEqual([
    [[2, 29], [2, 29]],
    [[3, 31], [4, 30]],
  ])
  for (const now of round(newYear, before => movedDates(before, 0, 'month', 1), 24).flat()) expect(now[1] >= 1 && now[1] <= daysIn(now[0])).toBe(true)
})

test('it is said in words', () => {
  for (const [when, words] of [
    [PYJAMAS, 'Every day, 20:00 to 06:00'],
    [{ ...PYJAMAS, days: WEEKDAYS }, 'Weekdays, 20:00 to 06:00'],
    [{ ...PYJAMAS, days: WEEKENDS, from: 0, to: 48 }, 'Weekends, all day'],
    [{ ...PYJAMAS, days: [0], from: 0, to: 13 }, 'Sundays, midnight to 06:30'],
    [{ ...PYJAMAS, days: [0, 5, 1], to: 48 }, 'Mon, Fri, Sun, 20:00 to midnight'],
    [NEW_YEAR, '31 December to 1 January'],
    [{ ...NEW_YEAR, dates: [[2, 29], [2, 29]], from: 1 }, '29 February, 00:30 to midnight'],
  ] as const) {
    expect(whenText(when)).toBe(words)
  }
  // On a Sunday at nine in the evening.
  const now = at(PERTH, '2026-12-27', '21:00')
  for (const [date, time, until, from] of [
    ['2026-12-27', '23:30', '23:30', 'at 23:30'],
    ['2026-12-28', '00:00', 'midnight', 'at midnight'],
    ['2026-12-28', '06:00', '06:00', 'at 06:00'],
    ['2026-12-28', '21:00', 'tomorrow 21:00', 'tomorrow at 21:00'],
    ['2026-12-29', '00:00', 'the end of tomorrow', 'on Tuesday'],
    ['2026-12-31', '09:00', 'Thursday 09:00', 'on Thursday at 09:00'],
    ['2027-01-02', '00:00', 'the end of Friday', 'on Saturday'],
    ['2027-01-04', '00:00', 'the end of 3 January', 'on 4 January'],
    ['2027-02-04', '09:00', '4 February 09:00', 'on 4 February at 09:00'],
  ] as const) {
    expect([date, time, untilText(at(PERTH, date, time), now, PERTH), fromText(at(PERTH, date, time), now, PERTH)]).toEqual([date, time, until, from])
  }
})
