import test from 'node:test'
import assert from 'node:assert/strict'
import { extractJson } from '../src/import/extract.js'

const json = '{"format": "modu-trip", "version": 1, "trip": {"title": "제주"}}'

test('plain JSON is read as is', () => {
  const result = extractJson(json)
  assert.equal(result.ok, true)
  assert.equal(result.value.trip.title, '제주')
  assert.deepEqual(result.cleaned, [])
})

test('code block marks and explanation sentences around the JSON are dropped', () => {
  const text = `변환했어요! 아래 JSON을 앱에 붙여 넣으세요.\n\n\`\`\`json\n${json}\n\`\`\`\n\n궁금한 점이 있으면 말씀해 주세요.`
  const result = extractJson(text)
  assert.equal(result.ok, true)
  assert.equal(result.value.format, 'modu-trip')
  assert.ok(result.cleaned.includes('code-block'))
})

test('explanation sentences without a code block are dropped too', () => {
  const result = extractJson(`여기 있어요 {중괄호가 들어간 설명}도 있네요.\n${json}\n끝.`)
  assert.equal(result.ok, true)
  assert.equal(result.value.trip.title, '제주')
  assert.ok(result.cleaned.includes('text-before') && result.cleaned.includes('text-after'))
})

test('trailing commas, comments and raw line breaks inside strings are cleaned', () => {
  const text = `{
    // 형식 이름
    "format": "modu-trip", /* 버전 */ "version": 1,
    "trip": { "title": "첫 줄
둘째 줄", "url": "https://example.com/a//b", },
    "days": [1, 2, ],
  }`
  const result = extractJson(text)
  assert.equal(result.ok, true, JSON.stringify(result.fatal))
  assert.equal(result.value.trip.title, '첫 줄\n둘째 줄')
  assert.equal(result.value.trip.url, 'https://example.com/a//b', '// inside a string is not a comment')
  assert.deepEqual(result.value.days, [1, 2])
  for (const note of ['comment', 'trailing-comma', 'raw-newline']) assert.ok(result.cleaned.includes(note), note)
})

test('a byte order mark and zero-width characters do not break reading', () => {
  assert.equal(extractJson(`\uFEFF\u200B${json}`).ok, true)
})

test('JSON cut off in the middle cannot be imported and says where it stopped', () => {
  const cut = json.slice(0, 50)
  const result = extractJson(cut)
  assert.equal(result.ok, false)
  assert.equal(result.fatal.code, 'truncated')
  assert.ok(result.fatal.tail.length > 0)
  // An answer cut off inside a code block, without the closing fence
  assert.equal(extractJson('```json\n{"format": "modu-trip", "days": [{"date": "2027').fatal.code, 'truncated')
  // Cut inside an unfinished string
  assert.equal(extractJson('{"format": "modu-trip", "trip": {"title": "제').fatal.code, 'truncated')
})

test('text that is not a trip file cannot be imported', () => {
  assert.equal(extractJson('').fatal.code, 'empty')
  assert.equal(extractJson('   \n').fatal.code, 'empty')
  assert.equal(extractJson('그냥 메모입니다').fatal.code, 'no-json')
  assert.equal(extractJson('<!DOCTYPE html><html><body>계획</body></html>').fatal.code, 'html')
  assert.equal(extractJson('[1, 2, 3]').fatal.code, 'no-json')
})

test('broken JSON syntax reports the line and what is near it', () => {
  const result = extractJson('{\n  "format": "modu-trip",\n  "version": 1\n  "trip": {}\n}')
  assert.equal(result.fatal.code, 'syntax')
  assert.equal(result.fatal.line, 4)
  assert.match(result.fatal.near, /trip/)
})

test('when several code blocks are given, the one with the trip file is used', () => {
  const text = '예시:\n```\n{"a": 1}\n```\n진짜:\n```json\n' + json + '\n```'
  assert.equal(extractJson(text).value.format, 'modu-trip')
})
