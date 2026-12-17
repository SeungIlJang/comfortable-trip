// 검사 결과를 사람이 알아볼 말로 바꾼다. 예: "둘째 날(3월 19일) 3번째 일정 '교토 관광'의 시각이 25:10입니다."
// 위치는 원래 JSON(raw)을 보고 만든다. 앱이 고친 뒤의 순서가 아니라 사용자가 붙여 넣은 파일 기준이다.

const DAY_ORDINALS = ['첫째', '둘째', '셋째', '넷째', '다섯째', '여섯째', '일곱째', '여덟째', '아홉째', '열째']

export const FIELDS = {
  title: '제목', startDate: '시작일', endDate: '종료일', homeTimezone: '출발지 시간대(homeTimezone)', travelers: '인원',
  destinations: '도시 목록', id: 'id', name: '이름', country: '나라', timezone: '시간대', type: '종류', provider: '업체',
  decided: '결정 여부(decided)', candidates: '후보 목록', start: '출발·시작', end: '도착·끝', place: '장소', date: '날짜',
  time: '시각', purchase: '구매 정보', status: '구매 상태', deadline: '구매 기한', where: '구매처', url: '링크 주소',
  price: '금액', amount: '금액', amountMax: '최대 금액', currency: '통화', per: '금액 기준(per)', confirmation: '예약번호',
  notes: '메모', guideId: '연결된 가이드', bookingId: '연결된 예약', links: '링크 목록', source: '원문 구절',
  destinationId: '도시(destinationId)', options: '안 목록', items: '일정 목록', endTime: '끝나는 시각', address: '주소',
  detail: '설명', option: '안(option)', when: '보는 때(when)', steps: '단계 목록', sign: '표지판 글자', group: '묶음',
  note: '메모', due: '기한', done: '완료 여부', text: '내용', ref: '가리키는 항목(ref)', question: '질문',
  format: '형식 이름(format)', version: '형식 버전(version)', trip: '여행 정보(trip)', bookings: '예약 목록(bookings)',
  days: '날짜별 일정(days)', guides: '가이드 목록(guides)', checklist: '체크리스트', review: '확인 질문(review)', appState: '앱 상태(appState)'
}

const KIND_NAMES = { booking: '예약', guide: '가이드', destination: '도시', item: '일정', step: '단계', check: '체크리스트 항목' }
export const STATUS_NAMES = { todo: '사야 함(todo)', done: '샀음(done)', onsite: '현장에서(onsite)', unknown: '모름(unknown)' }

// 받침이 있으면 first, 없으면 second ("시각이", "날짜가")
export function josa(word, first, second) {
  const base = String(word).replace(/\s*\([^)]*\)\s*$/, '').replace(/[^0-9A-Za-z\uac00-\ud7a3]+$/, '').trim()
  const last = base.at(-1) ?? ''
  const code = last.charCodeAt(0)
  // 받침 종류: 0 없음, 8 ㄹ, 그 밖은 있음. 숫자와 영문은 읽는 소리로 본다(1 일, 3 삼, l 엘 …).
  let final = 0
  if (code >= 0xac00 && code <= 0xd7a3) final = (code - 0xac00) % 28
  else if (/[0-9]/.test(last)) final = { 0: 21, 1: 8, 3: 16, 6: 1, 7: 8, 8: 8 }[last] ?? 0
  else if (/[lr]$/i.test(base)) final = 8
  else if (/[mn]$/i.test(base)) final = 4
  // "으로/로"는 ㄹ 받침 뒤에서 "로"
  const batchim = first === '으로' ? final !== 0 && final !== 8 : final !== 0
  return word + (batchim ? first : second)
}

export function dateLabel(date) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date ?? '')
  return match ? `${+match[2]}월 ${+match[3]}일` : null
}

function quote(value, max = 18) {
  if (typeof value !== 'string' || !value.trim()) return ''
  const text = value.trim()
  return ` '${text.length > max ? text.slice(0, max) + '…' : text}'`
}

export function show(value) {
  if (value === null || value === undefined) return '빈 값'
  if (typeof value === 'string') return `"${value.length > 30 ? value.slice(0, 30) + '…' : value}"`
  if (typeof value === 'object') return JSON.stringify(value).slice(0, 40)
  return String(value)
}

const at = (raw, path) => path.reduce((node, key) => (node == null ? undefined : node[key]), raw)

// 위치 문구: path가 가리키는 항목 ("둘째 날(3월 19일) 3번째 일정 '교토 관광'")과 칸 이름("시각")
export function describe(path, raw) {
  const parts = []
  let field = null
  let i = 0
  const take = () => path[i++]
  const top = take()
  if (top === undefined) return { where: '파일', field: null }
  if (top === 'trip') {
    parts.push('여행 정보')
    if (path[i] === 'destinations' && typeof path[i + 1] === 'number') {
      i++
      const n = take()
      parts.length = 0
      parts.push(`${n + 1}번째 도시${quote(at(raw, ['trip', 'destinations', n, 'name']))}`)
    }
  } else if (top === 'bookings' && typeof path[i] === 'number') {
    const n = take()
    parts.push(`${n + 1}번째 예약${quote(at(raw, ['bookings', n, 'title']))}`)
    const sub = path[i]
    if (sub === 'start' || sub === 'end') { i++; parts.push(sub === 'start' ? '출발·시작' : '도착·끝') }
    else if (sub === 'purchase' || sub === 'price') i++
    else if ((sub === 'candidates' || sub === 'links') && typeof path[i + 1] === 'number') {
      i++
      parts.push(`${take() + 1}번째 ${sub === 'links' ? '링크' : '후보'}`)
    }
  } else if (top === 'days' && typeof path[i] === 'number') {
    const n = take()
    const label = dateLabel(at(raw, ['days', n, 'date']))
    parts.push(`${DAY_ORDINALS[n] ?? `${n + 1}번째`} 날${label ? `(${label})` : ''}`)
    if (path[i] === 'items' && typeof path[i + 1] === 'number') {
      i++
      const m = take()
      parts.push(`${m + 1}번째 일정${quote(at(raw, ['days', n, 'items', m, 'title']))}`)
      if ((path[i] === 'links' || path[i] === 'candidates') && typeof path[i + 1] === 'number') {
        const sub = take()
        parts.push(`${take() + 1}번째 ${sub === 'links' ? '링크' : '후보'}`)
      }
    } else if (path[i] === 'options' && typeof path[i + 1] === 'number') {
      i++
      parts.push(`${take() + 1}번째 안`)
    }
  } else if (top === 'guides' && typeof path[i] === 'number') {
    const n = take()
    parts.push(`${n + 1}번째 가이드${quote(at(raw, ['guides', n, 'title']))}`)
    if (path[i] === 'steps' && typeof path[i + 1] === 'number') {
      i++
      parts.push(`${take() + 1}번째 단계`)
    }
    if (path[i] === 'links' && typeof path[i + 1] === 'number') {
      i++
      parts.push(`${take() + 1}번째 링크`)
    }
  } else if (top === 'checklist' && typeof path[i] === 'number') {
    const n = take()
    parts.push(`체크리스트 ${n + 1}번째 항목${quote(at(raw, ['checklist', n, 'title']))}`)
  } else if (top === 'notes' && typeof path[i] === 'number') {
    parts.push(`${take() + 1}번째 참고 내용`)
  } else if (top === 'review' && typeof path[i] === 'number') {
    parts.push(`${take() + 1}번째 확인 질문`)
  } else if (top === 'appState') {
    parts.push('앱 상태(appState)')
    i = path.length
  } else {
    i = 0
  }
  const rest = path.slice(i)
  if (rest.length) field = FIELDS[rest.at(-1)] ?? String(rest.at(-1))
  return { where: parts.join(' ') || null, field }
}

// "둘째 날(3월 19일) 3번째 일정 '교토 관광'의 시각"
function subject(path, raw) {
  const { where, field } = describe(path, raw)
  if (where && field) return `${where}의 ${field}`
  return where ?? field ?? '파일'
}

export function jsonPath(path) {
  return path.reduce((out, key) => typeof key === 'number' ? `${out}[${key}]` : out ? `${out}.${key}` : key, '') || '(파일 전체)'
}

// 문제 하나 → 무엇이 틀렸는지 한 문장
export function issueMessage(issue, raw) {
  const S = subject(issue.path, raw)
  const v = show(issue.value)
  const is = (word) => josa(word, '이', '가')
  switch (issue.code) {
    case 'bad-time': return `${is(S)} ${v}입니다. 시각은 "HH:MM" 24시간제(00:00~23:59)로 적어야 합니다.`
    case 'time-format': return `${is(S)} ${v}입니다. 시각은 "HH:MM" 모양(두 자리:두 자리)이어야 합니다.`
    case 'bad-date': return `${is(S)} ${v}입니다. 없는 날짜이거나 "YYYY-MM-DD" 모양이 아닙니다.`
    case 'date-format': return `${is(S)} ${v}입니다. 날짜는 "YYYY-MM-DD" 모양이어야 합니다.`
    case 'bad-timezone': return `${is(S)} ${v}입니다. "Asia/Seoul"처럼 IANA 시간대 이름이어야 합니다.`
    case 'timezone-alias': return `${is(S)} ${v}입니다. 약자가 아니라 "Asia/Seoul"처럼 IANA 시간대 이름이어야 합니다.`
    case 'bad-enum': return `${is(S)} ${v}입니다. ${issue.allowed.map(a => `"${a}"`).join(', ')} 중 하나여야 합니다.`
    case 'enum-case': return `${is(S)} ${v}입니다. 대소문자까지 정해진 값과 같아야 합니다.`
    case 'not-text': return `${is(S)} ${v}입니다. 글자(문자열)여야 합니다.`
    case 'not-bool': return `${is(S)} ${v}입니다. true나 false여야 합니다.`
    case 'not-number': return `${is(S)} ${v}입니다. 숫자만 적어야 합니다.`
    case 'not-array': return `${is(S)} 목록([ ])이 아닙니다.`
    case 'not-object': return `${is(S)} { } 모양이 아닙니다 (${v}).`
    case 'not-object-item': return `${is(S)} { } 모양이 아닙니다 (${v}).`
    case 'required': return `${is(S)} 비어 있습니다. 꼭 있어야 하는 값입니다.`
    case 'missing': return `${is(S)} 빠졌습니다.`
    case 'bad-url': return `${is(S)} ${v}입니다. http:// 또는 https://로 시작하는 주소만 쓸 수 있습니다.`
    case 'bad-currency': return `${is(S)} ${v}입니다. "KRW", "JPY" 같은 세 글자 통화 코드여야 합니다.`
    case 'currency-format': return `${is(S)} ${v}입니다. "KRW", "JPY" 같은 세 글자 통화 코드여야 합니다.`
    case 'range-reversed': return `${is(S)} ${v}로 앞뒤가 바뀌었습니다.`
    case 'id-missing': return `${subject(issue.path.slice(0, -1), raw)}에 id가 없습니다.`
    case 'id-format': return `${subject(issue.path.slice(0, -1), raw)}의 id ${v}에 영문 소문자·숫자·하이픈 말고 다른 글자가 있습니다.`
    case 'id-duplicate': return `${subject(issue.path.slice(0, -1), raw)}의 id ${v}${issue.firstPath ? `가 ${describe(issue.firstPath, raw).where}의 id와` : '가 다른 항목과'} 겹칩니다.`
    case 'bad-ref': return `${is(S)} ${v}인데 그런 id의 ${is(KIND_NAMES[issue.kind] ?? '항목')} 없습니다.`
    case 'ref-renamed': return `${is(S)} ${v}입니다. 가리키는 항목의 id와 글자가 다릅니다.`
    case 'bad-option': return `${is(S)} ${v}인데 그날의 options에 그런 안이 없습니다${issue.allowed?.length ? ` (있는 안: ${issue.allowed.join(', ')})` : ''}.`
    case 'key-renamed': return `${josa(`"${issue.value}" 칸`, '은', '는')} 이름이 틀렸습니다. "${issue.fixed}"여야 합니다.`
    case 'unknown-key': return `${josa(`"${issue.value}"`, '은', '는')} 형식에 없는 칸입니다${issue.path.length > 1 ? ` (${describe(issue.path.slice(0, -1), raw).where ?? '파일'})` : ''}.`
    case 'format-missing': return '"format": "modu-trip"이 없습니다.'
    case 'format-case': return `format이 ${v}입니다. 정확히 "modu-trip"이어야 합니다.`
    case 'version-missing': return '"version": 1이 없습니다.'
    case 'version-text': return `version이 ${v}(글자)입니다. 숫자 1이어야 합니다.`
    case 'out-of-range': return `${is(S)} ${dateLabel(issue.value) ?? v}로 여행 기간(${dateLabel(issue.start)}~${dateLabel(issue.end)}) 밖입니다.`
    case 'end-before-start': return `${subject(issue.path, raw)}의 끝(${issue.end})이 시작(${issue.value})보다 이릅니다.`
    case 'time-order': return `${is(S)} ${issue.value}로 앞 일정(${issue.previous})보다 이릅니다. 일정은 시간순이어야 합니다.`
    case 'end-without-start': return `${is(S)} ${issue.value}인데 시작 시각이 없습니다.`
    case 'day-missing': return `${dateLabel(issue.value)} 일정이 없습니다. days에는 여행 기간의 모든 날이 있어야 합니다.`
    case 'day-duplicate': return `${dateLabel(issue.value)} 일정이 두 번 있습니다.`
    case 'days-order': return '날짜별 일정(days)이 날짜순이 아닙니다.'
    case 'day-dropped': return `${subject(issue.path, raw)}에 날짜가 없어 어느 날인지 알 수 없습니다.`
    case 'date-derived': return `${is(S)} 없거나 틀렸습니다.`
    case 'trip-dates-unknown': return '여행 시작일과 종료일을 알 수 없습니다.'
    case 'no-steps': return `${subject(issue.path.slice(0, -1), raw)}에 단계가 없습니다.`
    case 'review-ref': return `${is(S)} ${v}인데 그런 id의 항목이 없습니다.`
    case 'source-long': return `${is(S)} ${issue.length}자입니다. 30자 이내여야 합니다.`
    case 'sensitive': return `${S}에 ${issue.kind === 'card' ? '카드번호' : '주민등록번호'}처럼 보이는 숫자가 있습니다. 이런 번호는 넣지 않아야 합니다.`
    case 'app-state-invalid': return 'appState가 앱이 만든 모양이 아닙니다.'
    default: return `${S}: ${issue.code}`
  }
}

// 앱이 그 문제를 어떻게 처리했는지
export function issueOutcome(issue) {
  if (issue.code === 'day-missing') return '빈 날을 넣었어요'
  if (issue.code === 'days-order') return '날짜순으로 정렬했어요'
  if (issue.code === 'day-dropped') return '이 날은 빼고 가져와요'
  if (issue.code === 'not-object-item') return '이 항목은 빼고 가져와요'
  if (issue.code === 'unknown-key') return '이 칸은 읽지 않아요'
  if (issue.code === 'trip-dates-unknown') return '가져온 뒤 직접 적어야 해요'
  if (issue.code === 'sensitive') return '그대로 두었어요. 가져온 뒤 지우는 것이 좋아요'
  if ('fixed' in issue && issue.fixed !== undefined) {
    const fixed = issue.code === 'bad-enum' && issue.path.at(-1) === 'status' ? STATUS_NAMES[issue.fixed] : show(issue.fixed)
    return `${josa(fixed, '으로', '로')} 고쳤어요`
  }
  if (issue.level === 'warning') return '그대로 두었어요'
  if (issue.level === 'missing') return '빈 값으로 채웠어요'
  return '비워 두었어요'
}

// 빠진 칸 요약: [{ key, label, count }] (많은 순)
export function summarizeMissing(issues) {
  const counts = new Map()
  for (const issue of issues) {
    if (issue.level !== 'missing') continue
    const key = issue.path.at(-1)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return [...counts].map(([key, count]) => ({ key, label: FIELDS[key] ?? key, count })).sort((a, b) => b.count - a.count)
}

// 가져올 수 없는 경우의 제목, 설명, 다음 행동
// action: 'convert'(변환 프롬프트를 AI에) | 'repair'(수정 요청 문구를 AI에) | 'update'(앱 업데이트) | 'retry'(다시 붙여 넣기)
export function fatalMessage(fatal) {
  switch (fatal.code) {
    case 'empty': return { title: '내용이 비어 있어요', detail: '붙여 넣은 글이나 파일에 아무것도 없습니다.', action: 'retry' }
    case 'html': return { title: '여행 계획 문서(HTML)예요', detail: '이 앱은 AI가 modu-trip 형식으로 바꾼 파일만 읽어요. 계획을 만든 AI에게 변환 프롬프트를 붙여 넣어 바꿔 달라고 하세요.', action: 'convert' }
    case 'no-json': return { title: 'JSON을 찾지 못했어요', detail: '붙여 넣은 글에 { 로 시작하는 JSON이 없습니다. AI가 준 답에서 코드 블록 전체를 복사했는지 확인하세요. 아직 변환하지 않았다면 변환 프롬프트를 쓰세요.', action: 'convert' }
    case 'truncated': return { title: 'JSON이 중간에 끊겼어요', detail: `AI의 답이 끝까지 오지 않았습니다. 마지막 부분: ${fatal.tail ?? ''}`, action: 'repair' }
    case 'syntax': return { title: 'JSON 문법이 틀렸어요', detail: fatal.line ? `${fatal.line}번째 줄 ${fatal.column}번째 글자 근처가 틀렸습니다: ${fatal.near}` : 'JSON 문법이 맞지 않습니다.', action: 'repair' }
    case 'not-object': return { title: '여행 파일 모양이 아니에요', detail: 'JSON이 { } 하나로 된 객체가 아닙니다.', action: 'repair' }
    case 'not-modu-trip': return { title: 'modu-trip 형식이 아니에요', detail: fatal.value ? `이 파일의 형식 이름은 ${show(fatal.value)}입니다. 변환 프롬프트로 다시 바꿔 달라고 하세요.` : '"format": "modu-trip"이 없고 여행 정보도 없습니다. 변환 프롬프트로 다시 바꿔 달라고 하세요.', action: 'convert' }
    case 'unknown-version': return { title: '모르는 형식 버전이에요', detail: `이 파일의 형식 버전은 ${show(fatal.value)}입니다. 이 앱은 버전 1을 읽어요.`, action: 'repair' }
    case 'newer-version': return { title: '앱을 업데이트해야 해요', detail: `이 파일은 형식 버전 ${fatal.value}로 만들어졌어요. 이 앱은 버전 1까지 읽을 수 있습니다. 앱을 최신 버전으로 업데이트하거나, AI에게 버전 1 형식으로 다시 바꿔 달라고 하세요.`, action: 'update' }
    default: return { title: '가져올 수 없어요', detail: fatal.code, action: 'retry' }
  }
}
