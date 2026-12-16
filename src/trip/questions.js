// AI가 정하지 못해서 물어본 것(review). 순수 함수.
// 답하는 길은 셋: 항목의 후보를 고른다(pick) / 질문의 선택지를 고르거나 답을 적는다(state.reviewAnswers) / 선택지가 없으면 "해결했어요"로 표시한다(state.reviewDone).
import { findRef } from '../import/review.js'

// reviewDone에 적는 이름. 가리키는 항목이 없는 질문은 질문 글로 구분한다
export const questionKey = entry => entry.ref ?? `q:${entry.question}`

// 후보를 고르면 답이 되는 질문인가
const pickable = target =>
  (target?.kind === 'booking' && (target.entry.decided === false || target.entry.candidates.length > 0)) ||
  (target?.kind === 'item' && target.entry.candidates.length > 0)
const picked = target => (target.kind === 'booking' ? target.entry.decided !== false : Boolean(target.entry.place))

const screenOf = (target, ref) =>
  target?.kind === 'booking' ? `/buy/${ref}` : target?.kind === 'item' ? `/days/item/${ref}` : '/questions'
const dateOf = target =>
  target?.kind === 'booking' ? target.entry.start?.date ?? null : target?.kind === 'item' ? target.day.date : null

// 질문마다: 가리키는 항목, 갈 화면, 항목의 후보를 고르는 질문인지(pick), 질문의 선택지(options)와 고른 답(answer), 아직 열려 있는지(open)
// state: 여행의 state({ reviewDone, reviewAnswers })
export function questionList(doc, state = {}) {
  const done = state?.reviewDone ?? []
  const answers = state?.reviewAnswers ?? {}
  return (doc.review ?? []).map(entry => {
    const target = entry.ref ? findRef(doc, entry.ref) : null
    const key = questionKey(entry)
    const pick = pickable(target)
    const marked = done.includes(key)
    const options = pick ? [] : entry.options ?? []
    const answer = pick ? null : answers[key] ?? null
    return {
      key, ref: entry.ref ?? null, question: entry.question, kind: target?.kind ?? null, title: target?.title ?? null,
      date: dateOf(target), to: screenOf(target, entry.ref), pick, options, answer, marked,
      open: !marked && !answer && !(pick && picked(target))
    }
  })
}

export const openQuestions = (doc, state = {}) => questionList(doc, state).filter(question => question.open)
