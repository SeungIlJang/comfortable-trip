// 상태를 화면 글자로. 상태는 늘 색 + 아이콘 + 글자로 보여 준다.
import { dateLabel, money } from '../utils/format.js'

// 예약 종류에 따라 "사다"와 "예약하다"를 가른다. 표·탈것은 사고, 숙소·식당·렌터카·체험은 예약한다.
// 여러 종류가 섞이는 곳(탭, 목록 제목, 합계)은 "예약·구매", "끝낸 것"처럼 묶어 부른다.
const BUY_TYPES = new Set(['flight', 'train', 'bus', 'ferry', 'pass', 'ticket'])
const RESERVE_TYPES = new Set(['lodging', 'restaurant', 'car', 'activity'])
const WORDS = {
  buy: {
    act: '사기', go: '사러 가기', done: '샀어요', ask: '샀나요?', notYet: '아직 안 샀어요', unknown: '샀는지 모름',
    must: '사야 해요', marked: '샀다고', whether: '샀는지', deadline: '구매 기한', can: '살 수 있는지', when: '언제까지 사야 하나요',
    onsite: '현장에서 사요', onsiteNote: '현장에서 사기로 했어요. 기한 알림은 오지 않아요.'
  },
  reserve: {
    act: '예약하기', go: '예약하러 가기', done: '예약했어요', ask: '예약했나요?', notYet: '아직 예약 안 했어요', unknown: '예약했는지 모름',
    must: '예약해야 해요', marked: '예약했다고', whether: '예약했는지', deadline: '예약 기한', can: '예약할 수 있는지', when: '언제까지 예약해야 하나요',
    onsite: '예약 없이 가요', onsiteNote: '예약 없이 가기로 했어요. 기한 알림은 오지 않아요.'
  },
  other: {
    act: '준비하기', go: '보러 가기', done: '준비했어요', ask: '준비했나요?', notYet: '아직 준비 안 했어요', unknown: '준비했는지 모름',
    must: '준비해야 해요', marked: '준비했다고', whether: '준비했는지', deadline: '기한', can: '준비할 수 있는지', when: '언제까지 준비해야 하나요',
    onsite: '현장에서 해요', onsiteNote: '현장에서 하기로 했어요. 기한 알림은 오지 않아요.'
  }
}
export const buyWords = type => WORDS[BUY_TYPES.has(type) ? 'buy' : RESERVE_TYPES.has(type) ? 'reserve' : 'other']

// 샀는지 고르는 네 버튼의 글자와 순서. done과 onsite는 종류에 따라 바뀐다
export const PURCHASE_ORDER = ['done', 'todo', 'onsite', 'unknown']
export const purchaseLabels = type => ({ done: buyWords(type).done, todo: '아직', onsite: buyWords(type).onsite, unknown: '모름' })

export function buyBadge(booking, state) {
  const words = buyWords(booking.type)
  switch (state.key) {
    case 'done': return { tone: 'done', icon: 'circle-check', text: words.done }
    case 'onsite': return { tone: 'info', icon: 'walk', text: words.onsite }
    case 'overdue': return { tone: 'danger', icon: 'alert-triangle', text: `기한 ${-state.daysLeft}일 지남` }
    case 'today': return { tone: 'danger', icon: 'clock', text: '오늘까지' }
    case 'soon': return { tone: 'todo', icon: 'clock', text: `${state.daysLeft}일 남음` }
    case 'later': return { tone: 'info', icon: 'calendar', text: `${dateLabel(booking.purchase.deadline)}까지` }
    default:
      return booking.purchase.status === 'unknown'
        ? { tone: 'neutral', icon: 'help-circle', text: words.unknown }
        : { tone: 'todo', icon: 'circle-dashed', text: words.notYet }
  }
}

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
