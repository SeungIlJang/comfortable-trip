// 살 것: 순서, 기한 상태, 통화별 합계. 순수 함수.
import { daysBetween, instantToZoned } from '../time/zoned.js'

export const SOON_DAYS = 3

// 예약 하나의 구매 상태
//   done     샀어요·예약했어요
//   onsite   미리 하지 않고 현장에서(예약 없이 가요, 현장에서 사요). 더 할 일이 없다
//   overdue  기한이 지났어요
//   today    오늘까지
//   soon     3일 안
//   later    기한이 남았어요
//   nodate   기한 없음
export function buyState(booking, today) {
  const status = booking.purchase.status
  if (status === 'done') return { key: 'done', daysLeft: null }
  if (status === 'onsite') return { key: 'onsite', daysLeft: null }
  const deadline = booking.purchase.deadline
  if (!deadline) return { key: 'nodate', daysLeft: null }
  const daysLeft = daysBetween(today, deadline)
  if (daysLeft < 0) return { key: 'overdue', daysLeft }
  if (daysLeft === 0) return { key: 'today', daysLeft }
  if (daysLeft <= SOON_DAYS) return { key: 'soon', daysLeft }
  return { key: 'later', daysLeft }
}

// 더 할 일이 없는 것: 샀거나 예약했거나, 현장에서 하기로 한 것
export const isSettled = state => state.key === 'done' || state.key === 'onsite'
export const purchaseSettled = booking => booking.purchase.status === 'done' || booking.purchase.status === 'onsite'

export const isUrgent = state => state.key === 'overdue' || state.key === 'today' || state.key === 'soon'

// 구매 기한은 집(homeTimezone) 날짜로 본다
export const homeToday = (doc, now) => instantToZoned(now, doc.trip.homeTimezone).date

// 안 산 것(아직·모름) 먼저, 그 안에서 기한 가까운 순, 기한 없으면 쓰는 날 순. 산 것은 아래에 쓰는 날 순
export function buyList(doc, now) {
  const today = homeToday(doc, now)
  const rows = doc.bookings.map((booking, index) => ({ booking, state: buyState(booking, today), index }))
  const useDate = row => row.booking.start?.date ?? '9999-12-31'
  const left = rows.filter(row => !isSettled(row.state)).sort((a, b) =>
    (a.booking.purchase.deadline ?? '9999-12-31').localeCompare(b.booking.purchase.deadline ?? '9999-12-31') ||
    useDate(a).localeCompare(useDate(b)) || a.index - b.index)
  const bought = rows.filter(row => isSettled(row.state)).sort((a, b) => useDate(a).localeCompare(useDate(b)) || a.index - b.index)
  return { left, bought, today }
}

// 하나를 산 뒤 이어서 살 것: 살 것 목록(buyList)의 순서에서 그 예약을 뺀 첫 번째. 남은 것이 없으면 next는 null
export function nextToBuy(doc, now, boughtId) {
  const left = buyList(doc, now).left.filter(row => row.booking.id !== boughtId)
  return { next: left[0] ?? null, leftCount: left.length }
}

// 통화별 합계. 1인 금액은 인원을 곱하고, 인원을 모르면 1인 금액 그대로 더하고 perPersonUnknown을 표시한다.
// 범위 금액(amountMax)은 min~max로 더한다. 현장에서 하기로 한 것은 아직 내지 않은 돈이라 남은 쪽에 더한다
export function totals(doc) {
  const travelers = doc.trip.travelers
  const byCurrency = new Map()
  for (const booking of doc.bookings) {
    const price = booking.price
    if (!price || price.amount === null || price.amount === undefined || !price.currency) continue
    let times = 1
    let perPersonUnknown = false
    if (price.per === 'person') {
      if (travelers) times = travelers
      else perPersonUnknown = true
    }
    const min = price.amount * times
    const max = (price.amountMax ?? price.amount) * times
    const entry = byCurrency.get(price.currency) ?? {
      currency: price.currency, bought: { min: 0, max: 0 }, left: { min: 0, max: 0 }, perPersonUnknown: false, count: 0
    }
    const side = booking.purchase.status === 'done' ? entry.bought : entry.left
    side.min += min
    side.max += max
    entry.perPersonUnknown ||= perPersonUnknown
    entry.count++
    byCurrency.set(price.currency, entry)
  }
  // 원화를 앞에, 나머지는 금액 순서와 상관없이 통화 이름순
  return [...byCurrency.values()].sort((a, b) => (a.currency === 'KRW' ? -1 : b.currency === 'KRW' ? 1 : a.currency.localeCompare(b.currency)))
}
