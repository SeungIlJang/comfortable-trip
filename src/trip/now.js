// "지금 할 일" 계산. 순수 함수. now는 절대 시각(ms), 폰 시간대는 화면에 함께 보여 줄 때만 쓴다.
//
// 여행 전체 일정을 날짜·순서대로 한 줄로 놓고(A안·B안을 고른 날은 고른 안만, 안 고른 날은 공통 일정만)
//   지금(current): 가장 최근에 시작한 시각 있는 일정. 끝 시각이 있으면 그때까지,
//                  없으면 같은 날 다음 시각 있는 일정 전까지, 그것도 없으면 그날 자정까지
//   이어서(between): 그 뒤에 오는 시각 없는 일정들(다음 시각 있는 일정 전까지). "시각 미정"으로 순서대로 보여 준다
//   다음(next): 아직 시작하지 않은 첫 시각 있는 일정(다음 날이어도)
// 자정을 넘는 일정(22:00~01:00)은 다음 날 새벽에도 "지금"이다.
import { zonedToInstant, instantToZoned, addDays } from '../time/zoned.js'
import { itemTimezone, activeItems, needsChoice, todayOf, dayTimezone, phaseOf } from './timeline.js'

const MINUTE = 60000

// 전체 일정 한 줄. 시각 없는 일정은 start가 null
export function sequence(doc, chosen = {}) {
  const rows = []
  for (const [dayIndex, day] of doc.days.entries()) {
    const items = activeItems(day, chosen)
    for (const item of items) {
      const tz = itemTimezone(doc, day, item)
      const start = item.time ? zonedToInstant(day.date, item.time, tz) : null
      let end = null
      if (start !== null && item.endTime) {
        end = zonedToInstant(item.endTime < item.time ? addDays(day.date, 1) : day.date, item.endTime, tz)
      }
      rows.push({ item, day, dayIndex, tz, start, end })
    }
  }
  // 끝이 없는 일정: 같은 날 다음 시각 있는 일정 전까지, 없으면 그날 자정(그 일정의 시간대)까지
  for (const [index, row] of rows.entries()) {
    if (row.start === null) continue
    if (row.end !== null) { row.until = row.end; continue }
    const next = rows.slice(index + 1).find(other => other.day === row.day && other.start !== null && other.start > row.start)
    row.until = next ? next.start : zonedToInstant(addDays(row.day.date, 1), null, row.tz)
  }
  return rows
}

export function nowView(doc, chosen, now) {
  const rows = sequence(doc, chosen)
  const phase = phaseOf(doc, now)
  const today = todayOf(doc, now)
  const nextIndex = rows.findIndex(row => row.start !== null && row.start > now)
  const next = nextIndex >= 0 ? rows[nextIndex] : null

  // 가장 최근에 시작한 일정
  let lastIndex = -1
  rows.forEach((row, index) => { if (row.start !== null && row.start <= now) lastIndex = index })
  const last = lastIndex >= 0 ? rows[lastIndex] : null
  const current = last && now < last.until ? last : null
  // 끝났지만 같은 날이고 아직 다음 일정 전이면 "방금 끝난 일정"으로 보여 준다
  const finished = !current && last && (!next || next.day === last.day) && sameDay(last, now) ? last : null

  // 이어서 할 시각 미정 일정: 지금(또는 방금 끝난) 일정 뒤부터 다음 일정 전까지.
  // 지금 일정이 없으면, 다음 일정과 같은 날이고 그날이 오늘인 시각 미정 일정(그날 첫 일정 전 할 일)
  const end = nextIndex >= 0 ? nextIndex : rows.length
  let between = []
  if (current || finished) {
    between = rows.slice(lastIndex + 1, end).filter(row => row.start === null)
  } else if (next && today && next.day === today) {
    let from = nextIndex
    while (from > 0 && rows[from - 1].start === null && rows[from - 1].day === next.day) from--
    between = rows.slice(from, nextIndex)
  }

  const after = next ? rows.slice(nextIndex + 1).filter(row => row.day === next.day) : []
  const here = current?.tz ?? finished?.tz ?? (today ? dayTimezone(doc, today) : next?.tz ?? doc.trip.homeTimezone)
  return {
    phase,
    today,
    todayChoice: Boolean(today && needsChoice(today, chosen)),
    here,
    current,
    finished,
    between,
    next,
    after,
    toNext: next ? next.start - now : null,
    leftInCurrent: current ? current.until - now : null
  }
}

function sameDay(row, now) {
  return instantToZoned(now, row.tz).date === row.day.date || (row.end !== null && now < row.end)
}

// 연결된 가이드: 일정의 가이드, 그다음 그 일정이 쓰는 예약의 가이드
export function guidesFor(doc, item) {
  const ids = [item.guideId, item.bookingId ? doc.bookings.find(booking => booking.id === item.bookingId)?.guideId : null]
  return [...new Set(ids.filter(Boolean))].map(id => doc.guides.find(guide => guide.id === id)).filter(Boolean)
}

// "1시간 20분", "35분", "1분 안", "2일 3시간"
export function durationLabel(ms) {
  if (ms === null || ms === undefined) return ''
  const minutes = Math.max(0, Math.ceil(ms / MINUTE))
  if (minutes < 1) return '곧'
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  const rest = minutes % 60
  if (days) return hours ? `${days}일 ${hours}시간` : `${days}일`
  if (hours) return rest ? `${hours}시간 ${rest}분` : `${hours}시간`
  return `${rest}분`
}

// 그 장소의 시각과, 폰의 시간대가 다르면 폰 시각도
export function clockLabels(now, placeTz, phoneTz) {
  const place = instantToZoned(now, placeTz)
  const phone = phoneTz && phoneTz !== placeTz ? instantToZoned(now, phoneTz) : null
  return { place, phone: phone && (phone.date !== place.date || phone.time !== place.time) ? phone : null }
}

// 기기의 시간대(화면 표시용). 계산에는 쓰지 않는다
export function phoneTimezone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone ?? null } catch { return null }
}
