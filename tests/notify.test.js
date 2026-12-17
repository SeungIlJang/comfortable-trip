// 알림 계산: 날짜별 결과, 다 챙기면 없음, 출발일 재확인, 할 일, 구매 기한, 매일 아침, A안·B안, 설정, 지난 것, 개수 제한, 바뀐 내용 반영
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readTripText } from '../src/import/index.js'
import { validateTrip } from '../src/import/validate.js'
import { validDoc } from './helpers/fixture.js'
import { planNotifications, mergeNotify, notificationId, prepTimes, DEFAULT_NOTIFY } from '../src/notify/plan.js'

const jeju = () => readTripText(readFileSync(new URL('../samples/jeju-2026-12.trip.json', import.meta.url), 'utf8')).doc
const paris = change => { const raw = validDoc(); change?.(raw); return validateTrip(raw).doc }
const record = (doc, chosenOptions = {}, id = 't1') => ({ id, doc, state: { chosenOptions } })
const kst = iso => Date.parse(`${iso}+09:00`)
const local = (ms, tz = 'Asia/Seoul') => new Intl.DateTimeFormat('sv-SE', { timeZone: tz, dateStyle: 'short', timeStyle: 'short' }).format(ms)
const brief = list => list.map(entry => `${entry.kind} ${local(entry.at)}`)
// 출발 전 알림을 보는 테스트는 여행 중 알림(예약·체크아웃·안 정한 것)을 끄고 본다
const BEFORE_ONLY = { bookings: { on: false }, checkout: { on: false }, undecided: { on: false } }
const plan = (records, now, notify = {}) => planNotifications(records, { ...BEFORE_ONLY, ...notify }, now)
const planAll = (records, now, notify = {}) => planNotifications(records, notify, now)

test('Jeju trip planned a week ahead: packing, departure and daily notifications at the right times', () => {
  const list = plan([record(jeju())], kst('2026-12-12T12:00'))
  assert.deepEqual(brief(list), [
    'packing 2026-12-16 09:00',
    'packing 2026-12-18 20:00',
    'departure 2026-12-19 07:00',
    // 12월 20일은 안을 아직 안 골랐다: B안 첫 일정 06:30의 60분 전
    'daily 2026-12-20 05:30',
    // 12월 21일 첫 일정 08:00의 60분 전
    'daily 2026-12-21 07:00'
  ])
  const [first, second, departure, choose] = list
  assert.equal(first.body.split('\n')[0], '준비물 14개가 남았어요: 신분증, 운전면허증, 등산화 또는 트레킹화 외 11개')
  assert.match(first.body, /출발 전 할 일 7개가 남았어요: 1일차 숙소 결정, 2일차 숙소 결정, 첫날 저녁 식당 결정 외 4개/)
  assert.equal(first.route, '/checklist?show=left')
  assert.equal(second.title, '내일 출발해요')
  assert.equal(departure.title, '오늘 출발해요 · 신분증, 운전면허증 챙기셨나요?')
  assert.match(departure.body, /^아직 안 챙긴 것: 신분증, 운전면허증, 등산화 또는 트레킹화 외 11개\n첫 일정 12:10 서울 출발$/)
  assert.equal(choose.title, '오늘 계획을 골라 주세요')
  assert.equal(choose.route, '/days?date=2026-12-20')
})

test('everything packed and done: no packing notification, departure points to the first item', () => {
  const doc = jeju()
  doc.checklist.forEach(item => { item.done = true })
  const list = plan([record(doc, { '2026-12-20': 'a' })], kst('2026-12-12T12:00'))
  assert.deepEqual(list.map(entry => entry.kind), ['departure', 'daily', 'daily'])
  assert.equal(list[0].title, '오늘 출발해요')
  assert.equal(list[0].body, '첫 일정 12:10 서울 출발')
  assert.equal(list[0].route, '/now')
  // A안을 골랐으면 A안 첫 일정(07:30)의 60분 전, 내용은 그 일정
  assert.equal(local(list[1].at), '2026-12-20 06:30')
  assert.equal(list[1].body, '첫 일정 07:30 기상 및 아침 식사')
})

test('only tasks left: the packing-time notification carries the tasks only', () => {
  const doc = jeju()
  doc.checklist.forEach(item => { if (item.group === '준비물') item.done = true })
  const list = plan([record(doc)], kst('2026-12-12T12:00'))
  const packing = list.filter(entry => entry.kind === 'packing')
  assert.equal(packing.length, 2)
  assert.match(packing[0].body, /^출발 전 할 일 7개가 남았어요/)
  assert.doesNotMatch(packing[0].body, /준비물/)
})

test('a dated task is notified the day before its due date; done tasks are not', () => {
  const doc = paris(d => { d.checklist[1].done = false })
  const tasks = plan([record(doc)], kst('2027-03-01T00:00')).filter(entry => entry.kind === 'tasks')
  assert.equal(tasks.length, 1)
  assert.equal(local(tasks[0].at), '2027-03-19 09:00')
  assert.equal(tasks[0].title, '내일까지 할 일')
  assert.equal(tasks[0].body, '환전')
  const done = plan([record(paris())], kst('2027-03-01T00:00'))
  assert.equal(done.filter(entry => entry.kind === 'tasks').length, 0)
})

test('purchase deadlines: 7 days and 1 day before at 09:00 home time, only while unbought', () => {
  const list = plan([record(paris())], kst('2027-02-01T00:00')).filter(entry => entry.kind === 'buy')
  assert.deepEqual(list.map(entry => local(entry.at)), ['2027-02-22 09:00', '2027-02-28 09:00'])
  assert.equal(list[0].body, '1일차 숙소: 3월 1일(월)까지 · 7일 남음')
  assert.equal(list[0].route, '/buy/b2')
  const bought = paris(d => { d.bookings[1].purchase.status = 'done' })
  assert.equal(plan([record(bought)], kst('2027-02-01T00:00')).filter(entry => entry.kind === 'buy').length, 0)
})

test('times follow each place: departure in Seoul time, daily mornings in Paris time', () => {
  const list = plan([record(paris(), { '2027-03-28': 'a' })], kst('2027-03-20T00:00'))
  const departure = list.find(entry => entry.kind === 'departure')
  // 첫 일정 인천 08:00(서울)의 90분 전
  assert.equal(local(departure.at), '2027-03-27 06:30')
  const daily = list.filter(entry => entry.kind === 'daily')
  // 3월 28일(서머타임 시작일) 첫 일정 09:00 → 08:00 파리 = 15:00 서울. 3월 29일은 일정이 없어 알림 없음
  assert.equal(daily.length, 1)
  assert.equal(local(daily[0].at, 'Europe/Paris'), '2027-03-28 08:00')
  assert.equal(local(daily[0].at), '2027-03-28 15:00')
})

test('past times are skipped (late import) and finished trips get nothing', () => {
  // 출발 2일 전에 가져옴: 3일 전 알림은 지나서 없고 전날 알림부터
  const late = plan([record(jeju())], kst('2026-12-17T10:00'))
  assert.equal(late[0].kind, 'packing')
  assert.equal(local(late[0].at), '2026-12-18 20:00')
  assert.equal(plan([record(jeju())], kst('2026-12-22T09:00')).length, 0)
})

test('settings turn kinds or single times off and change times', () => {
  const now = kst('2026-12-12T12:00')
  const off = plan([record(jeju())], now, { packing: { on: false }, tasks: { on: false }, daily: { on: false } })
  assert.deepEqual(off.map(entry => entry.kind), ['departure'])
  const moved = plan([record(jeju())], now, { packing: { slots: [{ on: false }, { time: '21:30', daysBefore: 2 }] }, departure: { time: '06:00' } })
  assert.deepEqual(brief(moved).slice(0, 2), ['packing 2026-12-17 21:30', 'departure 2026-12-19 06:00'])
  // 홈의 "남은 준비"도 같은 시각을 쓴다: 켜 둔 것 중 가장 이른 것
  assert.deepEqual(prepTimes({ packing: { slots: [{ on: false }, { time: '21:30', daysBefore: 2 }] } }).first, { daysBefore: 2, time: '21:30', on: true })
  // 잘못된 값은 기본값으로
  const merged = mergeNotify({ daily: { time: '25:00', leadMinutes: -5, on: 'yes' }, enabled: true })
  assert.equal(merged.daily.time, DEFAULT_NOTIFY.daily.time)
  assert.equal(merged.daily.leadMinutes, 60)
  assert.equal(merged.daily.on, true)
  assert.equal(merged.enabled, true)
})

test('ids are stable for the same content and unique; the list is capped at the nearest 60', () => {
  const now = kst('2026-12-12T12:00')
  const a = plan([record(jeju())], now)
  const b = plan([record(jeju())], now)
  assert.deepEqual(a.map(entry => entry.id), b.map(entry => entry.id))
  assert.equal(new Set(a.map(entry => entry.id)).size, a.length)
  assert.ok(a.every(entry => Number.isInteger(entry.id) && entry.id > 0 && entry.id <= 0x7fffffff))
  assert.notEqual(notificationId('t1|packing|0'), notificationId('t2|packing|0'))
  // 여러 여행: 제목에 여행 이름을 붙이고, 가까운 순 60개까지
  const many = Array.from({ length: 15 }, (_, index) => record(jeju(), {}, `trip${index}`))
  const capped = planNotifications(many, {}, now)
  assert.equal(capped.length, 60)
  assert.ok(capped.every((entry, index) => index === 0 || capped[index - 1].at <= entry.at))
  assert.match(capped[0].title, /^제주도 2박 3일 여행 · /)
})

test('content changes are reflected: checking items updates the message, buying removes the reminder', () => {
  const doc = jeju()
  const now = kst('2026-12-12T12:00')
  doc.checklist.find(item => item.title === '신분증').done = true
  doc.checklist.find(item => item.title === '아이젠').done = true
  const [packing] = plan([record(doc)], now)
  assert.equal(packing.body.split('\n')[0], '준비물 12개가 남았어요: 운전면허증, 등산화 또는 트레킹화, 등산스틱 외 9개')
  const departure = plan([record(doc)], now).find(entry => entry.kind === 'departure')
  assert.equal(departure.title, '오늘 출발해요 · 운전면허증 챙기셨나요?')
})

const busan = () => readTripText(readFileSync(new URL('./fixtures/busan-test-2026-12-16.trip.json', import.meta.url), 'utf8')).doc
const during = list => list.filter(entry => ['bookings', 'checkout', 'undecided', 'items', 'evening'].includes(entry.kind))

test('during the trip: bookings before they start, checkout, and undecided places', () => {
  const now = kst('2026-12-10T00:00')
  const list = during(planAll([record(busan())], now))
  assert.deepEqual(brief(list), [
    'bookings 2026-12-16 13:00', // KTX 14:00, 열차는 60분 전
    'undecided 2026-12-16 16:40', // 저녁 식당 18:40, 아직 안 정함: 2시간 전
    'bookings 2026-12-16 18:10', // 식당은 30분 전
    'checkout 2026-12-17 10:00', // 체크아웃 11:00의 60분 전
    'bookings 2026-12-17 15:00' // 귀경 KTX 16:00
  ])
  const [ktx, dinnerUndecided, dinner, checkout] = list
  assert.equal(ktx.title, '14:00 서울역 → 부산역 KTX · 1시간 전')
  assert.equal(ktx.body, '아직 샀다고 표시하지 않았어요\n타는 곳: 서울역')
  assert.equal(ktx.route, '/buy/b1')
  assert.match(dinnerUndecided.body, /후보: 해운대 암소갈비, 해운대 돼지국밥/)
  assert.match(dinner.body, /^아직 어디로 할지 안 정했어요/)
  assert.equal(checkout.title, '11:00 체크아웃')
  assert.equal(checkout.body, '해운대 바다뷰 호텔\n짐을 챙겨 주세요')

  // 렌터카는 반납 60분 전 (제주: 12월 21일 18:00 반납)
  const car = planAll([record(jeju())], now).find(entry => entry.key.endsWith('return|b3'))
  assert.equal(local(car.at), '2026-12-21 17:00')
  assert.equal(car.title, '18:00 렌터카 반납')
  assert.equal(car.body, '반납 장소: 제주공항 근처\n연료와 두고 내린 물건을 확인해 주세요')
  assert.equal(car.route, '/buy/b3')

  // A안을 고르면 A안에서만 쓰는 해변열차도 알린다
  const a = during(planAll([record(busan(), { '2026-12-17': 'a' })], now))
  assert.ok(a.some(entry => entry.key.endsWith('booking|b4') && local(entry.at) === '2026-12-17 09:00'))
  const b = during(planAll([record(busan(), { '2026-12-17': 'b' })], now))
  assert.ok(!b.some(entry => entry.key.endsWith('booking|b4')))
})

test('during the trip: buying, confirmation and deciding change the messages', () => {
  const doc = busan()
  const ktx = doc.bookings.find(entry => entry.id === 'b1')
  ktx.purchase.status = 'done'
  ktx.confirmation = 'A12'
  const dinner = doc.bookings.find(entry => entry.id === 'b3')
  dinner.provider = '해운대 돼지국밥'
  dinner.decided = true
  const list = during(planAll([record(doc)], kst('2026-12-10T00:00')))
  assert.equal(list.find(entry => entry.key.endsWith('booking|b1')).body, '타는 곳: 서울역\n예약번호 A12')
  assert.ok(!list.some(entry => entry.kind === 'undecided'))
  assert.match(list.find(entry => entry.key.endsWith('booking|b3')).body, /^아직 예약했다고 표시하지 않았어요/)
})

test('optional trip notifications: every item and the evening preview, off by default and dropped first at the cap', () => {
  const now = kst('2026-12-10T00:00')
  assert.ok(!planAll([record(busan())], now).some(entry => entry.kind === 'items' || entry.kind === 'evening'))
  const on = planAll([record(busan())], now, { items: { on: true, leadMinutes: 10 }, evening: { on: true } })
  const evening = on.filter(entry => entry.kind === 'evening')
  assert.deepEqual(brief(evening), ['evening 2026-12-16 21:00'])
  assert.match(evening[0].body, /계획을 골라 주세요/)
  const items = on.filter(entry => entry.kind === 'items')
  // 예약이 연결된 일정과 고르지 않은 안의 일정은 빼고, 10분 전
  assert.ok(items.length > 0 && items.every(entry => !/d2-[ab]/.test(entry.key)))
  assert.ok(items.some(entry => entry.key.endsWith('item|d1-3') && local(entry.at) === '2026-12-16 16:40'))
  // 개수 제한: 넘치면 일반 일정이 먼저 빠진다
  // (기본 알림 14개 + 일반 일정 10개를 14개로 자르면 기본 알림이 모두 남는다)
  const capped = planNotifications([record(busan())], { items: { on: true } }, now, { limit: 14 })
  assert.equal(capped.length, 14)
  assert.ok(capped.some(entry => entry.key.endsWith('booking|b5')))
  assert.ok(!capped.some(entry => entry.kind === 'items'))
  assert.ok(capped.every((entry, index) => index === 0 || capped[index - 1].at <= entry.at))
  // 설정 값 검사
  const merged = mergeNotify({ bookings: { flightMinutes: 240, moveMinutes: 999 }, evening: { time: '22:30' } })
  assert.equal(merged.bookings.flightMinutes, 240)
  assert.equal(merged.bookings.moveMinutes, 60)
  assert.equal(merged.evening.time, '22:30')
})

test('현장에서 하기로 한 예약은 기한 알림이 없고, 시작 알림에 "표시하지 않았어요"가 붙지 않는다', () => {
  const make = status => {
    const doc = validDoc()
    for (const booking of doc.bookings) { booking.purchase.status = status; booking.purchase.deadline = '2026-12-10' }
    return planNotifications([{ id: 't1', doc }], DEFAULT_NOTIFY, new Date('2026-11-20T00:00:00Z'))
  }
  const todo = make('todo'), onsite = make('onsite')
  assert.ok(todo.some(n => n.kind === 'buy'))
  assert.equal(onsite.filter(n => n.kind === 'buy').length, 0)
  assert.ok(!onsite.some(n => /표시하지 않았어요/.test(n.body)))
})
