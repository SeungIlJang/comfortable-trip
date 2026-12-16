// 다른 앱의 "열기"·"공유"로 받은 것을 가져오기 확인 화면에 넘길 모양으로 바꾼다.
// 네이티브 쪽(src/import/receive.js)과 떼어 두어 테스트할 수 있게 한다.
import { MAX_FILE_BYTES } from './index.js'

const ERRORS = {
  'too-large': '받은 파일이 너무 커요. 여행 파일은 보통 1MB보다 작아요. 맞는 파일인지 확인하세요.',
  empty: '받은 내용이 비어 있어요. AI의 답이나 trip.json 파일을 보내 주세요.',
  unreadable: '받은 파일을 읽지 못했어요. 앱에서 "파일 고르기"로 다시 골라 보세요.'
}

// payload: 네이티브가 준 { text?, name?, error? }. 받은 것이 없으면 null
// → null | { error: 화면에 보일 문구 } | { text, origin: 'file' | 'share', name }
export function receivedDraft(payload) {
  if (!payload || (payload.text == null && !payload.error)) return null
  if (payload.error) return { error: ERRORS[payload.error] ?? ERRORS.unreadable }
  const text = String(payload.text)
  if (text.length > MAX_FILE_BYTES) return { error: ERRORS['too-large'] }
  if (!text.trim()) return { error: ERRORS.empty }
  const name = typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : null
  return { text, origin: name ? 'file' : 'share', name }
}

// iOS가 "열기"로 넘긴 주소 중 이 앱이 읽을 것: 기기 안의 파일(file:)만
export function isReceivedFileUrl(url) {
  return typeof url === 'string' && /^file:\/\//i.test(url)
}

// iOS는 받은 파일을 앱의 Documents/Inbox에 복사해 넘긴다. 읽은 뒤 지울 복사본인지
export function isInboxCopy(url) {
  return isReceivedFileUrl(url) && /\/Documents\/Inbox\//.test(url)
}

export function fileNameFromUrl(url) {
  try {
    const last = new URL(url).pathname.split('/').filter(Boolean).pop()
    return last ? decodeURIComponent(last) : null
  } catch {
    return null
  }
}
