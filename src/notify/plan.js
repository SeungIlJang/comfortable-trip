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
// 이미 지난 시각은 넣지 않는다(늦게 가져온 경우 홈이 남은 준비를 바로 보여 준다). iOS 제한(64개) 때문에 가까운 60개만.
import { zonedToInstant, addDays } from '../time/zoned.js'
import { tripBounds, phaseOf, dayTimezone, activeItems, needsChoice, itemTimezone } from '../trip/timeline.js'
import { packingLeft, packingMessage, isEssential, PACKING, TASKS } from '../trip/checklist.js'
import { dateLabel } from '../utils/format.js'

export const LIMIT = 60

export const DEFAULT_NOTIFY = Object.freeze({
  enabled: false, // 사용자가 켰는지(설명을 보고 "알림 받기"를 누름)
  asked: false, // 홈의 알림 안내 카드를 봤는지
  buy: { on: true, slots: [{ daysBefore: 7, time: '09:00', on: true }, { daysBefore: 1, time: '09:00', on: true }] },
  packing: { on: true, slots: [{ daysBefore: 3, time: '09:00', on: true }, { daysBefore: 1, time: '20:00', on: true }] },
  tasks: { on: true, daysBefore: 1, time: '09:00' },
  departure: { on: true, time: '07:00', leadMinutes: 90 },
  daily: { on: true, time: '08:00', leadMinutes: 60 }
})

const copy = value => JSON.parse(JSON.stringify(value))
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

// 저장된 설정을 기본값 위에 얹는다(새로 생긴 칸은 기본값, 잘못된 값은 버린다)
export function mergeNotify(saved) {
  const result = copy(DEFAULT_NOTIFY)
  if (!isObject(saved)) return result
  for (const key of ['enabled', 'asked']) if (typeof saved[key] === 'boolean') result[key] = saved[key]
  for (const kind of ['buy', 'packing', 'tasks', 'departure', 'daily']) {
    const from = saved[kind]
    if (!isObject(from)) continue
    const to = result[kind]
    if (typeof from.on === 'boolean') to.on = from.on
    if (validTime(from.time)) to.time = from.time
    if (Number.isInteger(from.daysBefore) && from.daysBefore >= 0 && from.daysBefore <= 30) to.daysBefore = from.daysBefore
    if (Number.isInteger(from.leadMinutes) && from.leadMinutes >= 0 && from.leadMinutes <= 240) to.leadMinutes = from.leadMinutes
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
      if (booking.purchase.status === 'done' || !booking.purchase.deadline) continue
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
          : `살 것 ${bookings.length}개(${names(bookings, booking => booking.title)}): ${when}`
        add(`buy|${deadline}|${slot.daysBefore}`, 'buy', at, '구매 기한', body, bookings.length === 1 ? `/buy/${bookings[0].id}` : '/buy')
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
  return all
    .filter(entry => entry.at > now)
    .sort((a, b) => a.at - b.at || a.key.localeCompare(b.key))
    .slice(0, limit)
    .map(entry => {
      let id = notificationId(entry.key)
      while (used.has(id)) id = (id % 0x7ffffffe) + 1
      used.add(id)
      return { ...entry, id }
    })
}
