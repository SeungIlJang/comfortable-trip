// 홈 화면의 내용: 시기, D-day, 맨 위에 크게 보여 줄 "지금 가장 먼저 할 것" 하나. 순수 함수.
import { phaseOf, daysUntilStart, todayOf, needsChoice, activeItems, tripBounds } from './timeline.js'
import { nowView } from './now.js'
import { prepTimes } from '../notify/plan.js'
import { buyList, isUrgent } from './buy.js'
import { buyWords } from './labels.js'
import { prepDue, packingLeft, packingMessage, progress, isEssential } from './checklist.js'
import { undecidedList } from './decide.js'
import { openQuestions } from './questions.js'

// 출발이 이만큼 남았을 때부터 정하지 않은 것을 안 산 것보다 앞에 둔다
const DECIDE_SOON_DAYS = 7

const names = (list, pick, shown = 3) => {
  const text = list.slice(0, shown).map(pick).join(', ')
  return list.length > shown ? `${text} 외 ${list.length - shown}개` : text
}

export function homeSummary(record, now, notify = null) {
  const doc = record.doc
  const chosen = record.state?.chosenOptions ?? {}
  const phase = phaseOf(doc, now)
  const days = daysUntilStart(doc, now)
  const buy = buyList(doc, now)
  const prep = prepDue(doc, now, prepTimes(notify))
  const undecided = undecidedList(doc, chosen, openQuestions(doc, record.state))
  const checks = progress(doc.checklist)
  const today = phase === 'during' ? todayOf(doc, now) : null
  const todayChoice = today && needsChoice(today, chosen)
  // 지금 할 일 화면과 같은 계산(자정 넘김, 시각 미정 일정 포함)
  const moment = phase === 'during' ? nowView(doc, chosen, now) : { current: null, next: null, between: [] }

  const summary = {
    phase, days, buy, prep, undecided, checks, today, todayChoice, moment,
    bounds: tripBounds(doc),
    packingLeft: packingLeft(doc),
    top: null
  }
  // 맨 위 할 일은 후보 고르기까지만. 질문만 남은 것은 목록에는 보이지만 준비·살 것을 밀어내지 않는다
  const picks = { ...summary, undecided: undecided.filter(entry => entry.kind !== 'question') }
  summary.top = phase === 'before' ? beforeAction(picks) : phase === 'during' ? duringAction(summary, doc, chosen) : afterAction()
  return summary
}

function beforeAction({ days, buy, prep, undecided, packingLeft: packing }) {
  const overdue = buy.left.filter(row => row.state.key === 'overdue')
  if (overdue.length) {
    return {
      kind: 'buy-overdue', tone: 'danger', icon: 'alert-triangle',
      title: overdue.length === 1 ? `${overdue[0].booking.title} ${buyWords(overdue[0].booking.type).deadline}이 지났어요` : `기한이 지난 예약·구매 ${overdue.length}개`,
      detail: overdue.length === 1 ? `지금 ${buyWords(overdue[0].booking.type).can} 확인해 주세요` : names(overdue, row => row.booking.title),
      to: overdue.length === 1 ? `/buy/${overdue[0].booking.id}` : '/buy', label: '예약·구매 보기'
    }
  }
  const urgent = buy.left.filter(row => isUrgent(row.state))
  if (urgent.length) {
    const row = urgent[0]
    const words = buyWords(row.booking.type)
    return {
      kind: 'buy-soon', tone: 'todo', icon: 'clock',
      title: `${row.booking.title} ${words.act}`,
      detail: row.state.daysLeft === 0 ? `오늘까지 ${words.must}` : `${row.state.daysLeft}일 안에 ${words.must}`,
      to: `/buy/${row.booking.id}`, label: words.go
    }
  }
  if (undecided.length && days <= DECIDE_SOON_DAYS) return decideAction(undecided)
  const essentials = prep.packing.filter(item => isEssential(item.title))
  if (prep.packing.length || prep.tasks.length) {
    const parts = []
    if (prep.packing.length) parts.push(packingMessage(prep.packing))
    if (prep.tasks.length) parts.push(`할 일 ${prep.tasks.length}개: ${names(prep.tasks, item => item.title, 2)}`)
    return {
      kind: 'prep', tone: essentials.length ? 'danger' : 'todo', icon: 'checklist',
      title: essentials.length ? `${names(essentials, item => item.title, 2)} 챙기기` : `출발 준비 ${prep.packing.length + prep.tasks.length}개가 남았어요`,
      detail: parts.join(' · '),
      to: '/checklist?show=left', label: '남은 준비 보기'
    }
  }
  if (buy.left.length) {
    const row = buy.left[0]
    const words = buyWords(row.booking.type)
    return {
      kind: 'buy', tone: 'todo', icon: 'ticket',
      title: buy.left.length === 1 ? `${row.booking.title} ${words.act}` : `예약·구매 ${buy.left.length}개가 남았어요`,
      detail: row.booking.purchase.status === 'unknown' ? `${row.booking.title}: ${words.whether} 아직 몰라요` : names(buy.left, entry => entry.booking.title),
      to: buy.left.length === 1 ? `/buy/${row.booking.id}` : '/buy', label: buy.left.length === 1 ? words.go : '예약·구매 보기'
    }
  }
  if (undecided.length) return decideAction(undecided)
  if (packing.length) {
    return {
      kind: 'packing', tone: 'info', icon: 'checklist',
      title: '준비물을 챙겨요', detail: packingMessage(packing), to: '/checklist?show=left', label: '체크리스트 보기'
    }
  }
  return { kind: 'ready', tone: 'done', icon: 'circle-check', title: '준비가 다 됐어요', detail: '예약·구매와 준비물을 모두 챙겼어요', to: '/days', label: '일정 보기' }
}

function decideAction(undecided) {
  const first = undecided[0]
  return {
    kind: 'decide', tone: 'todo', icon: 'help-circle',
    title: undecided.length === 1 ? `${first.title} 정하기` : `정해야 할 것 ${undecided.length}개`,
    detail: names(undecided, entry => entry.title),
    to: first.to, label: undecided.length === 1 ? '정하러 가기' : '첫 번째부터 정하기'
  }
}

function duringAction({ today, todayChoice, moment }, doc, chosen) {
  if (todayChoice) {
    return {
      kind: 'choose-today', tone: 'todo', icon: 'arrows-split',
      title: '오늘 계획을 골라 주세요',
      detail: today.options.map(option => option.title).join(' / '),
      to: `/days?date=${today.date}`, label: '두 안 비교하기'
    }
  }
  if (moment.current) {
    return { kind: 'now', tone: 'sign', icon: 'map-pin', title: moment.current.item.title, eyebrow: '지금', detail: [moment.between?.length ? `이어서 할 일 ${moment.between.length}개` : null, moment.next ? `다음 ${moment.next.item.time} ${moment.next.item.title}` : '오늘 마지막 일정이에요'].filter(Boolean).join(' · '), to: '/now', label: '지금 할 일 보기' }
  }
  if (moment.between?.length) {
    const first = moment.between[0].item
    return { kind: 'now', tone: 'sign', icon: 'list-check', title: first.title, eyebrow: '이어서 할 일', detail: moment.next ? `다음 ${moment.next.item.time} ${moment.next.item.title} 전까지 ${moment.between.length}개` : `${moment.between.length}개 남았어요`, to: '/now', label: '지금 할 일 보기' }
  }
  if (moment.next) {
    return { kind: 'next', tone: 'sign', icon: 'clock', title: moment.next.item.title, eyebrow: `다음 ${moment.next.item.time}`, detail: moment.next.item.place ?? '', to: '/now', label: '지금 할 일 보기' }
  }
  const items = today ? activeItems(today, chosen) : []
  return {
    kind: 'day-done', tone: 'info', icon: 'moon',
    title: items.length ? '오늘 일정이 끝났어요' : '오늘은 정해진 일정이 없어요',
    detail: '내일 일정은 일정 화면에서 볼 수 있어요', to: '/days', label: '일정 보기'
  }
}

function afterAction() {
  return { kind: 'after', tone: 'info', icon: 'circle-check', title: '여행이 끝났어요', detail: '즐거운 여행이었길 바라요. 다음 여행 계획도 가져올 수 있어요', to: '/import', label: '다른 여행 가져오기' }
}
