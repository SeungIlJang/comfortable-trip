// 앱에서 여행 고치기(순수 함수). 저장과 state.edited 기록은 store/trips.js가 한다.
// 새로 만든 것의 id는 "u"로 시작해 파일의 id와 겹치지 않게 하고, 지운 것을 가리키던 칸은 비운다.
import { isValidDate, isValidTime, isHttpUrl, isCurrencyCode, BOOKING_TYPES, PURCHASE_STATUSES, CHECK_GROUPS } from '../import/validate.js'
import { isValidTimeZone } from '../time/zoned.js'

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

export function allIds(doc) {
  return new Set([
    ...doc.bookings.map(entry => entry.id),
    ...doc.days.flatMap(day => day.items.map(item => item.id)),
    ...doc.guides.flatMap(guide => [guide.id, ...guide.steps.map(step => step.id)]),
    ...doc.checklist.map(entry => entry.id)
  ])
}

export function newId(doc, taken = new Set()) {
  const ids = allIds(doc)
  let n = 1
  while (ids.has(`u${n}`) || taken.has(`u${n}`)) n++
  return `u${n}`
}

// 바뀐 칸 이름들: "b1.provider", "b1.purchase.status"
export function changedFields(prefix, before, after, nested = ['purchase']) {
  const fields = []
  for (const key of new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])) {
    if (key === 'id') continue
    if (nested.includes(key) && before?.[key] && after?.[key]) {
      for (const sub of new Set([...Object.keys(before[key]), ...Object.keys(after[key])])) {
        if (!same(before[key][sub], after[key][sub])) fields.push(`${prefix}.${key}.${sub}`)
      }
    } else if (!same(before?.[key], after?.[key])) fields.push(`${prefix}.${key}`)
  }
  return fields
}

const blank = value => (typeof value === 'string' ? value.trim() || null : value ?? null)
const cleanLinks = links => (links ?? []).map(link => ({ title: blank(link.title), url: blank(link.url) })).filter(link => link.url)

// ---- 입력 검사: 틀린 칸마다 사람이 읽을 말 ----

function checkLinks(errors, links, key = 'links') {
  if ((links ?? []).some(link => link.url && !isHttpUrl(link.url.trim()))) errors[key] = 'http:// 또는 https://로 시작하는 주소만 넣을 수 있어요'
}

function checkPoint(errors, point, key, timezones) {
  if (point.date && !isValidDate(point.date)) errors[`${key}.date`] = '날짜를 2026-12-19처럼 적어 주세요'
  if (point.time && !isValidTime(point.time)) errors[`${key}.time`] = '시각을 09:30처럼 적어 주세요'
  if (point.timezone && !isValidTimeZone(point.timezone)) errors[`${key}.timezone`] = '알 수 없는 시간대예요'
  if (!point.timezone && (point.date || point.time) && !timezones.length) errors[`${key}.timezone`] = '시간대를 골라 주세요'
}

export function checkBooking(booking) {
  const errors = {}
  if (!booking.title?.trim()) errors.title = '이름을 적어 주세요'
  if (!BOOKING_TYPES.includes(booking.type)) errors.type = '종류를 골라 주세요'
  checkPoint(errors, booking.start, 'start', [booking.start.timezone].filter(Boolean))
  checkPoint(errors, booking.end, 'end', [booking.end.timezone].filter(Boolean))
  if (!PURCHASE_STATUSES.includes(booking.purchase.status)) errors['purchase.status'] = '구매 상태를 골라 주세요'
  if (booking.purchase.deadline && !isValidDate(booking.purchase.deadline)) errors['purchase.deadline'] = '날짜를 2026-12-19처럼 적어 주세요'
  if (booking.purchase.url && !isHttpUrl(booking.purchase.url.trim())) errors['purchase.url'] = 'http:// 또는 https://로 시작하는 주소만 넣을 수 있어요'
  const price = booking.price
  if (price) {
    if (price.amount !== null && !(Number.isFinite(price.amount) && price.amount >= 0)) errors['price.amount'] = '금액은 숫자로 적어 주세요'
    if (price.amountMax !== null && !(Number.isFinite(price.amountMax) && price.amountMax >= (price.amount ?? 0))) errors['price.amountMax'] = '최대 금액은 금액보다 크거나 같아야 해요'
    if (price.amount !== null && !isCurrencyCode(price.currency)) errors['price.currency'] = '통화를 KRW, JPY처럼 세 글자로 적어 주세요'
  }
  checkLinks(errors, booking.links)
  return errors
}

export function checkItem(item, doc) {
  const errors = {}
  if (!item.title?.trim()) errors.title = '할 일을 적어 주세요'
  if (!doc.days.some(day => day.date === item['@day'])) errors['@day'] = '날짜를 골라 주세요'
  if (item.time && !isValidTime(item.time)) errors.time = '시각을 09:30처럼 적어 주세요'
  if (item.endTime && !isValidTime(item.endTime)) errors.endTime = '시각을 11:00처럼 적어 주세요'
  if (item.endTime && !item.time) errors.endTime = '시작 시각을 먼저 적어 주세요'
  if (item.timezone && !isValidTimeZone(item.timezone)) errors.timezone = '알 수 없는 시간대예요'
  checkLinks(errors, item.links)
  return errors
}

export function checkCheck(check) {
  const errors = {}
  if (!check.title?.trim()) errors.title = '할 일을 적어 주세요'
  if (!CHECK_GROUPS.includes(check.group)) errors.group = '묶음을 골라 주세요'
  if (check.due && !isValidDate(check.due)) errors.due = '날짜를 2026-12-19처럼 적어 주세요'
  return errors
}

export function checkGuide(guide) {
  const errors = {}
  if (!guide.title?.trim()) errors.title = '이름을 적어 주세요'
  if (guide.date && !isValidDate(guide.date)) errors.date = '날짜를 2026-12-19처럼 적어 주세요'
  if (!guide.steps.some(step => step.title?.trim())) errors.steps = '단계를 하나 이상 적어 주세요'
  checkLinks(errors, guide.links)
  return errors
}

export function checkTrip(trip) {
  const errors = {}
  if (!trip.title?.trim()) errors.title = '여행 이름을 적어 주세요'
  if (trip.travelers !== null && !(Number.isInteger(trip.travelers) && trip.travelers >= 1 && trip.travelers <= 99)) errors.travelers = '인원은 1~99 사이 숫자로 적어 주세요'
  return errors
}

// ---- 정리: 입력 칸 값을 형식에 맞는 값으로 ----

const point = value => ({ place: blank(value.place), date: blank(value.date), time: blank(value.time), timezone: blank(value.timezone) })

export function cleanBooking(input) {
  const provider = blank(input.provider)
  const price = input.price && input.price.amount !== null && input.price.amount !== ''
    ? { amount: Number(input.price.amount), amountMax: input.price.amountMax === null || input.price.amountMax === '' ? null : Number(input.price.amountMax), currency: (input.price.currency ?? '').trim().toUpperCase(), per: input.price.per ?? null }
    : null
  return {
    id: input.id,
    type: input.type,
    title: input.title.trim(),
    provider,
    // 업체를 적으면 정한 것
    decided: Boolean(input.decided) || Boolean(provider),
    candidates: input.candidates ?? [],
    start: point(input.start),
    end: point(input.end),
    purchase: { status: input.purchase.status, deadline: blank(input.purchase.deadline), where: blank(input.purchase.where), url: blank(input.purchase.url) },
    price,
    confirmation: blank(input.confirmation),
    notes: blank(input.notes),
    guideId: input.guideId ?? null,
    links: cleanLinks(input.links),
    source: input.source ?? null
  }
}

export function cleanItem(input) {
  return {
    id: input.id,
    time: blank(input.time),
    endTime: input.time ? blank(input.endTime) : null,
    timezone: blank(input.timezone),
    title: input.title.trim(),
    place: blank(input.place),
    address: blank(input.address),
    detail: blank(input.detail),
    option: input.option ?? null,
    candidates: input.candidates ?? [],
    bookingId: input.bookingId || null,
    guideId: input.guideId || null,
    links: cleanLinks(input.links),
    source: input.source ?? null
  }
}

export const cleanCheck = input => ({ id: input.id, group: input.group, title: input.title.trim(), note: blank(input.note), due: blank(input.due), done: Boolean(input.done) })

export function cleanGuide(input, doc) {
  const taken = new Set([input.id].filter(Boolean))
  const steps = input.steps.filter(step => step.title?.trim()).map(step => {
    let id = step.id
    if (!id) { id = newId(doc, taken); taken.add(id) }
    return { id, title: step.title.trim(), detail: blank(step.detail), sign: blank(step.sign), links: cleanLinks(step.links) }
  })
  return { id: input.id, title: input.title.trim(), when: blank(input.when), date: blank(input.date), links: cleanLinks(input.links), steps }
}

// ---- 문서 바꾸기 (doc을 바로 고친다) ----

export function putBooking(doc, booking) {
  const index = doc.bookings.findIndex(entry => entry.id === booking.id)
  if (index >= 0) doc.bookings[index] = booking
  else doc.bookings.push(booking)
}

// 날과 시각이 그대로면 제자리. 바뀌었으면 그 날에서 시각 순서에 맞는 곳(시각 없으면 맨 뒤)으로 옮긴다.
// 다른 일정의 순서는 건드리지 않는다(시간대가 바뀌는 날은 시각 글자 순서가 실제 순서와 다를 수 있다).
export function putItem(doc, date, item) {
  const from = doc.days.find(day => day.items.some(entry => entry.id === item.id))
  const to = doc.days.find(day => day.date === date)
  const old = from?.items.find(entry => entry.id === item.id)
  if (from && from === to && old.time === item.time) {
    from.items[from.items.indexOf(old)] = item
    return
  }
  if (from) from.items = from.items.filter(entry => entry.id !== item.id)
  const at = item.time ? to.items.findIndex(entry => entry.time && entry.time > item.time) : -1
  if (at >= 0) to.items.splice(at, 0, item)
  else to.items.push(item)
}

export function putCheck(doc, check) {
  const index = doc.checklist.findIndex(entry => entry.id === check.id)
  if (index >= 0) doc.checklist[index] = check
  else doc.checklist.push(check)
}

export function putGuide(doc, guide) {
  const index = doc.guides.findIndex(entry => entry.id === guide.id)
  if (index >= 0) doc.guides[index] = guide
  else doc.guides.push(guide)
}

// 지우기: 지운 것과 자리, 비운 연결을 돌려준다(되돌리기용)
export function dropBooking(doc, id) {
  const index = doc.bookings.findIndex(entry => entry.id === id)
  const [booking] = doc.bookings.splice(index, 1)
  const unlinked = doc.days.flatMap(day => day.items).filter(item => item.bookingId === id).map(item => item.id)
  for (const day of doc.days) for (const item of day.items) if (item.bookingId === id) item.bookingId = null
  return { kind: 'booking', entry: booking, index, unlinked }
}

export function dropItem(doc, id) {
  const day = doc.days.find(entry => entry.items.some(item => item.id === id))
  const index = day.items.findIndex(item => item.id === id)
  const [item] = day.items.splice(index, 1)
  return { kind: 'item', entry: item, date: day.date, index }
}

export function dropGuide(doc, id) {
  const index = doc.guides.findIndex(entry => entry.id === id)
  const [guide] = doc.guides.splice(index, 1)
  const unlinked = [...doc.bookings, ...doc.days.flatMap(day => day.items)].filter(entry => entry.guideId === id).map(entry => entry.id)
  for (const entry of [...doc.bookings, ...doc.days.flatMap(day => day.items)]) if (entry.guideId === id) entry.guideId = null
  return { kind: 'guide', entry: guide, index, unlinked }
}

export function restore(doc, removed) {
  const { kind, entry, index, unlinked = [] } = removed
  if (kind === 'booking') {
    doc.bookings.splice(Math.min(index, doc.bookings.length), 0, entry)
    for (const item of doc.days.flatMap(day => day.items)) if (unlinked.includes(item.id)) item.bookingId = entry.id
  } else if (kind === 'item') {
    const day = doc.days.find(d => d.date === removed.date)
    day?.items.splice(Math.min(index, day.items.length), 0, entry)
  } else if (kind === 'guide') {
    doc.guides.splice(Math.min(index, doc.guides.length), 0, entry)
    for (const other of [...doc.bookings, ...doc.days.flatMap(day => day.items)]) if (unlinked.includes(other.id)) other.guideId = entry.id
  }
}
