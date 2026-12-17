// 확인 화면에 쓰는 것: 무엇을 읽었는지 요약, 비어 있는 중요한 값(날짜·시각·구매 기한) 모으기, review 질문과 원문 연결.

import { daysBetween } from '../time/zoned.js'
import { buyWords } from '../trip/labels.js'

const TIMED = new Set(['flight', 'train', 'bus', 'ferry'])
const DATED = new Set(['flight', 'train', 'bus', 'ferry', 'lodging', 'car'])

export function summarize(doc) {
  const { trip } = doc
  const nights = trip.startDate && trip.endDate ? daysBetween(trip.startDate, trip.endDate) : null
  return {
    title: trip.title,
    startDate: trip.startDate,
    endDate: trip.endDate,
    nights,
    destinations: trip.destinations.map(d => d.name).filter(Boolean),
    bookings: doc.bookings.length,
    bookingsTodo: doc.bookings.filter(b => b.purchase.status !== 'done' && b.purchase.status !== 'onsite').length,
    undecided: doc.bookings.filter(b => !b.decided).length,
    days: doc.days.length,
    items: doc.days.reduce((sum, day) => sum + day.items.length, 0),
    guides: doc.guides.length,
    steps: doc.guides.reduce((sum, guide) => sum + guide.steps.length, 0),
    checklist: doc.checklist.length,
    checklistDone: doc.checklist.filter(c => c.done).length,
    notes: doc.notes.length,
    review: doc.review.length
  }
}

// 비어 있는 중요한 값. 확인 화면에서 그 자리에서 채운다.
// field는 그 항목 안의 칸 경로(['start', 'date'] 등). kind는 입력 방식: 'date' | 'time' | 'status'
export function findGaps(doc) {
  const gaps = []
  if (!doc.trip.startDate) gaps.push({ ref: 'trip', field: ['startDate'], kind: 'date', label: '여행 시작일' })
  if (!doc.trip.endDate) gaps.push({ ref: 'trip', field: ['endDate'], kind: 'date', label: '여행 종료일' })
  for (const booking of doc.bookings) {
    const base = { ref: booking.id, title: booking.title }
    if (DATED.has(booking.type) && booking.start && !booking.start.date) gaps.push({ ...base, field: ['start', 'date'], kind: 'date', label: booking.type === 'lodging' ? '체크인 날짜' : '출발 날짜' })
    if (TIMED.has(booking.type) && booking.start && !booking.start.time) gaps.push({ ...base, field: ['start', 'time'], kind: 'time', label: '출발 시각' })
    if (booking.purchase.status === 'unknown') gaps.push({ ...base, field: ['purchase', 'status'], kind: 'status', label: buyWords(booking.type).whether, bookingType: booking.type })
    if (booking.purchase.status !== 'done' && booking.purchase.status !== 'onsite' && !booking.purchase.deadline) gaps.push({ ...base, field: ['purchase', 'deadline'], kind: 'date', label: buyWords(booking.type).deadline })
  }
  return gaps
}

// id → 사람이 볼 항목 정보 (review 질문과 원문 보기에 쓴다)
export function findRef(doc, ref) {
  if (ref === 'trip') return { kind: 'trip', title: doc.trip.title, source: null, entry: doc.trip }
  const booking = doc.bookings.find(b => b.id === ref)
  if (booking) return { kind: 'booking', title: booking.title, source: booking.source, entry: booking }
  for (const day of doc.days) {
    const item = day.items.find(i => i.id === ref)
    if (item) return { kind: 'item', title: item.title, source: item.source, entry: item, day }
  }
  const guide = doc.guides.find(g => g.id === ref)
  if (guide) return { kind: 'guide', title: guide.title, source: null, entry: guide }
  for (const guide of doc.guides) {
    const step = guide.steps.find(s => s.id === ref)
    if (step) return { kind: 'step', title: `${guide.title} · ${step.title}`, source: null, entry: step }
  }
  const check = doc.checklist.find(c => c.id === ref)
  if (check) return { kind: 'check', title: check.title, source: null, entry: check }
  const destination = doc.trip.destinations.find(d => d.id === ref)
  if (destination) return { kind: 'destination', title: destination.name, source: null, entry: destination }
  return null
}

export function getField(entry, field) {
  return field.reduce((node, key) => node?.[key], entry)
}

export function setField(entry, field, value) {
  const parent = field.slice(0, -1).reduce((node, key) => node[key], entry)
  parent[field.at(-1)] = value
}
