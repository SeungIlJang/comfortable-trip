// 같이 쓰는 것과 각자 쓰는 것을 가른다.
//   같이: 여행 내용 전체(일정, 예약, 샀어요 표시, 예약번호, 할 일 체크), 메모, 고른 A안·B안, 질문에 답한 것
//   각자: 준비물 체크(각자 자기 짐), 가이드 진행, 알림 설정, 다시 가져오기 기준(base)
import { validateTrip } from '../import/validate.js'

export const PERSONAL_GROUP = '준비물'
const clone = value => JSON.parse(JSON.stringify(value))
const personal = item => item?.group === PERSONAL_GROUP

export function toPayload(record) {
  const { appState: _ignored, ...doc } = clone(record.doc)
  for (const item of doc.checklist ?? []) if (personal(item)) item.done = false
  const state = record.state ?? {}
  return {
    v: 1,
    doc,
    state: {
      memos: clone(state.memos ?? {}),
      reviewDone: Object.fromEntries((state.reviewDone ?? []).map(key => [key, true])),
      reviewAnswers: clone(state.reviewAnswers ?? {}),
      chosenOptions: clone(state.chosenOptions ?? {})
    }
  }
}

const strings = (value, max = 2000) => Object.fromEntries(Object.entries(value && typeof value === 'object' && !Array.isArray(value) ? value : {})
  .filter(([key, text]) => typeof text === 'string' && text.length <= max && key.length <= 200))

// 서버에서 받은 것은 남이 만든 글이다. 파일을 가져올 때와 같은 검사를 거친 것만 쓴다. 못 쓰면 null
export function readPayload(value) {
  if (!value || value.v !== 1 || !value.doc) return null
  const { fatal, doc } = validateTrip(value.doc)
  if (fatal || !doc) return null
  const { appState: _ignored, ...plain } = doc
  const state = value.state ?? {}
  return {
    v: 1,
    doc: plain,
    state: {
      memos: strings(state.memos),
      reviewDone: Object.fromEntries(Object.keys(state.reviewDone && typeof state.reviewDone === 'object' ? state.reviewDone : {}).filter(key => key.length <= 300).map(key => [key, true])),
      reviewAnswers: strings(state.reviewAnswers, 200),
      chosenOptions: strings(state.chosenOptions, 40)
    }
  }
}

// 합친 결과를 여행에 넣는다. 준비물 체크는 이 기기 것을 그대로 둔다
export function applyPayload(record, payload, now = Date.now()) {
  const mine = new Map((record.doc?.checklist ?? []).filter(personal).map(item => [item.id, item.done === true]))
  const doc = clone(payload.doc)
  for (const item of doc.checklist ?? []) if (personal(item)) item.done = mine.get(item.id) ?? false
  record.doc = doc
  record.state = {
    ...record.state,
    memos: clone(payload.state.memos),
    reviewDone: Object.keys(payload.state.reviewDone),
    reviewAnswers: clone(payload.state.reviewAnswers),
    chosenOptions: clone(payload.state.chosenOptions),
    updatedAt: new Date(now).toISOString()
  }
}
