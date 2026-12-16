// 앱의 웹 번들을 새 버전으로 바꿀지 정하고, 안 바꾸면 이유를 말한다(순수 함수).
// own: 지금 도는 번들의 ota-version.json, latest: 사이트의 ota/latest.json
export function updateDecision(own, latest) {
  if (!own?.version) return { update: false, reason: 'no-own' }
  if (!latest?.version || !latest.url) return { update: false, reason: 'no-latest' }
  // 업데이트 플러그인은 검증 값(SHA-256) 없는 번들을 받지 않는다
  if (!latest.checksum) return { update: false, reason: 'no-checksum' }
  if (!/^https:\/\//.test(latest.url)) return { update: false, reason: 'not-https' }
  // 다른 앱 셸(플러그인 구성)용으로 만든 번들은 없는 플러그인을 부를 수 있다
  if (own.nativeApi !== latest.nativeApi) return { update: false, reason: 'native-mismatch' }
  if (own.version === latest.version) return { update: false, reason: 'same' }
  return { update: true, reason: 'newer' }
}

const BLOCKED = {
  'no-own': '이 앱에 버전 파일이 없어 업데이트를 확인할 수 없어요',
  'no-latest': '최신 버전 정보를 받지 못했어요. 인터넷이 될 때 다시 확인해요',
  'no-checksum': '게시된 버전에 검증 값이 없어 받지 않았어요',
  'not-https': '게시된 주소가 안전하지 않아 받지 않았어요',
  'native-mismatch': '새 버전은 스토어에서 앱을 업데이트해야 받을 수 있어요'
}

// 설정 화면의 한 줄. 실패도 말로 남겨 둔다(조용히 멈추면 원인을 알 수 없다)
export function updateNote({ status, error, percent }) {
  if (status === 'checking') return '업데이트 확인 중…'
  if (status === 'current') return '최신 버전이에요'
  if (status === 'downloading') return Number.isFinite(percent) ? `새 버전 받는 중 ${Math.round(percent)}%` : '새 버전 받는 중'
  if (status === 'applying') return '새 버전을 적용하는 중이에요'
  if (status === 'ready') return '새 버전을 받았어요. 다음에 앱을 열 때 적용돼요'
  if (status === 'blocked') return BLOCKED[error] ?? '업데이트를 확인할 수 없어요'
  if (status === 'failed') return error ? `업데이트 실패: ${error}` : '업데이트 실패'
  return ''
}

// 어느 화면에서든 위에 띄우는 안내. 빈 글이면 보일 것이 없다
//   downloading: 받는 동안 작은 띠(화면은 그대로 쓸 수 있다)
//   applying: 곧 앱이 다시 열리므로 화면을 덮고 기다리게 한다
export function updateMessage({ status, percent }) {
  if (status === 'downloading') {
    const known = Number.isFinite(percent) && percent >= 0 && percent <= 100
    return known ? `새 버전을 받는 중이에요 ${Math.round(percent)}%` : '새 버전을 받는 중이에요'
  }
  if (status === 'applying') return '업데이트 중이에요'
  return ''
}

// 업데이트 안내에 함께 보이는 버전: "버전 1a2b3c4d → 5e6f7a8b". 새 버전을 모르면 빈 글
export function updateVersions({ version, next }) {
  if (!next) return ''
  const short = value => String(value).slice(0, 8)
  return version ? `버전 ${short(version)} → ${short(next)}` : `새 버전 ${short(next)}`
}

// "버전 1a2b3c4d · 12월 16일 14:05 빌드 · 앱 0.1.0"
export function versionLabel({ version, built, native }) {
  if (!version) return ''
  const parts = [`버전 ${version.slice(0, 8)}`]
  const date = built ? new Date(built) : null
  if (date && !Number.isNaN(date.getTime())) {
    const two = number => String(number).padStart(2, '0')
    parts.push(`${date.getMonth() + 1}월 ${date.getDate()}일 ${two(date.getHours())}:${two(date.getMinutes())} 빌드`)
  }
  if (native) parts.push(`앱 ${native}`)
  return parts.join(' · ')
}
