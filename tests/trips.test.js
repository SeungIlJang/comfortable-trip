// 여러 여행: 나누기와 처음 열 여행
import test from 'node:test'
import assert from 'node:assert/strict'
import { tripGroups, defaultTripId } from '../src/trip/trips.js'
import { validDoc } from './helpers/fixture.js'

// validDoc은 2027-03-27 ~ 03-29 파리 여행. 날짜를 옮겨 여러 여행을 만든다
function trip(id, shiftYears) {
  const doc = JSON.parse(JSON.stringify(validDoc()).replaceAll('2027-', `${2027 + shiftYears}-`))
  doc.trip.title = id
  return { id, doc, base: doc, state: {} }
}
const at = text => Date.parse(text)

test('active trips first (during, then nearest), past trips newest first', () => {
  const records = [trip('past-old', -2), trip('next-year', 1), trip('past', -1), trip('soon', 0)]
  const { active, past } = tripGroups(records, at('2027-01-01T00:00:00Z'))
  assert.deepEqual(active.map(row => row.record.id), ['soon', 'next-year'])
  assert.deepEqual(past.map(row => row.record.id), ['past', 'past-old'])
  assert.equal(active[0].phase, 'before')
  const during = tripGroups(records, at('2027-03-28T12:00:00+01:00'))
  assert.equal(during.active[0].record.id, 'soon')
  assert.equal(during.active[0].phase, 'during')
})

test('the trip to open: last one seen, unless it is over and another is coming', () => {
  const records = [trip('past', -1), trip('soon', 0), trip('later', 1)]
  const now = at('2027-01-01T00:00:00Z')
  assert.equal(defaultTripId(records, now, 'later'), 'later')
  assert.equal(defaultTripId(records, now, 'past'), 'soon')
  assert.equal(defaultTripId(records, now, null), 'soon')
  assert.equal(defaultTripId(records, now, 'gone'), 'soon')
  assert.equal(defaultTripId([trip('past', -1), trip('older', -2)], now, 'older'), 'older')
  assert.equal(defaultTripId([trip('past', -1), trip('older', -2)], now, null), 'past')
  assert.equal(defaultTripId([], now, null), null)
})
