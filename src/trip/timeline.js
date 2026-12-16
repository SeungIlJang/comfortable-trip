// 여행의 시간 계산: 시간대 고르기, A안·B안, 여행 시작·끝, 시기(출발 전·여행 중·다녀온 뒤), D-day, 오늘.
// 모든 함수는 순수 함수다. now는 절대 시각(ms)으로 받고 폰의 시간대는 쓰지 않는다.
import { zonedToInstant, instantToZoned, addDays, daysBetween } from '../time/zoned.js'

export function destinationOf(doc, day) {
  return doc.trip.destinations.find(destination => destination.id === day?.destinationId) ?? null
}

export function dayTimezone(doc, day) {
  return destinationOf(doc, day)?.timezone ?? doc.trip.homeTimezone
}

const MOVING = new Set(['flight', 'ferry', 'train', 'bus'])

// 일정의 시간대:
//   1. item.timezone
//   2. 같은 날·같은 시각인 연결 예약의 출발(도착) 시간대
//   3. 같은 날 비행기·배 등으로 시간대를 옮기는 날이면, 그 일정보다 뒤에 있는 출발 일정의 출발 시간대,
//      없으면 앞에 있는 도착의 시간대 (예: 출국일 "김포공항 도착 권장"은 서울 시각, 도착 뒤 일정은 현지 시각)
//      timezone 칸이 없던 이전 파일도 맞게 읽으려는 것
//   4. 그날 목적지 → homeTimezone
export function itemTimezone(doc, day, item) {
  if (item.timezone) return item.timezone
  const bookingOf = entry => entry.bookingId ? doc.bookings.find(booking => booking.id === entry.bookingId) : null
  const booking = bookingOf(item)
  for (const end of [booking?.start, booking?.end]) {
    if (end?.timezone && end.date === day.date && end.time && end.time === item.time) return end.timezone
  }
  const index = day.items.indexOf(item)
  const moves = day.items.map((entry, at) => ({ at, booking: bookingOf(entry) }))
    .filter(({ booking: move }) => move && MOVING.has(move.type) && move.start?.timezone && move.end?.timezone && move.start.timezone !== move.end.timezone)
  const departing = moves.find(({ at, booking: move }) => at > index && move.start.date === day.date)
  if (departing) return departing.booking.start.timezone
  const arrived = moves.findLast(({ at, booking: move }) => at < index && move.end.date === day.date)
  if (arrived) return arrived.booking.end.timezone
  return dayTimezone(doc, day)
}

// ---- A안·B안 ----

// 그날 고른 안의 id. 안이 없는 날이거나 아직 안 골랐으면 null
export function chosenOption(day, chosen) {
  if (!day.options?.length) return null
  const id = chosen?.[day.date]
  return day.options.some(option => option.id === id) ? id : null
}

export const needsChoice = (day, chosen) => Boolean(day.options?.length) && !chosenOption(day, chosen)

// 알림·지금 할 일에 쓰는 일정. 안을 고른 날은 공통 일정 + 고른 안, 아직 안 고른 날은 공통 일정만
export function activeItems(day, chosen) {
  if (!day.options?.length) return day.items
  const pick = chosenOption(day, chosen)
  return day.items.filter(item => item.option === null || item.option === pick)
}

// 일정 화면에서 보여 줄 안별 묶음
export function optionLanes(day) {
  return day.options.map(option => ({ option, items: day.items.filter(item => item.option === null || item.option === option.id) }))
}

// ---- 시각 ----

// 일정 하나의 시작·끝 절대 시각. 시각이 없으면 start·end가 null
export function itemSpan(doc, day, item) {
  const tz = itemTimezone(doc, day, item)
  if (!item.time) return { tz, start: null, end: null }
  const start = zonedToInstant(day.date, item.time, tz)
  if (!item.endTime) return { tz, start, end: null }
  const endDate = item.endTime < item.time ? addDays(day.date, 1) : day.date
  return { tz, start, end: zonedToInstant(endDate, item.endTime, tz) }
}

function firstTimedItem(doc) {
  for (const day of doc.days) {
    const item = day.items.find(entry => entry.time)
    if (item) return { day, item }
    if (day.items.length) return { day, item: day.items[0] }
  }
  return null
}

// 여행 시작: 첫 일정(시각 있는 것)의 시각. 없으면 첫날 00:00(그날 시간대)
// 여행 끝: 마지막 날이 끝나는 자정. 자정을 넘는 일정이 있으면 그 끝
export function tripBounds(doc) {
  const days = doc.days
  if (!days.length) {
    const tz = doc.trip.homeTimezone
    return {
      start: zonedToInstant(doc.trip.startDate, null, tz),
      end: zonedToInstant(addDays(doc.trip.endDate, 1), null, tz),
      firstDate: doc.trip.startDate,
      firstTimezone: tz
    }
  }
  const first = firstTimedItem(doc)
  const firstDay = first?.day ?? days[0]
  const firstTimezone = first ? itemTimezone(doc, firstDay, first.item) : dayTimezone(doc, firstDay)
  const start = first?.item.time
    ? zonedToInstant(firstDay.date, first.item.time, firstTimezone)
    : zonedToInstant(firstDay.date, null, firstTimezone)
  const last = days.at(-1)
  let end = zonedToInstant(addDays(last.date, 1), null, dayTimezone(doc, last))
  for (const item of last.items) {
    const span = itemSpan(doc, last, item)
    if (span.end && span.end > end) end = span.end
  }
  return { start, end, firstDate: firstDay.date, firstTimezone }
}

export function phaseOf(doc, now) {
  const { start, end } = tripBounds(doc)
  if (now < start) return 'before'
  if (now < end) return 'during'
  return 'after'
}

// D-day: 첫 일정의 날짜와 시간대 기준 달력 날짜 차이. 출발일이면 0, 전날이면 1
export function daysUntilStart(doc, now) {
  const { firstDate, firstTimezone } = tripBounds(doc)
  return daysBetween(instantToZoned(now, firstTimezone).date, firstDate)
}

export function ddayLabel(days) {
  if (days > 0) return `D-${days}`
  if (days === 0) return 'D-day'
  return `D+${-days}`
}

// 오늘에 해당하는 날(그날 목적지 시간대의 날짜로 비교). 없으면 null
export function todayOf(doc, now) {
  let found = null
  for (const day of doc.days) {
    if (instantToZoned(now, dayTimezone(doc, day)).date === day.date) found = day
  }
  return found
}

// 지금 시각의 그 장소 날짜(홈 시간대)
export const todayIn = (now, timeZone) => instantToZoned(now, timeZone).date
