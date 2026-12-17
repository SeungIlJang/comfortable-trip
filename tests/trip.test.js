// 여행 계산: 시기, D-day, 시간대, A안·B안, 살 것, 체크리스트, 정하지 않은 것, 홈의 맨 위 할 일
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readTripText } from '../src/import/index.js'
import { validDoc, clone } from './helpers/fixture.js'
import { validateTrip } from '../src/import/validate.js'
import {
  phaseOf, daysUntilStart, ddayLabel, itemTimezone, itemSpan, activeItems, chosenOption, needsChoice, todayOf, tripBounds
} from '../src/trip/timeline.js'
import { buyList, totals, buyState, nextToBuy } from '../src/trip/buy.js'
import { groupedChecklist, packingLeft, packingMessage, prepDue, isEssential } from '../src/trip/checklist.js'
import { undecidedList } from '../src/trip/decide.js'
import { homeSummary } from '../src/trip/home.js'
import { questionList, openQuestions, questionKey } from '../src/trip/questions.js'
import { nowView } from '../src/trip/now.js'

const jeju = () => readTripText(readFileSync(new URL('../samples/jeju-2026-12.trip.json', import.meta.url), 'utf8')).doc
const paris = (change = () => {}) => {
  const raw = validDoc()
  change(raw)
  return validateTrip(raw).doc
}
const kst = (date, time) => Date.parse(`${date}T${time}:00+09:00`)
const record = (doc, chosenOptions = {}) => ({ doc, state: { chosenOptions } })

test('phase and D-day follow the first item in its own time zone', () => {
  const doc = jeju()
  assert.equal(phaseOf(doc, kst('2026-12-15', '10:00')), 'before')
  assert.equal(daysUntilStart(doc, kst('2026-12-15', '10:00')), 4)
  assert.equal(ddayLabel(daysUntilStart(doc, kst('2026-12-19', '11:00'))), 'D-day')
  assert.equal(phaseOf(doc, kst('2026-12-19', '11:00')), 'before')
  assert.equal(phaseOf(doc, kst('2026-12-19', '12:10')), 'during')
  assert.equal(phaseOf(doc, kst('2026-12-21', '23:59')), 'during')
  assert.equal(phaseOf(doc, kst('2026-12-22', '00:01')), 'after')
})

test('D-day does not depend on where the phone is', () => {
  // 파리 여행: 첫 일정은 인천 08:00(Asia/Seoul). 파리 시각으로 3월 26일 저녁이어도 서울은 27일 새벽이라 출발 당일
  const doc = paris()
  const parisEvening = Date.parse('2027-03-26T23:30:00+01:00') // 서울 3월 27일 07:30
  assert.equal(daysUntilStart(doc, parisEvening), 0)
  assert.equal(tripBounds(doc).start, kst('2027-03-27', '08:00'))
  assert.equal(phaseOf(doc, parisEvening), 'before')
})

test('item time zones: own value, then matching booking end, then destination', () => {
  const doc = paris()
  const [day1, day2] = doc.days
  assert.equal(itemTimezone(doc, day1, day1.items[0]), 'Asia/Seoul')
  assert.equal(itemTimezone(doc, day1, day1.items[2]), 'Europe/Paris')
  // 시간대가 없는 공항 일정도 연결 예약의 출발 시각과 같으면 그 시간대
  const noZone = paris(d => { d.days[0].items[1].timezone = null })
  assert.equal(itemTimezone(noZone, noZone.days[0], noZone.days[0].items[1]), 'Asia/Seoul')
  // timezone 칸이 없는 이전 파일: 같은 날 비행기 출발 전 일정은 출발지 시간대, 도착 뒤 일정은 도착지 시간대
  const old = paris(d => { d.days[0].items.forEach(item => { item.timezone = null }) })
  const [first, flight, hotel] = old.days[0].items
  assert.equal(itemTimezone(old, old.days[0], first), 'Asia/Seoul')
  assert.equal(itemTimezone(old, old.days[0], flight), 'Asia/Seoul')
  assert.equal(itemTimezone(old, old.days[0], hotel), 'Europe/Paris')
  // 자정을 넘는 일정은 다음 날 끝난다
  const night = itemSpan(doc, day2, day2.items[2])
  assert.equal(night.end - night.start, 3 * 3600000)
})

test('day options: before choosing only shared items are active, after choosing the chosen plan', () => {
  const doc = jeju()
  const day = doc.days[1]
  assert.equal(needsChoice(day, {}), true)
  assert.equal(activeItems(day, {}).length, 0)
  assert.equal(chosenOption(day, { '2026-12-20': 'b' }), 'b')
  assert.equal(activeItems(day, { '2026-12-20': 'b' }).length, 11)
  assert.ok(activeItems(day, { '2026-12-20': 'a' }).every(item => item.option === 'a'))
  // 없는 안을 골랐다고 적혀 있으면 안 고른 것으로 본다
  assert.equal(needsChoice(day, { '2026-12-20': 'z' }), true)
  assert.equal(needsChoice(doc.days[0], {}), false)
})

test('today and the current item use the day’s time zone', () => {
  const doc = jeju()
  assert.equal(todayOf(doc, kst('2026-12-20', '09:00')).date, '2026-12-20')
  assert.equal(todayOf(doc, kst('2026-12-18', '09:00')), null)
  const { current, next } = nowView(doc, { '2026-12-20': 'a' }, kst('2026-12-20', '10:30'))
  assert.equal(current.item.id, 'd2-a4')
  assert.equal(next.item.id, 'd2-a5')
})

test('buy list: unbought first by deadline, with overdue and near deadlines marked', () => {
  const doc = paris(d => {
    d.bookings.push({ ...clone(d.bookings[1]), id: 'b3', title: '박물관 입장권', type: 'ticket', decided: true, candidates: [], guideId: null, purchase: { status: 'todo', deadline: '2027-02-20', where: null, url: null } })
    d.bookings.push({ ...clone(d.bookings[1]), id: 'b4', title: '공항버스', type: 'bus', decided: true, candidates: [], guideId: null, purchase: { status: 'unknown', deadline: null, where: null, url: null } })
  })
  const { left, bought } = buyList(doc, kst('2027-02-27', '12:00'))
  assert.deepEqual(left.map(row => row.booking.id), ['b3', 'b2', 'b4'])
  assert.deepEqual(left.map(row => row.state.key), ['overdue', 'soon', 'nodate'])
  assert.equal(left[1].state.daysLeft, 2)
  assert.deepEqual(bought.map(row => row.booking.id), ['b1'])
  assert.equal(buyState({ purchase: { status: 'todo', deadline: '2027-03-01' } }, '2027-03-01').key, 'today')
  assert.equal(buyState({ purchase: { status: 'todo', deadline: '2027-03-10' } }, '2027-03-01').key, 'later')
})

test('after buying one, the next thing to buy follows the buy list order', () => {
  const doc = paris(d => {
    d.bookings.push({ ...clone(d.bookings[1]), id: 'b3', title: '박물관 입장권', type: 'ticket', decided: true, candidates: [], guideId: null, purchase: { status: 'todo', deadline: '2027-02-20', where: null, url: null } })
  })
  const at = kst('2027-02-27', '12:00')
  // 방금 산 것이 아직 목록에 있어도(저장 전) 자기 자신은 건너뛴다
  assert.deepEqual([nextToBuy(doc, at, 'b3').next.booking.id, nextToBuy(doc, at, 'b3').leftCount], ['b2', 1])
  assert.equal(nextToBuy(doc, at, 'b2').next.booking.id, 'b3')
  const allBought = paris(d => { for (const booking of d.bookings) booking.purchase.status = 'done' })
  assert.deepEqual(nextToBuy(allBought, at, 'b1'), { next: null, leftCount: 0 })
})

test('totals per currency multiply per-person prices and keep ranges', () => {
  const sums = totals(paris())
  assert.deepEqual(sums.map(entry => entry.currency), ['KRW', 'EUR'])
  assert.deepEqual(sums[0].bought, { min: 2400000, max: 2400000 })
  assert.deepEqual(sums[1].left, { min: 150, max: 200 })
  const unknown = totals(paris(d => { d.trip.travelers = null }))
  assert.equal(unknown[0].perPersonUnknown, true)
  assert.equal(unknown[0].bought.min, 1200000)
})

test('checklist: unchecked on top, checked below, essentials first in packing', () => {
  const doc = jeju()
  doc.checklist.find(item => item.id === 'c8').done = true
  const packing = groupedChecklist(doc.checklist).find(group => group.group === '준비물')
  assert.equal(packing.left[0].id, 'c9')
  assert.deepEqual(packing.done.map(item => item.id), ['c8'])
  const fresh = jeju()
  const left = packingLeft(fresh)
  assert.deepEqual(left.slice(0, 2).map(item => item.title), ['신분증', '운전면허증'])
  assert.equal(packingMessage(left), '준비물 14개가 남았어요: 신분증, 운전면허증, 등산화 또는 트레킹화 외 11개')
  assert.equal(packingMessage(left.slice(0, 2)), '준비물 2개가 남았어요: 신분증, 운전면허증')
  assert.equal(packingMessage([]), '')
  assert.equal(isEssential('여권 사본'), true)
  assert.equal(isEssential('아이젠'), false)
})

test('a late import shows the remaining packing and tasks right away', () => {
  const doc = jeju()
  // 출발 4일 전: 아직 첫 준비물 알림(3일 전 09:00) 전
  assert.deepEqual(prepDue(doc, kst('2026-12-15', '10:00')).packing, [])
  // 출발 2일 전에 가져옴: 3일 전 알림이 이미 지났으니 바로 보여 준다
  const late = prepDue(doc, kst('2026-12-17', '10:00'))
  assert.equal(late.packing.length, 14)
  assert.equal(late.tasks.length, 7)
  // 다 챙겼으면 준비물은 없다
  doc.checklist.forEach(item => { if (item.group === '준비물') item.done = true })
  assert.equal(prepDue(doc, kst('2026-12-17', '10:00')).packing.length, 0)
  // 날짜 있는 할 일은 그 전날 09:00부터
  const dated = jeju()
  dated.checklist.forEach(item => { item.due = item.group === '출발 전 할 일' ? '2026-12-12' : null })
  dated.checklist[0].due = '2026-12-17'
  assert.equal(prepDue(dated, kst('2026-12-15', '10:00')).tasks.length, 6)
  assert.equal(prepDue(dated, kst('2026-12-16', '09:00')).tasks.length, 7)
  // 여행이 시작되면 보여 주지 않는다
  assert.equal(prepDue(doc, kst('2026-12-19', '13:00')).tasks.length, 0)
})

test('undecided list: candidates and unchosen day plans, minus the other plan', () => {
  const doc = jeju()
  assert.deepEqual(undecidedList(doc).map(entry => `${entry.kind}:${entry.id}`), ['booking:b4', 'item:d1-7', 'booking:b5', 'day:2026-12-20', 'item:d3-3'])
  assert.equal(undecidedList(doc, { '2026-12-20': 'a' }).length, 4)
  doc.bookings[3].decided = true
  doc.days[0].items[6].place = '막내해녀'
  assert.equal(undecidedList(doc, { '2026-12-20': 'a' }).length, 2)
})

test('home top action changes with the phase', () => {
  const doc = jeju()
  assert.equal(homeSummary(record(doc), kst('2026-12-15', '10:00')).top.kind, 'decide')
  const late = homeSummary(record(doc), kst('2026-12-17', '10:00'))
  assert.equal(late.prep.packing.length, 14)
  assert.equal(homeSummary(record(doc), kst('2026-12-20', '07:00')).top.kind, 'choose-today')
  const chosen = homeSummary(record(doc, { '2026-12-20': 'a' }), kst('2026-12-20', '10:30'))
  assert.equal(chosen.top.kind, 'now')
  assert.equal(chosen.top.title, '올레 9코스 트레킹')
  assert.equal(homeSummary(record(doc), kst('2026-12-22', '09:00')).top.kind, 'after')

  // 정할 것이 없고 출발 3일 안이면 남은 준비가 맨 위. 신분증이 남았으면 그것부터
  const ready = jeju()
  ready.bookings.forEach(booking => { booking.decided = true; booking.purchase.status = 'done' })
  ready.days.forEach(day => day.items.forEach(item => { item.place ??= item.candidates[0]?.name ?? null }))
  const prep = homeSummary(record(ready, { '2026-12-20': 'a' }), kst('2026-12-18', '21:00')).top
  assert.equal(prep.kind, 'prep')
  assert.equal(prep.title, '신분증, 운전면허증 챙기기')
  assert.equal(prep.to, '/checklist?show=left')
  ready.checklist.forEach(item => { item.done = true })
  assert.equal(homeSummary(record(ready, { '2026-12-20': 'a' }), kst('2026-12-18', '21:00')).top.kind, 'ready')
})

test('overdue purchases come before everything else before the trip', () => {
  const doc = paris()
  const top = homeSummary(record(doc), kst('2027-03-05', '09:00')).top
  assert.equal(top.kind, 'buy-overdue')
  assert.equal(top.to, '/buy/b2')
})

test('AI questions stay open until a candidate is picked or they are marked done', () => {
  const doc = readTripText(readFileSync(new URL('./fixtures/busan-test-2026-12-16.trip.json', import.meta.url), 'utf8')).doc
  const [dinner, taxi] = questionList(doc)
  assert.deepEqual([dinner.ref, dinner.pick, dinner.open, dinner.to], ['b3', true, true, '/buy/b3'])
  assert.deepEqual([taxi.ref, taxi.pick, taxi.open, taxi.to], ['d2-a3', false, true, '/days/item/d2-a3'])

  // 이미 "정해야 할 것"에 있는 예약에는 질문 글만 붙고, 없는 항목은 줄이 하나 더 생긴다
  const list = undecidedList(doc, {}, openQuestions(doc))
  assert.equal(list.find(entry => entry.id === 'b3').question, dinner.question)
  assert.equal(list.filter(entry => entry.kind === 'question').length, 1)
  assert.equal(list.length, undecidedList(doc).length + 1)

  // 후보를 고르면 답한 것, 후보가 없으면 표시해야 닫힌다
  const booking = doc.bookings.find(entry => entry.id === 'b3')
  booking.provider = booking.candidates[0].name
  booking.decided = true
  assert.deepEqual(openQuestions(doc).map(entry => entry.ref), ['d2-a3'])
  assert.deepEqual(openQuestions(doc, { reviewDone: ['d2-a3'] }), [])
  // 질문의 선택지에서 고른 답도 질문을 닫는다
  assert.deepEqual(taxi.options, ['택시', '버스'])
  const answered = questionList(doc, { reviewAnswers: { 'd2-a3': '택시' } })[1]
  assert.deepEqual([answered.answer, answered.open], ['택시', false])

  // 가리키는 항목이 없는 질문은 질문 글로 구분하고 질문 화면으로 간다
  doc.review.push({ ref: null, question: '여행자 보험을 들었나요?' })
  const loose = openQuestions(doc, { reviewDone: ['d2-a3'] })[0]
  assert.deepEqual([loose.key, loose.to, loose.title], ['q:여행자 보험을 들었나요?', '/questions', null])
  assert.equal(questionKey({ ref: 'b1', question: 'x' }), 'b1')
  assert.equal(homeSummary({ doc, state: { chosenOptions: {}, reviewDone: ['d2-a3'] } }, kst('2026-12-01', '10:00')).undecided.filter(entry => entry.kind === 'question').length, 1)
})

test('예약 종류에 따라 사다·예약하다를 가른다', async () => {
  const { buyWords, buyBadge, purchaseLabels } = await import('../src/trip/labels.js')
  assert.equal(buyWords('train').done, '샀어요')
  assert.equal(buyWords('restaurant').done, '예약했어요')
  assert.equal(buyWords('lodging').act, '예약하기')
  assert.equal(buyWords('other').go, '보러 가기')
  assert.equal(purchaseLabels('car').done, '예약했어요')
  assert.equal(buyBadge({ type: 'restaurant', purchase: { status: 'todo' } }, { key: 'none' }).text, '아직 예약 안 했어요')
  const doc = readTripText(readFileSync(new URL('./fixtures/busan-test-2026-12-16.trip.json', import.meta.url), 'utf8')).doc
  const restaurant = doc.bookings.find(booking => booking.type === 'restaurant')
  restaurant.decided = true
  restaurant.provider = '해운대 돼지국밥'
  for (const booking of doc.bookings) if (booking !== restaurant) booking.purchase.status = 'done'
  const top = homeSummary({ id: 't', doc, state: {} }, Date.parse('2026-12-15T09:00+09:00')).top
  assert.equal(top.title, '첫날 저녁 식당 예약하기')
  assert.equal(top.label, '예약하러 가기')
  assert.match(top.detail, /예약해야 해요$/)
})

test('현장에서 하기로 한 것은 할 일에서 빠지고 돈은 남은 쪽에 남는다', async () => {
  const { purchaseLabels, buyBadge, PURCHASE_ORDER } = await import('../src/trip/labels.js')
  const doc = jeju()
  const before = buyList(doc, '2026-12-01')
  const target = before.left[0].booking
  const leftBefore = JSON.stringify(totals(doc))
  target.purchase.status = 'onsite'
  assert.equal(validateTrip(JSON.parse(JSON.stringify(doc))).doc.bookings.find(b => b.id === target.id).purchase.status, 'onsite')

  const state = buyState(target, '2026-12-01')
  assert.equal(state.key, 'onsite')
  const after = buyList(doc, '2026-12-01')
  assert.equal(after.left.length, before.left.length - 1)
  assert.ok(after.bought.some(row => row.booking.id === target.id))
  assert.equal(JSON.stringify(totals(doc)), leftBefore)

  assert.deepEqual(PURCHASE_ORDER, ['done', 'todo', 'onsite', 'unknown'])
  assert.equal(purchaseLabels('restaurant').onsite, '예약 없이 가요')
  assert.equal(purchaseLabels('ticket').onsite, '현장에서 사요')
  assert.equal(buyBadge({ type: 'restaurant', purchase: {} }, state).text, '예약 없이 가요')
})
