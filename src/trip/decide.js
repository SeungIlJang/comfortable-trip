// 아직 정하지 않은 것: 후보가 있는 예약·일정, A안·B안을 안 고른 날, AI가 물어본 것. 순수 함수.
import { chosenOption, needsChoice } from './timeline.js'

export const bookingUndecided = booking => booking.decided === false
export const itemUndecided = item => item.candidates?.length > 0 && !item.place

// 날짜순 목록. kind: 'booking' | 'item' | 'day'
// 안을 고른 날에는 다른 안의 일정은 넣지 않는다
// questions: 아직 열려 있는 AI 질문(questions.js). 이미 목록에 있는 예약·일정이면 질문 글만 붙이고, 아니면 줄을 더한다
export function undecidedList(doc, chosen = {}, questions = []) {
  const list = []
  for (const booking of doc.bookings) {
    if (bookingUndecided(booking)) list.push({ kind: 'booking', id: booking.id, title: booking.title, date: booking.start?.date ?? null, count: booking.candidates.length, to: `/buy/${booking.id}` })
  }
  for (const day of doc.days) {
    if (needsChoice(day, chosen)) list.push({ kind: 'day', id: day.date, title: day.title || '이날 계획', date: day.date, count: day.options.length, to: `/days?date=${day.date}` })
    const pick = chosenOption(day, chosen)
    for (const item of day.items) {
      if (pick && item.option !== null && item.option !== pick) continue
      if (itemUndecided(item)) list.push({ kind: 'item', id: item.id, title: item.title, date: day.date, count: item.candidates.length, to: `/days/item/${item.id}` })
    }
  }
  for (const question of questions) {
    const same = list.find(entry => entry.kind !== 'day' && entry.id === question.ref)
    if (same) same.question = question.question
    else list.push({ kind: 'question', id: question.key, title: question.title ?? '확인할 것', date: question.date, count: 0, question: question.question, to: question.to })
  }
  return list.sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'))
}
