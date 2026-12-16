// 체크리스트: 묶음별 순서, 준비물·할 일, 없으면 못 떠나는 것, 늦게 가져왔을 때 바로 보여 줄 남은 준비. 순수 함수.
import { CHECK_GROUPS } from '../import/validate.js'
import { zonedToInstant, addDays } from '../time/zoned.js'
import { tripBounds } from './timeline.js'

export const PACKING = '준비물'
export const TASKS = '출발 전 할 일'

// 준비물 알림 시각(집 시간대): 출발 3일 전 09:00, 전날 20:00. 4단계 알림과 같은 값을 쓴다
export const PREP_TIMES = [{ daysBefore: 3, time: '09:00' }, { daysBefore: 1, time: '20:00' }]
// 날짜 있는 할 일: 그 전날 09:00
export const TASK_DUE_TIME = { daysBefore: 1, time: '09:00' }

// 없으면 출발할 수 없는 것. 이름에 이 말이 들어 있으면 맨 앞에 둔다
const ESSENTIAL_WORDS = ['여권', '신분증', '주민등록증', '운전면허', '면허증', '비자', '탑승권', '항공권', 'passport', 'visa']

export function isEssential(title) {
  const text = String(title ?? '').toLowerCase()
  return ESSENTIAL_WORDS.some(word => text.includes(word))
}

// 묶음은 형식의 순서대로, 각 묶음 안에서 안 한 것이 위(원래 순서), 한 것이 아래(원래 순서)
export function groupedChecklist(checklist) {
  return CHECK_GROUPS.map(group => {
    const items = checklist.filter(item => item.group === group)
    return {
      group,
      left: items.filter(item => !item.done),
      done: items.filter(item => item.done),
      total: items.length
    }
  }).filter(entry => entry.total > 0)
}

export function progress(checklist) {
  const done = checklist.filter(item => item.done).length
  return { done, total: checklist.length, left: checklist.length - done }
}

// 안 챙긴 준비물. 없으면 못 떠나는 것이 맨 앞(그 안에서는 원래 순서)
export function packingLeft(doc) {
  const left = doc.checklist.filter(item => item.group === PACKING && !item.done)
  return [...left.filter(item => isEssential(item.title)), ...left.filter(item => !isEssential(item.title))]
}

// "준비물 5개가 남았어요: 아이젠, 등산스틱, 보온병 외 2개"
export function packingMessage(items, shown = 3) {
  if (!items.length) return ''
  const names = items.slice(0, shown).map(item => item.title).join(', ')
  const rest = items.length - shown
  return `준비물 ${items.length}개가 남았어요: ${names}${rest > 0 ? ` 외 ${rest}개` : ''}`
}

// 늦게 가져와 이미 지난 알림도 건너뛰지 않도록, 그 시점이 지났으면 홈에 보여 줄 남은 준비.
//   packing: 출발 3일 전 09:00이 지났으면 안 챙긴 준비물
//   tasks:   날짜 없는 할 일은 준비물과 같은 때, 날짜 있는 할 일은 그 전날 09:00이 지났으면
// 여행이 시작되면 보여 주지 않는다.
// times: 알림 설정의 시각(src/notify/plan.js의 prepTimes). 없으면 기본값
export function prepDue(doc, now, { first = PREP_TIMES[0], task = TASK_DUE_TIME } = {}) {
  const home = doc.trip.homeTimezone
  const { start, firstDate } = tripBounds(doc)
  if (now >= start) return { packing: [], tasks: [], packingStarted: false }
  const packingStarted = now >= zonedToInstant(addDays(firstDate, -first.daysBefore), first.time, home)
  const tasks = doc.checklist.filter(item => item.group === TASKS && !item.done).filter(item => {
    if (!item.due) return packingStarted
    return now >= zonedToInstant(addDays(item.due, -task.daysBefore), task.time, home)
  })
  return { packing: packingStarted ? packingLeft(doc) : [], tasks, packingStarted }
}
