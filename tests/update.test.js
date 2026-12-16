// 업데이트 안내 문구: 첫 화면에 무엇을 보여 줄지
import test from 'node:test'
import assert from 'node:assert/strict'
import { updateDecision, updateMessage, updateVersions, updateNote } from '../src/update/decision.js'

test('the banner only speaks while downloading or applying', () => {
  for (const status of ['idle', 'checking', 'current', 'ready', 'blocked', 'failed']) {
    assert.equal(updateMessage({ status, percent: 50 }), '')
  }
  assert.equal(updateMessage({ status: 'downloading', percent: 41.6 }), '새 버전을 받는 중이에요 42%')
  assert.equal(updateMessage({ status: 'downloading', percent: null }), '새 버전을 받는 중이에요')
  assert.equal(updateMessage({ status: 'downloading', percent: 140 }), '새 버전을 받는 중이에요')
  assert.equal(updateMessage({ status: 'applying' }), '업데이트 중이에요')
})

test('the banner shows which version replaces which', () => {
  assert.equal(updateVersions({ version: '0c052c86cf5e267f', next: '77423f91fc2b7d14' }), '버전 0c052c86 → 77423f91')
  assert.equal(updateVersions({ version: null, next: '77423f91fc2b7d14' }), '새 버전 77423f91')
  assert.equal(updateVersions({ version: '0c052c86cf5e267f', next: null }), '')
})

test('a bundle for another app shell is not taken, and settings says why', () => {
  const own = { version: 'a', nativeApi: 1 }
  const latest = { version: 'b', nativeApi: 2, url: 'https://example.com/b.zip', checksum: 'x' }
  assert.deepEqual(updateDecision(own, latest), { update: false, reason: 'native-mismatch' })
  assert.match(updateNote({ status: 'blocked', error: 'native-mismatch' }), /스토어/)
  assert.deepEqual(updateDecision({ version: 'a', nativeApi: 2 }, latest), { update: true, reason: 'newer' })
})
