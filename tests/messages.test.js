// 오류 문구가 사람이 알아볼 말로 위치를 가리키는지, 수정 요청 문구에 무엇이 들어가는지
import test from 'node:test'
import assert from 'node:assert/strict'
import { validateTrip } from '../src/import/validate.js'
import { issueMessage, issueOutcome, josa, fatalMessage, summarizeMissing, jsonPath } from '../src/import/messages.js'
import { readTripText } from '../src/import/index.js'
import { validDoc } from './helpers/fixture.js'

const messageFor = (mutate, code) => {
  const doc = validDoc()
  mutate(doc)
  const issue = validateTrip(doc).issues.find(i => i.code === code)
  assert.ok(issue, code)
  return { text: issueMessage(issue, doc), outcome: issueOutcome(issue), issue }
}

test('"둘째 날 3번째 일정의 시각이 25:10입니다" style: day, position, title and field', () => {
  const { text, outcome } = messageFor(d => { d.days[1].items[2].time = '25:10' }, 'bad-time')
  assert.match(text, /^둘째 날\(3월 28일\) 3번째 일정 '야경 투어'의 시각이 "25:10"입니다\./)
  assert.equal(outcome, '비워 두었어요')
})

test('bookings, guide steps, checklist and cities name their place', () => {
  assert.match(messageFor(d => { d.bookings[1].purchase.deadline = '2027-13-01' }, 'bad-date').text, /^2번째 예약 '1일차 숙소'의 구매 기한이 "2027-13-01"입니다/)
  assert.match(messageFor(d => { d.bookings[0].start.time = '25:00' }, 'bad-time').text, /^1번째 예약 '인천 → 파리' 출발·시작의 시각이/)
  assert.match(messageFor(d => { d.guides[0].steps[0].links[0].url = 'ftp://x' }, 'bad-url').text, /1번째 가이드 '공항 → 숙소' 1번째 단계 1번째 링크의 링크 주소가/)
  assert.match(messageFor(d => { d.checklist[0].group = '짐' }, 'bad-enum').text, /^체크리스트 1번째 항목 '여권'의 묶음이 "짐"입니다\. "준비물", "출발 전 할 일", "예약·구매", "현지에서 할 일" 중 하나/)
  assert.match(messageFor(d => { d.trip.destinations[0].timezone = 'Paris' }, 'bad-timezone').text, /^1번째 도시 '파리'의 시간대가 "Paris"입니다/)
})

test('references, duplicates and fixes say what happened', () => {
  const ref = messageFor(d => { d.days[0].items[2].bookingId = 'b9' }, 'bad-ref')
  assert.match(ref.text, /첫째 날\(3월 27일\) 3번째 일정 '숙소 체크인'의 연결된 예약이 "b9"인데 그런 id의 예약이 없습니다/)
  const duplicate = messageFor(d => { d.checklist[1].id = 'c1' }, 'id-duplicate')
  assert.match(duplicate.text, /체크리스트 2번째 항목 '환전'의 id "c1"가 체크리스트 1번째 항목 '여권'의 id와 겹칩니다/)
  assert.equal(duplicate.outcome, '"c1-2"로 고쳤어요')
  assert.equal(messageFor(d => { d.days[0].items[0].time = '8:00' }, 'time-format').outcome, '"08:00"으로 고쳤어요')
  assert.equal(messageFor(d => { d.days.splice(1, 1) }, 'day-missing').text, '3월 28일 일정이 없습니다. days에는 여행 기간의 모든 날이 있어야 합니다.')
})

test('Korean particles follow the last syllable', () => {
  assert.equal(josa('시각', '이', '가'), '시각이')
  assert.equal(josa('날짜', '이', '가'), '날짜가')
  assert.equal(josa('결정 여부(decided)', '이', '가'), '결정 여부(decided)가')
  assert.equal(josa('"08:00"', '으로', '로'), '"08:00"으로')
  assert.equal(josa('"c1-2"', '으로', '로'), '"c1-2"로')
  assert.equal(josa('"Asia/Seoul"', '으로', '로'), '"Asia/Seoul"로', 'ㄹ 받침 뒤에는 로')
  assert.equal(josa('서울', '으로', '로'), '서울로')
  assert.equal(josa('가이드', '이', '가'), '가이드가')
  assert.equal(josa('코드 블록 표시(```), 마지막 쉼표', '을', '를'), '코드 블록 표시(```), 마지막 쉼표를')
})

test('missing fields are summarized by name instead of listed one by one', () => {
  const doc = validDoc()
  for (const b of doc.bookings) delete b.links
  for (const day of doc.days) for (const i of day.items) delete i.links
  const summary = summarizeMissing(validateTrip(doc).issues)
  assert.deepEqual(summary, [{ key: 'links', label: '링크 목록', count: 8 }])
})

test('the repair prompt lists each problem with its JSON location and nothing for missing fields', () => {
  const doc = validDoc()
  doc.days[1].items[2].time = '25:10'
  doc.bookings[0].purchase.url = 'javascript:x'
  delete doc.bookings[1].links
  const result = readTripText(JSON.stringify(doc))
  assert.match(result.repairPrompt, /둘째 날\(3월 28일\) 3번째 일정 '야경 투어'의 시각이 "25:10"입니다.*\(위치: days\[1\]\.items\[2\]\.time\)/)
  assert.match(result.repairPrompt, /\(위치: bookings\[0\]\.purchase\.url\)/)
  assert.doesNotMatch(result.repairPrompt, /links/)
  assert.match(result.repairPrompt, /id는 바꾸지 마/)
  assert.equal(readTripText(JSON.stringify(validDoc())).repairPrompt, '', 'nothing to fix, nothing to copy')
})

test('fatal problems explain the next step and give the AI the right request', () => {
  const cut = readTripText('```json\n{"format": "modu-trip", "version": 1, "trip": {"title": "제')
  assert.equal(cut.fatal.code, 'truncated')
  assert.equal(fatalMessage(cut.fatal).action, 'repair')
  assert.match(cut.repairPrompt, /끊겨서.*처음부터 끝까지/s)
  const html = readTripText('<!doctype html><html><body>교토 여행</body></html>')
  assert.equal(fatalMessage(html.fatal).action, 'convert')
  const newer = readTripText('{"format": "modu-trip", "version": 3}')
  assert.equal(fatalMessage(newer.fatal).action, 'update')
  assert.match(fatalMessage(newer.fatal).detail, /버전 3/)
  assert.match(newer.repairPrompt, /"version": 1/)
})

test('json paths read like the file', () => {
  assert.equal(jsonPath(['days', 1, 'items', 2, 'time']), 'days[1].items[2].time')
  assert.equal(jsonPath([]), '(파일 전체)')
})
