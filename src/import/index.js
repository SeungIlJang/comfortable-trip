// 가져오기의 입구. 다른 부분(화면, 저장, 알림)은 이 파일의 함수만 쓴다.
// 다른 입력(다른 앱의 열기·공유: inbox.js, receive.js)도 여기의 readTripText로 모은다.
import { extractJson } from './extract.js'
import { validateTrip } from './validate.js'
import { buildRepairPrompt } from './repairPrompt.js'

export { CONVERSION_PROMPT, REVISION_PROMPT } from './prompts.generated.js'
export { fatalMessage, issueMessage, issueOutcome, summarizeMissing, describe, jsonPath } from './messages.js'
export { summarize, findGaps, findRef, getField, setField } from './review.js'

export const ACCEPTED_FILES = '.json,.txt,.md,application/json,text/plain,text/markdown'
export const MAX_FILE_BYTES = 5 * 1024 * 1024

// 글 → { fatal, issues, doc, raw, cleaned, repairPrompt }
// fatal이 있으면 가져올 수 없다. 없으면 doc을 가져올 수 있고, issues는 고친 것과 확인할 것이다.
export function readTripText(text) {
  const extracted = extractJson(text)
  if (!extracted.ok) {
    return { fatal: extracted.fatal, issues: [], doc: null, raw: null, cleaned: [], repairPrompt: buildRepairPrompt({ fatal: extracted.fatal }) }
  }
  const { fatal, issues, doc } = validateTrip(extracted.value)
  return {
    fatal,
    issues,
    doc,
    raw: extracted.value,
    cleaned: extracted.cleaned,
    repairPrompt: buildRepairPrompt({ fatal, issues }, extracted.value)
  }
}

// 걸러낸 것을 사람이 볼 말로
export const CLEANED_LABELS = {
  'code-block': '코드 블록 표시(```)',
  'text-before': 'JSON 앞의 설명 문장',
  'text-after': 'JSON 뒤의 설명 문장',
  comment: '주석(//)',
  'trailing-comma': '마지막 쉼표',
  'raw-newline': '글 안의 줄바꿈'
}
