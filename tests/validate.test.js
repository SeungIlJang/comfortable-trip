// 형식 문서(docs/TRIP_FORMAT.md)의 규칙마다 통과와 실패를 확인한다.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { validateTrip } from '../src/import/validate.js'
import { validDoc, clone } from './helpers/fixture.js'

const check = mutate => {
  const doc = validDoc()
  mutate?.(doc)
  return validateTrip(doc)
}
const find = (result, code, path) => result.issues.find(issue => issue.code === code && (!path || issue.path.join('.') === path))
const assertIssue = (result, level, code, path) => {
  const issue = find(result, code, path)
  assert.ok(issue, `expected ${code} at ${path}; got ${JSON.stringify(result.issues.map(i => `${i.code}@${i.path.join('.')}`))}`)
  assert.equal(issue.level, level, `${code} level`)
  return issue
}

test('a complete, correct file passes with no issues at all', () => {
  const result = check()
  assert.equal(result.fatal, null)
  assert.deepEqual(result.issues, [])
  assert.deepEqual(result.doc.bookings[1].candidates.length, 2)
})

test('the [형식] example in TRIP_FORMAT.md uses only fields the app knows, and none are missing', () => {
  const markdown = readFileSync(new URL('../docs/TRIP_FORMAT.md', import.meta.url), 'utf8')
  const shape = markdown.slice(markdown.indexOf('[형식]\n') + 5, markdown.indexOf('\n[항목별 설명]'))
  const filled = shape.replaceAll('"YYYY-MM-DD"', '"2027-03-18"').replaceAll('"HH:MM"', '"09:00"')
  const result = validateTrip(JSON.parse(filled))
  assert.equal(result.fatal, null)
  const unexpected = result.issues.filter(i => ['unknown-key', 'missing', 'key-renamed'].includes(i.code))
  assert.deepEqual(unexpected.map(i => i.path.join('.')), [])
})

test('format and version: not modu-trip or an unknown version cannot be imported', () => {
  assert.equal(check(d => { d.format = 'other-app' }).fatal.code, 'not-modu-trip')
  assert.equal(validateTrip({ hello: 1 }).fatal.code, 'not-modu-trip')
  assert.equal(check(d => { d.version = 2 }).fatal.code, 'newer-version')
  assert.equal(check(d => { d.version = 0 }).fatal.code, 'unknown-version')
  assert.equal(check(d => { d.version = 'v1' }).fatal.code, 'unknown-version')
  // Fixable: the AI dropped or mistyped them, but the rest is clearly a trip file
  assertIssue(check(d => { delete d.format }), 'error', 'format-missing', 'format')
  assertIssue(check(d => { d.format = 'Modu-Trip' }), 'error', 'format-case', 'format')
  assertIssue(check(d => { delete d.version }), 'error', 'version-missing', 'version')
  assert.equal(assertIssue(check(d => { d.version = '1' }), 'error', 'version-text', 'version').fixed, 1)
})

test('dates must be real calendar dates in YYYY-MM-DD', () => {
  assertIssue(check(d => { d.bookings[0].purchase.deadline = '2027-02-30' }), 'error', 'bad-date', 'bookings.0.purchase.deadline')
  const fixed = check(d => { d.checklist[1].due = '2027.3.20' })
  assert.equal(assertIssue(fixed, 'error', 'date-format', 'checklist.1.due').fixed, '2027-03-20')
  assert.equal(fixed.doc.checklist[1].due, '2027-03-20')
  assert.equal(check(d => { d.checklist[1].due = '2028-02-29' }).issues.length, 0, 'a leap day is a real date')
})

test('times must be HH:MM 24-hour; 25:10 and 24:00 are cleared, 9:05 is padded', () => {
  const late = check(d => { d.days[1].items[2].time = '25:10' })
  assertIssue(late, 'error', 'bad-time', 'days.1.items.2.time')
  assert.equal(late.doc.days[1].items[2].time, null)
  assertIssue(check(d => { d.days[1].items[2].time = '24:00' }), 'error', 'bad-time', 'days.1.items.2.time')
  assertIssue(check(d => { d.bookings[0].start.time = '오전 10시' }), 'error', 'bad-time', 'bookings.0.start.time')
  const padded = check(d => { d.days[0].items[0].time = '8:00' })
  assert.equal(assertIssue(padded, 'error', 'time-format', 'days.0.items.0.time').fixed, '08:00')
  assert.equal(check(d => { d.days[0].items[0].time = null }).issues.length, 0, 'a missing time is allowed')
})

test('time zones must be IANA names; common abbreviations are fixed, unknown names fall back', () => {
  const kst = check(d => { d.bookings[0].start.timezone = 'KST' })
  assert.equal(assertIssue(kst, 'error', 'timezone-alias', 'bookings.0.start.timezone').fixed, 'Asia/Seoul')
  assertIssue(check(d => { d.days[0].items[0].timezone = 'Seoul/Korea' }), 'error', 'bad-timezone', 'days.0.items.0.timezone')
  const destination = check(d => { d.trip.destinations[0].timezone = 'Paris' })
  assert.equal(assertIssue(destination, 'error', 'bad-timezone', 'trip.destinations.0.timezone').fixed, 'Asia/Seoul')
  const home = check(d => { delete d.trip.homeTimezone })
  assert.equal(home.doc.trip.homeTimezone, 'Asia/Seoul')
  assertIssue(home, 'missing', 'missing', 'trip.homeTimezone')
})

test('fixed lists: booking type, purchase status, price per, checklist group', () => {
  assert.equal(assertIssue(check(d => { d.bookings[0].type = 'plane' }), 'error', 'bad-enum', 'bookings.0.type').fixed, 'other')
  assert.equal(assertIssue(check(d => { d.bookings[0].type = 'Flight' }), 'error', 'enum-case', 'bookings.0.type').fixed, 'flight')
  assert.equal(assertIssue(check(d => { d.bookings[0].purchase.status = 'bought' }), 'error', 'bad-enum', 'bookings.0.purchase.status').fixed, 'unknown')
  assertIssue(check(d => { d.bookings[0].price.per = 'each' }), 'error', 'bad-enum', 'bookings.0.price.per')
  assertIssue(check(d => { d.checklist[0].group = '짐' }), 'error', 'bad-enum', 'checklist.0.group')
  for (const type of ['car', 'ferry', 'activity', 'restaurant']) assert.equal(check(d => { d.bookings[0].type = type }).issues.length, 0, type)
})

test('prices: numbers only, three-letter currency codes, ranges in order', () => {
  const text = check(d => { d.bookings[0].price.amount = '1,200,000원' })
  assert.equal(assertIssue(text, 'error', 'not-number', 'bookings.0.price.amount').fixed, 1200000)
  assert.equal(assertIssue(check(d => { d.bookings[0].price.currency = '엔' }), 'error', 'currency-format', 'bookings.0.price.currency').fixed, 'JPY')
  assert.equal(assertIssue(check(d => { d.bookings[0].price.currency = 'krw' }), 'error', 'currency-format', 'bookings.0.price.currency').fixed, 'KRW')
  assertIssue(check(d => { d.bookings[0].price.currency = 'won' }), 'error', 'bad-currency', 'bookings.0.price.currency')
  const reversed = check(d => { d.bookings[1].price = { amount: 200, amountMax: 150, currency: 'EUR', per: 'total' } })
  assertIssue(reversed, 'error', 'range-reversed', 'bookings.1.price.amountMax')
  assert.deepEqual([reversed.doc.bookings[1].price.amount, reversed.doc.bookings[1].price.amountMax], [150, 200])
  assert.equal(check(d => { d.bookings[0].price = null }).issues.length, 0, 'no price at all is allowed')
})

test('links: only http and https addresses', () => {
  for (const bad of ['javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,hi', 'www.example.com']) {
    const result = check(d => { d.bookings[1].links[0].url = bad })
    assertIssue(result, 'error', 'bad-url', 'bookings.1.links.0.url')
    assert.equal(result.doc.bookings[1].links.length, 0, `${bad} is dropped`)
  }
  assertIssue(check(d => { d.bookings[0].purchase.url = 'javascript:void(0)' }), 'error', 'bad-url', 'bookings.0.purchase.url')
  assert.equal(check(d => { d.bookings[0].purchase.url = 'http://example.com' }).issues.length, 0)
})

test('ids: lowercase letters, digits and hyphens, unique in the file', () => {
  const upper = check(d => { d.bookings[0].id = 'B1'; d.days[0].items[0].bookingId = 'B1' })
  assert.equal(assertIssue(upper, 'error', 'id-format', 'bookings.0.id').fixed, 'b1')
  assert.equal(upper.doc.days[0].items[0].bookingId, 'b1', 'references follow the fixed id')
  const duplicate = check(d => { d.checklist[1].id = 'c1' })
  const issue = assertIssue(duplicate, 'error', 'id-duplicate', 'checklist.1.id')
  assert.equal(issue.fixed, 'c1-2')
  assert.deepEqual(issue.firstPath, ['checklist', 0])
  const across = check(d => { d.guides[0].id = 'b1'; d.bookings[1].guideId = 'b1' })
  assertIssue(across, 'error', 'id-duplicate', 'guides.0.id')
  const missing = check(d => { delete d.checklist[0].id })
  assert.ok(assertIssue(missing, 'error', 'id-missing', 'checklist.0.id').fixed)
})

test('references must point to an existing item of the right kind', () => {
  const result = check(d => { d.days[0].items[2].bookingId = 'b9' })
  assertIssue(result, 'error', 'bad-ref', 'days.0.items.2.bookingId')
  assert.equal(result.doc.days[0].items[2].bookingId, null)
  assertIssue(check(d => { d.days[0].items[2].guideId = 'b1' }), 'error', 'bad-ref', 'days.0.items.2.guideId')
  assertIssue(check(d => { d.bookings[1].guideId = 'g7' }), 'error', 'bad-ref', 'bookings.1.guideId')
  assertIssue(check(d => { d.days[0].destinationId = 'rome' }), 'error', 'bad-ref', 'days.0.destinationId')
  assertIssue(check(d => { d.days[1].items[0].option = 'c' }), 'error', 'bad-option', 'days.1.items.0.option')
  assertIssue(check(d => { d.review[0].ref = 'x9' }), 'warning', 'review-ref', 'review.0.ref')
})

test('dates outside the trip are flagged, except purchase deadlines and checklist due dates', () => {
  assertIssue(check(d => { d.bookings[0].start.date = '2027-04-02' }), 'warning', 'out-of-range', 'bookings.0.start.date')
  assertIssue(check(d => { d.guides[0].date = '2027-03-01' }), 'warning', 'out-of-range', 'guides.0.date')
  assert.equal(check(d => { d.bookings[1].purchase.deadline = '2027-01-01'; d.checklist[1].due = '2027-01-15' }).issues.length, 0)
})

test('days: every day of the trip, in date order', () => {
  const missing = check(d => { d.days.splice(1, 1) })
  assertIssue(missing, 'warning', 'day-missing', 'days')
  assert.deepEqual(missing.doc.days.map(day => day.date), ['2027-03-27', '2027-03-28', '2027-03-29'])
  const unordered = check(d => { d.days.reverse() })
  assertIssue(unordered, 'warning', 'days-order', 'days')
  assert.deepEqual(unordered.doc.days.map(day => day.date), ['2027-03-27', '2027-03-28', '2027-03-29'])
  assertIssue(check(d => { d.days[2].date = '2027-03-28' }), 'warning', 'day-duplicate', 'days.2.date')
})

test('items in time order; A and B plans are checked separately; overnight end times are fine', () => {
  assertIssue(check(d => { d.days[0].items[2].time = '07:00' }), 'warning', 'time-order', 'days.0.items.2.time')
  // d2-2 (08:00, plan b) comes after d2-1 (09:00, plan a): not out of order. d2-3 ends at 01:00 after 22:00.
  assert.equal(check().issues.length, 0)
})

test('flight that lands before it takes off is flagged (time zones considered)', () => {
  // 10:30 Seoul → 16:00 Paris is fine (shown by the valid file). 10:30 Seoul → 02:00 Paris the same day is not.
  assertIssue(check(d => { d.bookings[0].end.time = '02:00' }), 'warning', 'end-before-start', 'bookings.0')
})

test('missing optional fields are filled; files made with the earlier format still import', () => {
  const result = check(d => {
    d.days[1].items.splice(1, 1) // a file from before A/B plans has one plan per day
    for (const b of d.bookings) { delete b.decided; delete b.candidates; delete b.links; delete b.guideId }
    for (const day of d.days) { delete day.options; for (const i of day.items) { delete i.timezone; delete i.links; delete i.option } }
  })
  assert.equal(result.fatal, null)
  assert.ok(result.issues.every(issue => issue.level === 'missing'), JSON.stringify(result.issues.filter(i => i.level !== 'missing')))
  assert.equal(result.doc.bookings[0].decided, true)
  assert.deepEqual(result.doc.days[1].options, [])
})

test('required text cannot be empty; field names that differ only by case are fixed', () => {
  assertIssue(check(d => { d.bookings[0].title = '  ' }), 'error', 'required', 'bookings.0.title')
  const renamed = check(d => { d.trip.start_date = d.trip.startDate; delete d.trip.startDate })
  assert.equal(assertIssue(renamed, 'error', 'key-renamed', 'trip.start_date').fixed, 'startDate')
  assert.equal(renamed.doc.trip.startDate, '2027-03-27')
  assertIssue(check(d => { d.bookings[0].seat = '12A' }), 'warning', 'unknown-key', 'bookings.0.seat')
})

test('source longer than 30 characters and card or resident numbers are flagged', () => {
  assertIssue(check(d => { d.bookings[0].source = '가'.repeat(31) }), 'warning', 'source-long', 'bookings.0.source')
  assert.equal(check(d => { d.bookings[0].source = '가'.repeat(30) }).issues.length, 0)
  assertIssue(check(d => { d.bookings[0].notes = '카드 4111 1111 1111 1111로 결제' }), 'warning', 'sensitive', 'bookings.0.notes')
  assertIssue(check(d => { d.notes[0].text = '900101-1234567' }), 'warning', 'sensitive', 'notes.0.text')
  assert.equal(check(d => { d.bookings[0].confirmation = '1234567890123' }).issues.length, 0, 'a booking number is not a card number')
})

test('trip dates missing are taken from the days', () => {
  const result = check(d => { d.trip.startDate = null; d.trip.endDate = null })
  assert.equal(result.doc.trip.startDate, '2027-03-27')
  assert.equal(result.doc.trip.endDate, '2027-03-29')
  assertIssue(result, 'error', 'date-derived', 'trip.startDate')
})

test('wrong types are reported and cleared instead of crashing', () => {
  const result = check(d => { d.bookings[0].purchase = 'done'; d.days[0].items = 'none'; d.checklist[0].done = 'yes'; d.checklist.push(3) })
  assert.equal(result.fatal, null)
  assertIssue(result, 'error', 'not-object', 'bookings.0.purchase')
  assertIssue(result, 'error', 'not-array', 'days.0.items')
  assertIssue(result, 'error', 'not-bool', 'checklist.0.done')
  assertIssue(result, 'error', 'not-object-item', 'checklist.2')
})

test('appState written by the app is kept', () => {
  const result = check(d => { d.appState = { app: 'com.moduseries.comfortabletrip', tripId: 't1', memos: { b1: '창가' }, guideProgress: { g1: ['g1-s1'] }, added: ['c2'], edited: ['b1.title'], reviewDone: ['b2'] } })
  assert.deepEqual(result.issues, [])
  assert.equal(result.doc.appState.memos.b1, '창가')
  assert.deepEqual(result.doc.appState.guideProgress.g1, ['g1-s1'])
})

test('the input object is not changed by validation', () => {
  const doc = validDoc()
  const before = clone(doc)
  validateTrip(doc)
  assert.deepEqual(doc, before)
})
