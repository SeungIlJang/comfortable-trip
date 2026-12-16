// 앱에서 고치기: 새 id, 바뀐 칸, 연결 비우기, 되돌리기, 입력 검사
import test from 'node:test'
import assert from 'node:assert/strict'
import * as edit from '../src/trip/edit.js'
import { validateTrip } from '../src/import/validate.js'
import { planMerge } from '../src/import/merge.js'
import { validDoc } from './helpers/fixture.js'

const clone = value => JSON.parse(JSON.stringify(value))

test('new ids start with u and never collide', () => {
  const doc = validDoc()
  doc.checklist.push({ id: 'u1', group: '준비물', title: 'x', note: null, due: null, done: false })
  assert.equal(edit.newId(doc), 'u2')
  assert.equal(edit.newId(doc, new Set(['u2'])), 'u3')
})

test('changed fields name nested purchase fields', () => {
  const doc = validDoc()
  const before = doc.bookings[1]
  const after = { ...clone(before), provider: '호텔 A', purchase: { ...before.purchase, status: 'done' } }
  assert.deepEqual(edit.changedFields('b2', before, after), ['b2.provider', 'b2.purchase.status'])
})

test('a new guide gets ids that do not collide with its steps', () => {
  const doc = validDoc()
  const id = edit.newId(doc)
  const guide = edit.cleanGuide({ id, title: '새 가이드', steps: [{ title: '하나' }, { title: '' }, { title: '둘' }], links: [] }, doc)
  const ids = [guide.id, ...guide.steps.map(step => step.id)]
  assert.equal(new Set(ids).size, 3)
  assert.equal(guide.steps.length, 2)
})

test('cleaned entries are valid in the format', () => {
  const doc = validDoc()
  edit.putBooking(doc, edit.cleanBooking({
    id: edit.newId(doc), type: 'ticket', title: ' 박물관 ', provider: '', decided: false,
    start: { place: '', date: '2027-03-28', time: '10:00', timezone: 'Europe/Paris' }, end: { place: '', date: '', time: '', timezone: '' },
    purchase: { status: 'todo', deadline: '', where: '', url: '' }, price: { amount: '20', amountMax: '', currency: 'eur', per: 'person' },
    confirmation: '', notes: '', links: [{ title: '', url: 'https://example.com/m' }, { title: '빈 것', url: '' }]
  }))
  edit.putItem(doc, '2027-03-28', edit.cleanItem({ id: edit.newId(doc), time: '09:00', title: '아침', links: [] }))
  edit.putCheck(doc, edit.cleanCheck({ id: edit.newId(doc), group: '준비물', title: '우산' }))
  const result = validateTrip(clone(doc))
  assert.equal(result.fatal, null)
  assert.deepEqual(result.issues.filter(issue => issue.level === 'error'), [])
  const booking = doc.bookings.at(-1)
  assert.equal(booking.title, '박물관')
  assert.deepEqual(booking.price, { amount: 20, amountMax: null, currency: 'EUR', per: 'person' })
  assert.equal(booking.links.length, 1)
})

test('an item goes to its time on the new day; other items keep their order', () => {
  const doc = validDoc()
  const day = doc.days[1]
  const order = day.items.map(item => item.id)
  const item = edit.cleanItem({ id: 'u9', time: '00:01', title: '새벽', links: [] })
  edit.putItem(doc, day.date, item)
  const timedFirst = day.items.findIndex(entry => entry.time)
  assert.equal(day.items[timedFirst].id, 'u9')
  assert.deepEqual(day.items.filter(entry => entry.id !== 'u9').map(entry => entry.id), order)
  // 다른 날로 옮기기
  edit.putItem(doc, doc.days[0].date, { ...item, time: '23:59' })
  assert.ok(!day.items.some(entry => entry.id === 'u9'))
  assert.equal(doc.days[0].items.at(-1).id, 'u9')
})

test('deleting a booking or guide clears links to it, and undo restores them', () => {
  const doc = validDoc()
  const before = clone(doc)
  const removed = edit.dropBooking(doc, 'b1')
  assert.ok(removed.unlinked.length > 0)
  assert.ok(doc.days.flatMap(day => day.items).every(item => item.bookingId !== 'b1'))
  edit.restore(doc, removed)
  assert.deepEqual(doc, before)

  const guide = edit.dropGuide(doc, 'g1')
  assert.ok(doc.bookings.every(booking => booking.guideId !== 'g1'))
  edit.restore(doc, guide)
  assert.deepEqual(doc, before)
})

test('app edits survive a re-import of the old file', () => {
  const base = validDoc()
  const doc = clone(base)
  edit.putCheck(doc, edit.cleanCheck({ id: edit.newId(doc), group: '준비물', title: '우산' }))
  edit.dropBooking(doc, 'b2')
  const plan = planMerge({ id: 't', doc, base, state: {} }, clone(base))
  assert.deepEqual(plan.conflicts, [])
  const merged = plan.apply({}).doc
  assert.ok(merged.checklist.some(check => check.title === '우산'))
  assert.ok(!merged.bookings.some(booking => booking.id === 'b2'))
})

test('form checks explain what is wrong', () => {
  const doc = validDoc()
  const bad = edit.checkBooking({ type: 'flight', title: '', start: { date: '2027-3-1', time: '25:00', timezone: 'X/Y' }, end: {}, purchase: { status: 'todo', url: 'javascript:alert(1)' }, price: { amount: -1, amountMax: null, currency: 'KRW' }, links: [] })
  assert.deepEqual(Object.keys(bad).sort(), ['price.amount', 'purchase.url', 'start.date', 'start.time', 'start.timezone', 'title'])
  assert.deepEqual(edit.checkItem({ title: 'x', '@day': '1999-01-01', endTime: '10:00', links: [] }, doc), { '@day': '날짜를 골라 주세요', endTime: '시작 시각을 먼저 적어 주세요' })
  assert.deepEqual(edit.checkTrip({ title: '여행', travelers: 0 }), { travelers: '인원은 1~99 사이 숫자로 적어 주세요' })
  assert.deepEqual(edit.checkGuide({ title: 'g', steps: [{ title: ' ' }], links: [] }), { steps: '단계를 하나 이상 적어 주세요' })
})
