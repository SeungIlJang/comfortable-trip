// 화면에 보이는 날짜·금액 표기. 시간대 계산은 src/time/zoned.js에서.
import { daysBetween } from '../time/zoned.js'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

export function weekday(date) {
  const [y, m, d] = date.split('-').map(Number)
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
}

// "3월 18일(목)"
export function dateLabel(date, { year = false } = {}) {
  if (!date) return '날짜 미정'
  const [y, m, d] = date.split('-').map(Number)
  return `${year ? `${y}년 ` : ''}${m}월 ${d}일(${weekday(date)})`
}

// "3월 18일(목) ~ 3월 21일(일) · 3박 4일"
export function periodLabel(start, end) {
  if (!start || !end) return '기간 미정'
  const nights = daysBetween(start, end)
  const sameYear = start.slice(0, 4) === end.slice(0, 4)
  const range = `${dateLabel(start, { year: true })} ~ ${dateLabel(end, { year: !sameYear })}`
  return nights === 0 ? `${range} · 당일` : `${range} · ${nights}박 ${nights + 1}일`
}

export function money(amount, currency) {
  if (amount === null || amount === undefined) return ''
  try {
    return new Intl.NumberFormat('ko-KR', { style: 'currency', currency: currency || 'KRW', maximumFractionDigits: currency === 'KRW' || currency === 'JPY' ? 0 : 2 }).format(amount)
  } catch {
    return `${amount.toLocaleString('ko-KR')} ${currency ?? ''}`.trim()
  }
}

export function priceLabel(price) {
  if (!price) return ''
  const base = price.amountMax ? `${money(price.amount, price.currency)}~${money(price.amountMax, price.currency)}` : money(price.amount, price.currency)
  return price.per === 'person' ? `1인 ${base}` : price.per === 'total' ? `전체 ${base}` : base
}

export const BOOKING_TYPE_LABELS = {
  flight: '항공', lodging: '숙소', car: '렌터카', ferry: '배', train: '열차', bus: '버스',
  pass: '교통패스·카드', ticket: '입장권', activity: '체험·투어', restaurant: '식당', other: '기타'
}

export const BOOKING_TYPE_ICONS = {
  flight: 'plane', lodging: 'bed', car: 'car', ferry: 'ship', train: 'train', bus: 'bus',
  pass: 'ticket', ticket: 'ticket', activity: 'flag', restaurant: 'tools-kitchen-2', other: 'ticket'
}
