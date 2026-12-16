// "예시 여행 불러오기": samples/japan-2027-03.trip.json(교토·오사카)을 오늘부터 2주 뒤에 출발하는 여행으로 날짜를 옮겨 쓴다.
// 실제 계획의 날짜가 앱에 그대로 실리지 않고, 출발 전 화면(D-day, 살 것)을 바로 볼 수 있다.
// 날짜는 글 안의 "YYYY-MM-DD"를 모두 같은 날수만큼 옮긴다(예약 링크의 날짜 포함).
import sample from '../../samples/japan-2027-03.trip.json'
import { addDays, daysBetween } from '../time/zoned.js'

export const EXAMPLE_LEAD_DAYS = 14

export function shiftDates(value, days) {
  if (typeof value === 'string') return value.replace(/\b(\d{4}-\d{2}-\d{2})\b/g, date => (/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date) ? addDays(date, days) : date))
  if (Array.isArray(value)) return value.map(entry => shiftDates(entry, days))
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, shiftDates(entry, days)]))
  return value
}

export function exampleTripText(today) {
  const days = daysBetween(sample.trip.startDate, addDays(today, EXAMPLE_LEAD_DAYS))
  const shifted = shiftDates(sample, days)
  shifted.trip.title = `[예시] ${shifted.trip.title.replace(/^\d{4}\s*/, '')}`
  return JSON.stringify(shifted, null, 2)
}
