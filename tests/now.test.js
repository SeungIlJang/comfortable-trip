// 지금 할 일: 시간대가 다른 항공편, 자정 넘김, 시각 미정 일정, A안·B안, 폰 시간대와 무관
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readTripText } from '../src/import/index.js'
import { validateTrip } from '../src/import/validate.js'
import { validDoc } from './helpers/fixture.js'
import { nowView, sequence, guidesFor, durationLabel, clockLabels } from '../src/trip/now.js'

const sample = name => readTripText(readFileSync(new URL(`../samples/${name}`, import.meta.url), 'utf8')).doc
const paris = () => validateTrip(validDoc()).doc
const at = iso => Date.parse(iso)
const ids = rows => rows.map(row => row.item.id)

test('a flight between time zones stays current until the next item, in absolute time', () => {
  const view = nowView(paris(), {}, at('2027-03-27T12:00:00+09:00'))
  assert.equal(view.phase, 'during')
  assert.equal(view.current.item.id, 'd1-2')
  assert.equal(view.here, 'Asia/Seoul')
  assert.equal(view.next.item.id, 'd1-3')
  // 파리 18:00(겨울 시간 UTC+1) = 서울 다음 날 02:00 → 14시간 뒤
  assert.equal(view.toNext, 14 * 3600000)
  assert.equal(view.next.tz, 'Europe/Paris')
})

test('an item that passes midnight is still current after midnight', () => {
  const doc = paris()
  // 3월 28일 새벽에 서머타임 시작(UTC+2). 야경 투어 22:00~01:00
  const late = nowView(doc, {}, at('2027-03-29T00:30:00+02:00'))
  assert.equal(late.current.item.id, 'd2-3')
  assert.equal(late.leftInCurrent, 30 * 60000)
  assert.equal(late.today.date, '2027-03-29')
  const over = nowView(doc, {}, at('2027-03-29T01:10:00+02:00'))
  assert.equal(over.current, null)
  assert.equal(over.next, null)
})

test('before a plan is chosen only shared items are used, after choosing the chosen plan', () => {
  const doc = paris()
  const open = nowView(doc, {}, at('2027-03-28T10:00:00+02:00'))
  assert.equal(open.todayChoice, true)
  assert.equal(open.current, null)
  assert.equal(open.next.item.id, 'd2-3')
  const chosen = nowView(doc, { '2027-03-28': 'a' }, at('2027-03-28T10:00:00+02:00'))
  assert.equal(chosen.todayChoice, false)
  assert.equal(chosen.current.item.id, 'd2-1')
  assert.deepEqual(ids(sequence(doc, { '2027-03-28': 'b' }).filter(row => row.day.date === '2027-03-28')), ['d2-2', 'd2-3'])
})

test('the result depends only on the instant; the phone time zone is display only', () => {
  const doc = paris()
  const instant = at('2027-03-28T10:00:00+02:00')
  assert.deepEqual(nowView(doc, { '2027-03-28': 'a' }, instant).current.item.id, 'd2-1')
  const fromSeoul = clockLabels(instant, 'Europe/Paris', 'Asia/Seoul')
  assert.deepEqual(fromSeoul.place, { date: '2027-03-28', time: '10:00' })
  assert.deepEqual(fromSeoul.phone, { date: '2027-03-28', time: '17:00' })
  assert.equal(clockLabels(instant, 'Europe/Paris', 'Europe/Paris').phone, null)
  // 시간대 이름은 달라도 시각이 같으면(서울·도쿄) 폰 시각은 따로 보이지 않는다
  assert.equal(clockLabels(instant, 'Asia/Tokyo', 'Asia/Seoul').phone, null)
})

test('untimed items after the current one are listed in order until the next timed item', () => {
  const doc = sample('japan-2027-03.trip.json')
  const view = nowView(doc, {}, at('2027-03-18T12:00:00+09:00'))
  assert.equal(view.current.item.id, 'd1-3')
  assert.deepEqual(ids(view.between), ['d1-4', 'd1-5', 'd1-6'])
  assert.equal(view.next.item.time, '15:00')
  assert.deepEqual(guidesFor(doc, view.between[0].item).map(guide => guide.id), ['g3'])
  // 공항으로 가는 마지막 날: 14:00 뒤 시각 미정 일정 세 개, 그다음 19:45 출발
  const lastDay = nowView(doc, {}, at('2027-03-21T15:00:00+09:00'))
  assert.deepEqual(ids(lastDay.between), ['d4-5', 'd4-6', 'd4-7'])
  assert.equal(lastDay.next.item.time, '19:45')
})

test('before the trip the next item is the first one; nights between days have no current item', () => {
  const doc = sample('jeju-2026-12.trip.json')
  const before = nowView(doc, {}, at('2026-12-18T20:00:00+09:00'))
  assert.equal(before.phase, 'before')
  assert.equal(before.current, null)
  assert.equal(before.next.item.id, 'd1-1')
  assert.equal(durationLabel(before.toNext), '16시간 10분')
  const evening = nowView(doc, { '2026-12-20': 'a' }, at('2026-12-19T23:00:00+09:00'))
  assert.equal(evening.current.item.id, 'd1-8')
  const night = nowView(doc, { '2026-12-20': 'a' }, at('2026-12-20T02:00:00+09:00'))
  assert.equal(night.current, null)
  assert.equal(night.finished, null)
  assert.equal(night.next.item.id, 'd2-a1')
  assert.deepEqual(night.between, [])
})

test('an item whose end has passed shows as just finished until the next one', () => {
  const doc = sample('jeju-2026-12.trip.json')
  const view = nowView(doc, {}, at('2026-12-19T17:25:00+09:00'))
  assert.equal(view.current, null)
  assert.equal(view.finished.item.id, 'd1-5')
  assert.equal(view.next.item.id, 'd1-6')
})

test('duration labels', () => {
  assert.equal(durationLabel(20000), '1분')
  assert.equal(durationLabel(0), '곧')
  assert.equal(durationLabel(95 * 60000), '1시간 35분')
  assert.equal(durationLabel(2 * 3600000), '2시간')
  assert.equal(durationLabel((2 * 1440 + 180) * 60000), '2일 3시간')
})

test('guide progress resumes at the first step not done', async () => {
  const { guideProgress } = await import('../src/trip/guide.js')
  const guide = { steps: [{ id: 's1' }, { id: 's2' }, { id: 's3' }] }
  assert.deepEqual([guideProgress(guide, []).resumeAt, guideProgress(guide, []).count], [0, 0])
  assert.equal(guideProgress(guide, ['s1']).resumeAt, 1)
  assert.equal(guideProgress(guide, ['s1', 's3']).resumeAt, 1)
  const all = guideProgress(guide, ['s1', 's2', 's3', 'gone'])
  assert.equal(all.complete, true)
  assert.equal(all.count, 3)
})
