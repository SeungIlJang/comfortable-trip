// 알림 계산. 순수 함수: (여행들, 알림 설정, 지금) → 예약할 알림 목록.
// 기기 예약(src/notify/device.js)은 이 결과를 그대로 반영만 한다. 시각은 모두 절대 시각(ms)이라 폰 시간대가 바뀌어도 맞게 울린다.
//
// 종류 (시각은 설정에서 끄거나 바꿀 수 있다)
//   buy        구매 기한 7일 전·1일 전 09:00 (집 시간대). 안 산 것만
//   packing    출발 3일 전 09:00, 전날 20:00 (집 시간대). 안 챙긴 준비물의 수와 이름 + 날짜 없는 "출발 전 할 일". 다 챙겼으면 보내지 않는다
//   tasks      날짜 있는 "출발 전 할 일": 그 전날 09:00
//   departure  출발일 07:00(첫 일정이 이르면 90분 전, 첫 일정의 시간대). 안 챙긴 것이 있으면 맨 앞에(없으면 못 떠나는 것 먼저)
//   daily      여행 둘째 날부터 매일 08:00(그날 첫 일정이 이르면 60분 전, 그날 시간대). 그날 첫 일정.
//              A안·B안을 아직 안 골랐으면 고르라고 한다
//   bookings   시각이 있는 예약의 시작 전: 항공 180분, 열차·버스·배 60분, 식당·체험·입장권·렌터카 30분 (그곳 시각).
//              안 샀으면 맨 앞에 적고, 타는 곳·예약번호를 함께. 고르지 않은 안에서만 쓰는 예약은 뺀다. 교통패스는 시각이 없어 뺀다
//   checkout   숙소 체크아웃·렌터카 반납 60분 전
//   undecided  후보가 남은(아직 안 정한) 식당·일정의 2시간 전
//   items      (기본 꺼짐) 예약이 없는 일반 일정 10분 전
//   evening    (기본 꺼짐) 여행 중 매일 21:00 내일 미리보기(내일 첫 일정, 안 고르기)
// 이미 지난 시각은 넣지 않는다(늦게 가져온 경우 홈이 남은 준비를 바로 보여 준다). iOS 제한(64개) 때문에 60개만:
// 넘치면 일반 일정·저녁 미리보기보다 나머지(예약·체크아웃 등)를 먼저 남기고, 같은 무리 안에서는 가까운 것부터.
import { zonedToInstant, addDays } from '../time/zoned.js'
import { tripBounds, phaseOf, dayTimezone, activeItems, needsChoice, itemTimezone, itemSpan } from '../trip/timeline.js'
import { itemUndecided, bookingUndecided } from '../trip/decide.js'
import { packingLeft, packingMessage, isEssential, PACKING, TASKS } from '../trip/checklist.js'
import { dateLabel } from '../utils/format.js'
import { buyWords } from '../trip/labels.js'

export const LIMIT = 60

export const DEFAULT_NOTIFY = Object.freeze({
  enabled: false, // 사용자가 켰는지(설명을 보고 "알림 받기"를 누름)
  asked: false, // 홈의 알림 안내 카드를 봤는지
  buy: { on: true, slots: [{ daysBefore: 7, time: '09:00', on: true }, { daysBefore: 1, time: '09:00', on: true }] },
  packing: { on: true, slots: [{ daysBefore: 3, time: '09:00', on: true }, { daysBefore: 1, time: '20:00', on: true }] },
  tasks: { on: true, daysBefore: 1, time: '09:00' },
  departure: { on: true, time: '07:00', leadMinutes: 90 },
  daily: { on: true, time: '08:00', leadMinutes: 60 },
  bookings: { on: true, flightMinutes: 180, moveMinutes: 60, otherMinutes: 30 },
  checkout: { on: true, leadMinutes: 60 },
  undecided: { on: true, leadMinutes: 120 },
  items: { on: false, leadMinutes: 10 },
  evening: { on: false, time: '21:00' }
})

export const KINDS = ['buy', 'packing', 'tasks', 'departure', 'daily', 'bookings', 'checkout', 'undecided', 'items', 'evening']
// 60개를 넘칠 때 나중에 버리는 것
const OPTIONAL_KINDS = new Set(['items', 'evening'])
// 예약 종류별로 몇 분 전에 알릴지 (pass는 시각이 없는 것이 보통이라 알리지 않는다)
const FLIGHT = new Set(['flight'])
const MOVE = new Set(['train', 'bus', 'ferry'])
const OTHER = new Set(['restaurant', 'activity', 'ticket', 'car', 'other'])

const copy = value => JSON.parse(JSON.stringify(value))
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

// 저장된 설정을 기본값 위에 얹는다(새로 생긴 칸은 기본값, 잘못된 값은 버린다)
export function mergeNotify(saved) {
  const result = copy(DEFAULT_NOTIFY)
  if (!isObject(saved)) return result
  for (const key of ['enabled', 'asked']) if (typeof saved[key] === 'boolean') result[key] = saved[key]
  for (const kind of KINDS) {
    const from = saved[kind]
    if (!isObject(from)) continue
    const to = result[kind]
    if (typeof from.on === 'boolean') to.on = from.on
    if (validTime(from.time)) to.time = from.time
    if (Number.isInteger(from.daysBefore) && from.daysBefore >= 0 && from.daysBefore <= 30) to.daysBefore = from.daysBefore
    if (Number.isInteger(from.leadMinutes) && from.leadMinutes >= 0 && from.leadMinutes <= 240) to.leadMinutes = from.leadMinutes
    for (const key of ['flightMinutes', 'moveMinutes', 'otherMinutes']) {
      if (key in to && Number.isInteger(from[key]) && from[key] >= 0 && from[key] <= 480) to[key] = from[key]
    }
    if (to.slots && Array.isArray(from.slots)) {
      to.slots = to.slots.map((slot, index) => {
        const other = from.slots[index]
        if (!isObject(other)) return slot
        return {
          daysBefore: Number.isInteger(other.daysBefore) && other.daysBefore >= 0 && other.daysBefore <= 30 ? other.daysBefore : slot.daysBefore,
          time: validTime(other.time) ? other.time : slot.time,
          on: typeof other.on === 'boolean' ? other.on : slot.on
        }
      })
    }
  }
  return result
}

// 홈의 "남은 준비"가 쓰는 시각: 켜 둔 준비물 알림 중 가장 이른 것(모두 꺼져 있으면 기본값), 할 일 알림 시각
export function prepTimes(notifySettings) {
  const notify = mergeNotify(notifySettings)
  const slots = notify.packing.slots.filter(slot => slot.on)
  const first = slots.length ? slots.reduce((a, b) => (b.daysBefore > a.daysBefore ? b : a)) : DEFAULT_NOTIFY.packing.slots[0]
  return { first, task: { daysBefore: notify.tasks.daysBefore, time: notify.tasks.time } }
}

const validTime = value => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)

const names = (list, pick, shown = 3) => {
  const text = list.slice(0, shown).map(pick).join(', ')
  return list.length > shown ? `${text} 외 ${list.length - shown}개` : text
}

// 같은 입력이면 늘 같은 번호(다시 맞출 때 같은 알림이 같은 id). Android·iOS 모두 32비트 정수
export function notificationId(key) {
  let hash = 0x811c9dc5
  for (let index = 0; index < key.length; index++) {
    hash ^= key.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 1) || 1
}

function firstTimed(doc, day, items) {
  let best = null
  for (const item of items) {
    if (!item.time) continue
    const at = zonedToInstant(day.date, item.time, itemTimezone(doc, day, item))
    if (!best || at < best.at) best = { item, at }
  }
  return best
}

function tripEntries(record, notify, prefix) {
  const doc = record.doc
  const home = doc.trip.homeTimezone
  const chosen = record.state?.chosenOptions ?? {}
  const route = path => ({ route: path, tripId: record.id })
  const entries = []
  const add = (key, kind, at, title, body, path) => entries.push({ key: `${record.id}|${key}`, kind, at, title: `${prefix}${title}`, body, ...route(path) })
  const { firstDate, firstTimezone, start } = tripBounds(doc)

  // 구매 기한
  if (notify.buy.on) {
    const byDeadline = new Map()
    for (const booking of doc.bookings) {
      if (booking.purchase.status === 'done' || booking.purchase.status === 'onsite' || !booking.purchase.deadline) continue
      const list = byDeadline.get(booking.purchase.deadline) ?? []
      list.push(booking)
      byDeadline.set(booking.purchase.deadline, list)
    }
    for (const [deadline, bookings] of byDeadline) {
      for (const slot of notify.buy.slots) {
        if (!slot.on) continue
        const at = zonedToInstant(addDays(deadline, -slot.daysBefore), slot.time, home)
        const when = slot.daysBefore === 0 ? '오늘까지' : `${dateLabel(deadline)}까지 · ${slot.daysBefore}일 남음`
        const body = bookings.length === 1
          ? `${bookings[0].title}: ${when}`
          : `예약·구매 ${bookings.length}개(${names(bookings, booking => booking.title)}): ${when}`
        add(`buy|${deadline}|${slot.daysBefore}`, 'buy', at, bookings.length === 1 ? buyWords(bookings[0].type).deadline : '예약·구매 기한', body, bookings.length === 1 ? `/buy/${bookings[0].id}` : '/buy')
      }
    }
  }

  // 준비물 + 날짜 없는 출발 전 할 일
  const packing = notify.packing.on ? packingLeft(doc) : []
  const undatedTasks = notify.tasks.on ? doc.checklist.filter(item => item.group === TASKS && !item.done && !item.due) : []
  if (packing.length || undatedTasks.length) {
    const parts = []
    if (packing.length) parts.push(packingMessage(packing))
    if (undatedTasks.length) parts.push(`출발 전 할 일 ${undatedTasks.length}개가 남았어요: ${names(undatedTasks, item => item.title)}`)
    notify.packing.slots.forEach((slot, index) => {
      if (!slot.on) return
      const at = zonedToInstant(addDays(firstDate, -slot.daysBefore), slot.time, home)
      add(`packing|${index}`, 'packing', at, slot.daysBefore === 1 ? '내일 출발해요' : `출발 ${slot.daysBefore}일 전`, parts.join('\n'), '/checklist?show=left')
    })
  }

  // 날짜 있는 할 일: 그 전날
  if (notify.tasks.on) {
    const byDue = new Map()
    for (const item of doc.checklist) {
      if (item.done || !item.due || item.group === PACKING) continue
      const list = byDue.get(item.due) ?? []
      list.push(item)
      byDue.set(item.due, list)
    }
    for (const [due, items] of byDue) {
      const at = zonedToInstant(addDays(due, -notify.tasks.daysBefore), notify.tasks.time, home)
      const when = notify.tasks.daysBefore === 1 ? '내일까지' : notify.tasks.daysBefore === 0 ? '오늘까지' : `${dateLabel(due)}까지`
      add(`task|${due}`, 'tasks', at, `${when} 할 일`, names(items, item => item.title), '/checklist?show=left')
    }
  }

  // 출발일 아침: 안 챙긴 것(없으면 못 떠나는 것 먼저)을 먼저, 그다음 첫 일정
  const firstDay = doc.days.find(day => day.date === firstDate)
  if (notify.departure.on && firstDay) {
    const first = firstTimed(doc, firstDay, activeItems(firstDay, chosen))
    let at = zonedToInstant(firstDate, notify.departure.time, firstTimezone)
    if (first) at = Math.min(at, first.at - notify.departure.leadMinutes * 60000)
    const left = packingLeft(doc) // 출발일 아침에는 준비물 알림 설정과 상관없이 다시 확인한다
    const lines = []
    if (left.length) lines.push(`아직 안 챙긴 것: ${names(left, item => item.title)}`)
    if (first) lines.push(`첫 일정 ${first.item.time} ${first.item.title}`)
    const essential = left.filter(item => isEssential(item.title))
    const title = essential.length ? `오늘 출발해요 · ${names(essential, item => item.title, 2)} 챙기셨나요?` : '오늘 출발해요'
    add('departure', 'departure', at, title, lines.join('\n') || '즐거운 여행 되세요', left.length ? '/checklist?show=left' : '/now')
  }

  // 여행 중 매일 아침 (둘째 날부터)
  if (notify.daily.on) {
    doc.days.forEach((day, index) => {
      if (day.date === firstDate || index === 0) return
      const tz = dayTimezone(doc, day)
      const choose = needsChoice(day, chosen)
      // 안을 아직 안 골랐으면 어느 안이든 가장 이른 일정 기준으로(이른 안을 고를 수도 있으니)
      const first = firstTimed(doc, day, choose ? day.items : activeItems(day, chosen))
      let at = zonedToInstant(day.date, notify.daily.time, tz)
      if (first) at = Math.min(at, first.at - notify.daily.leadMinutes * 60000)
      const label = `${index + 1}일차 · ${dateLabel(day.date)}`
      if (choose) {
        add(`daily|${day.date}`, 'daily', at, `오늘 계획을 골라 주세요`, `${label}: ${day.options.map(option => option.title).join(' / ')}`, `/days?date=${day.date}`)
      } else if (first) {
        add(`daily|${day.date}`, 'daily', at, `오늘 ${label}`, `첫 일정 ${first.item.time} ${first.item.title}${first.item.place ? ` · ${first.item.place}` : ''}`, '/now')
      }
    })
  }

  // ---- 여행 중: 계획대로 움직이게 ----
  const minutes = value => value * 60000
  // 예약을 쓰는 일정이 모두 고르지 않은 안에 있으면 그 예약은 알리지 않는다
  const usedBy = new Map()
  for (const day of doc.days) for (const item of day.items) if (item.bookingId) (usedBy.get(item.bookingId) ?? usedBy.set(item.bookingId, []).get(item.bookingId)).push({ day, item })
  const activeBooking = booking => {
    const uses = usedBy.get(booking.id)
    return !uses || uses.some(({ day, item }) => activeItems(day, chosen).includes(item))
  }
  const pointAt = (point, booking) => {
    if (!point?.date || !point.time) return null
    const use = usedBy.get(booking.id)?.[0]
    const tz = point.timezone ?? (use ? itemTimezone(doc, use.day, use.item) : null) ?? home
    return { at: zonedToInstant(point.date, point.time, tz), tz }
  }

  if (notify.bookings.on) {
    for (const booking of doc.bookings) {
      const lead = FLIGHT.has(booking.type) ? notify.bookings.flightMinutes : MOVE.has(booking.type) ? notify.bookings.moveMinutes : OTHER.has(booking.type) ? notify.bookings.otherMinutes : null
      const start = lead === null ? null : pointAt(booking.start, booking)
      if (!start || !activeBooking(booking)) continue
      const lines = []
      // 안 정한 예약은 "샀다"보다 "어디로"가 먼저. 표·탈것은 "샀다", 숙소·식당·렌터카·체험은 "예약했다"(trip/labels.js)
      if (bookingUndecided(booking)) lines.push('아직 어디로 할지 안 정했어요')
      else if (booking.purchase.status !== 'done' && booking.purchase.status !== 'onsite') lines.push(`아직 ${buyWords(booking.type).marked} 표시하지 않았어요`)
      if (booking.start.place) lines.push(`${MOVE.has(booking.type) || FLIGHT.has(booking.type) ? '타는 곳' : '장소'}: ${booking.start.place}`)
      if (booking.confirmation) lines.push(`예약번호 ${booking.confirmation}`)
      const title = `${booking.start.time} ${booking.title}${lead ? ` · ${lead >= 60 && lead % 60 === 0 ? `${lead / 60}시간` : `${lead}분`} 전` : ''}`
      add(`booking|${booking.id}`, 'bookings', start.at - minutes(lead), title, lines.join('\n') || (booking.provider ?? booking.title), `/buy/${booking.id}`)
    }
  }

  if (notify.checkout.on) {
    for (const booking of doc.bookings) {
      if (booking.type !== 'lodging' && booking.type !== 'car') continue
      const end = pointAt(booking.end, booking)
      if (!end) continue
      if (booking.type === 'car') {
        const lines = [booking.end.place ? `반납 장소: ${booking.end.place}` : null, booking.confirmation ? `예약번호 ${booking.confirmation}` : null, '연료와 두고 내린 물건을 확인해 주세요'].filter(Boolean)
        add(`return|${booking.id}`, 'checkout', end.at - minutes(notify.checkout.leadMinutes), `${booking.end.time} ${booking.title} 반납`, lines.join('\n'), `/buy/${booking.id}`)
        continue
      }
      add(`checkout|${booking.id}`, 'checkout', end.at - minutes(notify.checkout.leadMinutes), `${booking.end.time} 체크아웃`, `${booking.provider ?? booking.title}${booking.end.place && booking.end.place !== (booking.provider ?? booking.title) ? ` · ${booking.end.place}` : ''}\n짐을 챙겨 주세요`, `/buy/${booking.id}`)
    }
  }

  if (notify.undecided.on) {
    for (const booking of doc.bookings) {
      const start = bookingUndecided(booking) && activeBooking(booking) ? pointAt(booking.start, booking) : null
      if (!start) continue
      add(`undecided|${booking.id}`, 'undecided', start.at - minutes(notify.undecided.leadMinutes), `${booking.title}: 아직 안 정했어요`, `${booking.start.time} 전에 정해 주세요. 후보: ${names(booking.candidates, candidate => candidate.name)}`, `/buy/${booking.id}`)
    }
    for (const day of doc.days) {
      for (const item of activeItems(day, chosen)) {
        if (!item.time || !itemUndecided(item)) continue
        const at = itemSpan(doc, day, item).start
        add(`undecided|${item.id}`, 'undecided', at - minutes(notify.undecided.leadMinutes), `${item.title}: 아직 안 정했어요`, `${item.time} 전에 정해 주세요. 후보: ${names(item.candidates, candidate => candidate.name)}`, `/days/item/${item.id}`)
      }
    }
  }

  if (notify.items.on) {
    for (const day of doc.days) {
      for (const item of activeItems(day, chosen)) {
        if (!item.time || item.bookingId) continue
        const at = itemSpan(doc, day, item).start
        add(`item|${item.id}`, 'items', at - minutes(notify.items.leadMinutes), `${item.time} ${item.title}`, item.place ?? item.detail ?? '', `/days/item/${item.id}`)
      }
    }
  }

  if (notify.evening.on) {
    doc.days.forEach((day, index) => {
      const next = doc.days[index + 1]
      if (!next) return
      const choose = needsChoice(next, chosen)
      const first = firstTimed(doc, next, choose ? next.items : activeItems(next, chosen))
      const at = zonedToInstant(day.date, notify.evening.time, dayTimezone(doc, day))
      const label = `${index + 2}일차 · ${dateLabel(next.date)}`
      const lines = []
      if (choose) lines.push(`계획을 골라 주세요: ${next.options.map(option => option.title).join(' / ')}`)
      if (first) lines.push(`첫 일정 ${first.item.time} ${first.item.title}`)
      if (lines.length) add(`evening|${day.date}`, 'evening', at, `내일 ${label}`, lines.join('\n'), `/days?date=${next.date}`)
    })
  }

  return { entries, start }
}

export function planNotifications(records, notifySettings, now, { limit = LIMIT } = {}) {
  const notify = mergeNotify(notifySettings)
  const active = records.filter(record => phaseOf(record.doc, now) !== 'after')
  const all = []
  for (const record of active) {
    const prefix = active.length > 1 ? `${record.doc.trip.title} · ` : ''
    all.push(...tripEntries(record, notify, prefix).entries)
  }
  const used = new Set()
  const byTime = (a, b) => a.at - b.at || a.key.localeCompare(b.key)
  const future = all.filter(entry => entry.at > now).sort(byTime)
  const kept = [...future.filter(entry => !OPTIONAL_KINDS.has(entry.kind)), ...future.filter(entry => OPTIONAL_KINDS.has(entry.kind))].slice(0, limit)
  return kept
    .sort(byTime)
    .map(entry => {
      let id = notificationId(entry.key)
      while (used.has(id)) id = (id % 0x7ffffffe) + 1
      used.add(id)
      return { ...entry, id }
    })
}
