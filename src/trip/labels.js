// 상태를 화면 글자로. 상태는 늘 색 + 아이콘 + 글자로 보여 준다.
import { dateLabel, money } from '../utils/format.js'

export function buyBadge(booking, state) {
  switch (state.key) {
    case 'done': return { tone: 'done', icon: 'circle-check', text: '샀어요' }
    case 'overdue': return { tone: 'danger', icon: 'alert-triangle', text: `기한 ${-state.daysLeft}일 지남` }
    case 'today': return { tone: 'danger', icon: 'clock', text: '오늘까지' }
    case 'soon': return { tone: 'todo', icon: 'clock', text: `${state.daysLeft}일 남음` }
    case 'later': return { tone: 'info', icon: 'calendar', text: `${dateLabel(booking.purchase.deadline)}까지` }
    default:
      return booking.purchase.status === 'unknown'
        ? { tone: 'neutral', icon: 'help-circle', text: '샀는지 모름' }
        : { tone: 'todo', icon: 'circle-dashed', text: '아직 안 샀어요' }
  }
}

export const PURCHASE_LABELS = { done: '샀어요', todo: '아직', unknown: '모름' }

// 범위 합계: "₩10,000" 또는 "₩10,000~₩12,000"
export function rangeLabel({ min, max }, currency) {
  return min === max ? money(min, currency) : `${money(min, currency)}~${money(max, currency)}`
}

export const timeLabel = item => item.time ? (item.endTime ? `${item.time}~${item.endTime}${item.endTime < item.time ? '(다음 날)' : ''}` : item.time) : '시각 미정'

// 시간대 이름을 짧게: "Asia/Seoul" → "서울"
const ZONE_NAMES = {
  'Asia/Seoul': '한국', 'Asia/Tokyo': '일본', 'Asia/Shanghai': '중국', 'Asia/Taipei': '대만', 'Asia/Hong_Kong': '홍콩',
  'Asia/Bangkok': '태국', 'Asia/Ho_Chi_Minh': '베트남', 'Asia/Singapore': '싱가포르', 'Asia/Manila': '필리핀',
  'Europe/Paris': '파리', 'Europe/London': '런던', 'Europe/Rome': '로마', 'Europe/Madrid': '마드리드', 'Europe/Berlin': '베를린',
  'America/New_York': '뉴욕', 'America/Los_Angeles': '로스앤젤레스', 'Pacific/Guam': '괌', 'Pacific/Honolulu': '하와이', 'Australia/Sydney': '시드니'
}
export const zoneName = tz => ZONE_NAMES[tz] ?? tz.split('/').pop().replace(/_/g, ' ')

// 예약의 시작·끝을 부르는 말
export const START_LABEL = { flight: '출발', ferry: '출발', train: '출발', bus: '출발', lodging: '체크인', car: '인수' }
export const END_LABEL = { flight: '도착', ferry: '도착', train: '도착', bus: '도착', lodging: '체크아웃', car: '반납' }

// 이 여행에 나오는 시간대(출발지 + 도시들)
export function tripZones(doc) {
  return [...new Set([doc.trip.homeTimezone, ...doc.trip.destinations.map(entry => entry.timezone)].filter(Boolean))]
}
