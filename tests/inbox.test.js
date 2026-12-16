// 다른 앱의 "열기"·"공유"로 받은 것을 가져오기로 넘기는 규칙
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { receivedDraft, isReceivedFileUrl, isInboxCopy, fileNameFromUrl } from '../src/import/inbox.js'
import { readTripText, MAX_FILE_BYTES } from '../src/import/index.js'

test('nothing received means nothing to open', () => {
  assert.equal(receivedDraft(null), null)
  assert.equal(receivedDraft({}), null)
})

test('a received file keeps its name and reads like a picked file', () => {
  const text = readFileSync(new URL('../samples/japan-2027-03.trip.json', import.meta.url), 'utf8')
  const received = receivedDraft({ text, name: ' trip.json ' })
  assert.deepEqual({ origin: received.origin, name: received.name }, { origin: 'file', name: 'trip.json' })
  assert.equal(readTripText(received.text).fatal, null)
})

test('shared text with no name is shown as shared text', () => {
  const received = receivedDraft({ text: '```json\n{"format":"modu-trip"}\n```' })
  assert.equal(received.origin, 'share')
  assert.equal(received.name, null)
})

test('errors from the device become messages, never a draft', () => {
  for (const error of ['too-large', 'empty', 'unreadable', 'something-new']) {
    const received = receivedDraft({ error })
    assert.equal(typeof received.error, 'string')
    assert.equal(received.text, undefined)
  }
  assert.match(receivedDraft({ text: '  \n ' }).error, /비어/)
  assert.match(receivedDraft({ text: 'x'.repeat(MAX_FILE_BYTES + 1) }).error, /너무 커요/)
})

test('only files on the device are read from iOS open-in links', () => {
  assert.ok(isReceivedFileUrl('file:///private/var/mobile/Containers/Data/Application/A/Documents/Inbox/trip.json'))
  assert.ok(!isReceivedFileUrl('https://example.com/trip.json'))
  assert.ok(!isReceivedFileUrl('javascript:alert(1)'))
  assert.ok(!isReceivedFileUrl(undefined))
})

test('only the Inbox copy iOS made is deleted after reading', () => {
  assert.ok(isInboxCopy('file:///var/mobile/Containers/Data/Application/A/Documents/Inbox/trip-1.json'))
  assert.ok(!isInboxCopy('file:///var/mobile/Containers/Data/Application/A/Documents/trip.json'))
  assert.ok(!isInboxCopy('https://example.com/Documents/Inbox/trip.json'))
})

test('the file name comes from the link', () => {
  assert.equal(fileNameFromUrl('file:///a/Documents/Inbox/%EC%A0%9C%EC%A3%BC%20trip.json'), '제주 trip.json')
  assert.equal(fileNameFromUrl('not a url'), null)
})
