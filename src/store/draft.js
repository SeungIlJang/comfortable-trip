// 가져오기 화면에서 읽은 결과를 확인 화면(과 합치기 화면)으로 넘긴다. 저장하지 않는다(앱을 끄면 사라진다).
import { reactive } from 'vue'
import { readTripText } from '../import/index.js'

// target: 여행 화면의 "다시 가져오기"로 왔으면 그 여행 id (그 여행과 합친다)
// pending: 확인 화면에서 고친 뒤 합치기 화면으로 넘길 것 { doc, base, edited, reviewDone, matches }
export const draft = reactive({ result: null, origin: null, name: null, text: '', target: null, pending: null })

// origin: 'file' | 'paste' | 'share'(다른 앱에서 공유받은 글) | 'example'
export function readDraft(text, origin, name = null, target = null) {
  draft.text = text
  draft.origin = origin
  draft.name = name
  draft.target = target
  draft.pending = null
  draft.result = readTripText(text)
  return draft.result
}

export function clearDraft() {
  draft.result = null
  draft.origin = null
  draft.name = null
  draft.text = ''
  draft.target = null
  draft.pending = null
}
