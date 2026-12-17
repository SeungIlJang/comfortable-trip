// 알림이 울릴 때를 화면 글자로. 알림은 폰에서 울리므로 폰의 시간대로 보여 준다.
import { instantToZoned } from '../time/zoned.js'
import { phoneTimezone } from '../trip/now.js'
import { dateLabel } from '../utils/format.js'

export function whenLabel(at, fallbackTz = 'Asia/Seoul') {
  const { date, time } = instantToZoned(at, phoneTimezone() ?? fallbackTz)
  return `${dateLabel(date)} ${time}`
}

export const KIND_LABELS = { buy: '예약·구매 기한', packing: '준비물·할 일', tasks: '날짜 있는 할 일', departure: '출발일 아침', daily: '여행 중 아침', bookings: '예약 시각', checkout: '체크아웃·반납', undecided: '아직 안 정한 것', items: '일반 일정', evening: '전날 저녁 미리보기' }
