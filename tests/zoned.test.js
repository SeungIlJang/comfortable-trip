import test from 'node:test'
import assert from 'node:assert/strict'
import { zonedToInstant, instantToZoned, isValidTimeZone, offsetMinutes, addDays, daysBetween } from '../src/time/zoned.js'

test('a local time with its zone is one fixed instant', () => {
  assert.equal(new Date(zonedToInstant('2027-03-18', '09:25', 'Asia/Seoul')).toISOString(), '2027-03-18T00:25:00.000Z')
  assert.equal(new Date(zonedToInstant('2027-03-18', '11:15', 'Asia/Tokyo')).toISOString(), '2027-03-18T02:15:00.000Z')
  assert.equal(new Date(zonedToInstant('2027-01-10', null, 'Europe/Paris')).toISOString(), '2027-01-09T23:00:00.000Z')
})

test('daylight saving time: Paris and Los Angeles', () => {
  assert.equal(offsetMinutes(zonedToInstant('2027-03-27', '12:00', 'Europe/Paris'), 'Europe/Paris'), 60)
  assert.equal(offsetMinutes(zonedToInstant('2027-03-29', '12:00', 'Europe/Paris'), 'Europe/Paris'), 120)
  // 02:30 does not exist on 2027-03-28 in Paris: it moves forward
  const gap = zonedToInstant('2027-03-28', '02:30', 'Europe/Paris')
  assert.equal(instantToZoned(gap, 'Europe/Paris').time, '03:30')
  // 01:30 happens twice on 2027-11-07 in Los Angeles: the earlier one
  const twice = zonedToInstant('2027-11-07', '01:30', 'America/Los_Angeles')
  assert.equal(new Date(twice).toISOString(), '2027-11-07T08:30:00.000Z')
})

test('converting back gives the same local date and time', () => {
  for (const [date, time, zone] of [['2027-03-18', '23:59', 'Asia/Tokyo'], ['2027-12-31', '00:00', 'America/New_York'], ['2027-07-01', '12:34', 'Australia/Sydney']]) {
    assert.deepEqual(instantToZoned(zonedToInstant(date, time, zone), zone), { date, time })
  }
})

test('time zone names', () => {
  assert.equal(isValidTimeZone('Asia/Seoul'), true)
  assert.equal(isValidTimeZone('Mars/Base'), false)
  assert.equal(isValidTimeZone(''), false)
  assert.equal(isValidTimeZone(null), false)
})

test('calendar date arithmetic', () => {
  assert.equal(addDays('2027-02-28', 1), '2027-03-01')
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(daysBetween('2026-12-15', '2027-03-18'), 93)
})
