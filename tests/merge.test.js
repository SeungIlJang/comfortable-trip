// 내보내기 → 다시 가져오기, 3방향 합치기
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readTripText } from '../src/import/index.js'
import { exportDoc, exportText, exportFileName } from '../src/import/export.js'
import { planMerge, mergeState, mergeOrder, findMatches, entryLabel, fieldLabel, valueLabel } from '../src/import/merge.js'
import { validDoc } from './helpers/fixture.js'

const clone = value => JSON.parse(JSON.stringify(value))
const sample = readTripText(readFileSync(new URL('../samples/jeju-2026-12.trip.json', import.meta.url), 'utf8')).doc

function record(doc = sample) {
  const { appState, ...plain } = clone(doc)
  return {
    id: 't1',
    doc: clone(plain),
    base: clone(plain),
    state: { memos: {}, guideProgress: {}, added: [], edited: [], reviewDone: [], chosenOptions: {}, importedAt: 0, updatedAt: 0 }
  }
}

const items = doc => doc.days.flatMap(day => day.items)

test('export keeps the format order and app state, and reads back the same', () => {
  const r = record()
  r.doc.bookings[0].purchase.status = 'done'
  r.state.memos[r.doc.bookings[0].id] = '창가 자리'
  const firstGuide = r.doc.guides[0]
  if (firstGuide) r.state.guideProgress[firstGuide.id] = [firstGuide.steps[0].id]
  const out = exportDoc(r, Date.UTC(2026, 11, 16))
  assert.deepEqual(Object.keys(out), ['format', 'version', 'trip', 'bookings', 'days', 'guides', 'checklist', 'notes', 'review', 'appState'])
  assert.equal(out.appState.app, 'com.moduseries.comfortabletrip')
  assert.equal(out.appState.tripId, 't1')
  assert.equal(out.appState.exportedAt, '2026-12-16T00:00:00.000Z')

  const back = readTripText(exportText(r))
  assert.equal(back.fatal, null)
  assert.deepEqual(back.issues.filter(issue => issue.level !== 'info'), [])
  const { appState, ...doc } = back.doc
  assert.deepEqual(doc, r.doc)
  assert.equal(appState.tripId, 't1')
  assert.deepEqual(appState.memos, r.state.memos)
  assert.deepEqual(appState.guideProgress, r.state.guideProgress)
})

test('file name is safe', () => {
  const r = record()
  r.doc.trip.title = '제주 / 가족: 여행?'
  assert.equal(exportFileName(r), `제주-가족-여행-${r.doc.trip.startDate}.trip.json`)
})

test('re-importing your own export changes nothing', () => {
  const r = record()
  r.doc.bookings[0].confirmation = 'XYZ999'
  r.state.edited.push(`${r.doc.bookings[0].id}.confirmation`)
  const incoming = readTripText(exportText(r)).doc
  const plan = planMerge(r, incoming)
  // 앱이 바꾼 칸은 파일에도 같은 값이므로 차이가 없다
  assert.deepEqual(plan.conflicts, [])
  assert.equal(plan.counts.added + plan.counts.removed + plan.counts.changed, 0)
  const { doc } = plan.apply({})
  assert.deepEqual(doc, r.doc)
})

test('file change is taken, app change is kept, both changed asks', () => {
  const r = record(validDoc())
  r.doc.bookings[0].confirmation = 'APP111' // 앱에서만
  r.doc.bookings[1].notes = '앱 메모' // 둘 다 다르게
  const incoming = clone(r.base)
  incoming.bookings[0].provider = '새 항공사' // 파일에서만
  incoming.bookings[1].notes = '파일 메모'
  const plan = planMerge(r, incoming)
  const changed = plan.entries.filter(entry => entry.type === 'changed')
  assert.deepEqual(changed.map(entry => [entry.key, entry.field]), [['booking:b1', 'provider']])
  const kept = plan.entries.filter(entry => entry.type === 'kept')
  assert.deepEqual(kept.map(entry => [entry.key, entry.field]), [['booking:b1', 'confirmation']])
  assert.equal(plan.conflicts.length, 1)
  assert.deepEqual([plan.conflicts[0].key, plan.conflicts[0].field, plan.conflicts[0].ours, plan.conflicts[0].theirs], ['booking:b2', 'notes', '앱 메모', '파일 메모'])

  assert.throws(() => plan.apply({}))
  const mine = plan.apply({ [plan.conflicts[0].id]: 'ours' }).doc
  assert.equal(mine.bookings[0].provider, '새 항공사')
  assert.equal(mine.bookings[0].confirmation, 'APP111')
  assert.equal(mine.bookings[1].notes, '앱 메모')
  const theirs = plan.apply({ [plan.conflicts[0].id]: 'theirs' }).doc
  assert.equal(theirs.bookings[1].notes, '파일 메모')
})

test('purchase status is compared on its own', () => {
  const r = record(validDoc())
  r.doc.bookings[1].purchase.status = 'done' // 앱에서 샀음
  const incoming = clone(r.base)
  incoming.bookings[1].purchase.deadline = '2027-02-20' // 파일은 기한만 바꿈
  const plan = planMerge(r, incoming)
  assert.deepEqual(plan.conflicts, [])
  const { doc } = plan.apply({})
  assert.equal(doc.bookings[1].purchase.status, 'done')
  assert.equal(doc.bookings[1].purchase.deadline, '2027-02-20')
})

test('added and removed in the file', () => {
  const r = record(validDoc())
  const incoming = clone(r.base)
  incoming.checklist.push({ id: 'c-new', group: 'packing', title: '우산', note: null, due: null, done: false })
  const removed = incoming.checklist.shift()
  const plan = planMerge(r, incoming)
  assert.ok(plan.entries.some(entry => entry.type === 'added' && entry.key === 'check:c-new'))
  assert.ok(plan.entries.some(entry => entry.type === 'removed' && entry.key === `check:${removed.id}`))
  const { doc } = plan.apply({})
  assert.ok(doc.checklist.some(check => check.id === 'c-new'))
  assert.ok(!doc.checklist.some(check => check.id === removed.id))
})

test('something added in the app stays, in place', () => {
  const r = record(validDoc())
  const after = r.doc.checklist[0].id
  r.doc.checklist.splice(1, 0, { id: 'u1', group: 'packing', title: '보조배터리', note: null, due: null, done: false })
  r.state.added.push('u1')
  const plan = planMerge(r, clone(r.base))
  assert.deepEqual(plan.conflicts, [])
  const { doc } = plan.apply({})
  const ids = doc.checklist.map(check => check.id)
  assert.equal(ids.indexOf('u1'), ids.indexOf(after) + 1)
})

test('something deleted in the app stays deleted unless the file changed it', () => {
  const r = record(validDoc())
  const gone = r.doc.checklist.pop()
  const same = planMerge(r, clone(r.base))
  assert.deepEqual(same.conflicts, [])
  assert.ok(!same.apply({}).doc.checklist.some(check => check.id === gone.id))

  const incoming = clone(r.base)
  incoming.checklist.find(check => check.id === gone.id).title = '바뀐 이름'
  const plan = planMerge(r, incoming)
  assert.equal(plan.conflicts.length, 1)
  assert.equal(plan.conflicts[0].reason, 'removed-in-app')
  assert.ok(!plan.apply({ [plan.conflicts[0].id]: 'ours' }).doc.checklist.some(check => check.id === gone.id))
  assert.equal(plan.apply({ [plan.conflicts[0].id]: 'theirs' }).doc.checklist.find(check => check.id === gone.id).title, '바뀐 이름')
})

test('something edited in the app but removed in the file asks', () => {
  const r = record(validDoc())
  r.doc.checklist[0].note = '꼭'
  const incoming = clone(r.base)
  const id = incoming.checklist.shift().id
  const plan = planMerge(r, incoming)
  assert.equal(plan.conflicts.length, 1)
  assert.equal(plan.conflicts[0].reason, 'removed-in-file')
  assert.equal(plan.apply({ [plan.conflicts[0].id]: 'ours' }).doc.checklist[0].id, id)
  assert.ok(!plan.apply({ [plan.conflicts[0].id]: 'theirs' }).doc.checklist.some(check => check.id === id))
})

test('an item moved to another day in the file moves', () => {
  const r = record(validDoc())
  const incoming = clone(r.base)
  const moved = incoming.days[0].items.pop()
  incoming.days[1].items.push(moved)
  const { doc } = planMerge(r, incoming).apply({})
  assert.ok(doc.days[1].items.some(item => item.id === moved.id))
  assert.ok(!doc.days[0].items.some(item => item.id === moved.id))
  assert.equal(items(doc).length, items(r.doc).length)
})

test('references to removed things are cleared', () => {
  const r = record(validDoc())
  const incoming = clone(r.base)
  incoming.guides = []
  const { doc } = planMerge(r, incoming).apply({})
  assert.deepEqual(doc.guides, [])
  assert.ok(doc.bookings.every(booking => booking.guideId === null))
})

test('state: chosen options, memos and guide progress follow what still exists', () => {
  const r = record(validDoc())
  const doc = clone(r.doc)
  const optionDay = doc.days.find(day => day.options.length)
  const state = {
    ...r.state,
    memos: { b1: '메모', gone: '없어진 것' },
    guideProgress: { g1: [doc.guides[0].steps[0].id, 'no-step'] },
    chosenOptions: optionDay ? { [optionDay.date]: optionDay.options[0].id, '2000-01-01': 'a' } : {},
    edited: ['b1.confirmation', 'gone.title'],
    reviewDone: ['x']
  }
  const merged = mergeState(state, { memos: { b2: '다른 기기 메모', b1: '파일 메모' }, reviewDone: ['y'] }, doc)
  assert.deepEqual(merged.memos, { b1: '메모', b2: '다른 기기 메모' })
  assert.deepEqual(merged.guideProgress, { g1: [doc.guides[0].steps[0].id] })
  assert.deepEqual(merged.edited, ['b1.confirmation'])
  assert.deepEqual(merged.reviewDone, ['x', 'y'])
  if (optionDay) assert.deepEqual(merged.chosenOptions, { [optionDay.date]: optionDay.options[0].id })
})

test('order: file order, app-only entries after their neighbour', () => {
  const all = () => true
  assert.deepEqual(mergeOrder(['a', 'u1', 'b', 'c'], ['c', 'a', 'b', 'd'], all), ['c', 'a', 'u1', 'b', 'd'])
  assert.deepEqual(mergeOrder(['u1', 'a'], ['a'], all), ['u1', 'a'])
})

test('matching: same trip id, else similar title or dates', () => {
  const r = record(validDoc())
  const other = { ...record(validDoc()), id: 't2' }
  other.doc.trip.title = '다른 여행'
  other.doc.trip.startDate = '2028-01-01'
  other.doc.trip.endDate = '2028-01-02'
  const incoming = clone(r.base)
  assert.equal(findMatches([r, other], { ...incoming, appState: { tripId: 't2' } }).exact.id, 't2')
  const loose = findMatches([r, other], incoming)
  assert.equal(loose.exact, null)
  assert.deepEqual(loose.similar.map(trip => trip.id), ['t1'])
})

test('labels for the merge screen read naturally', () => {
  assert.equal(fieldLabel('purchase.status'), '구매 상태')
  assert.equal(valueLabel('purchase.status', 'done'), '샀음')
  assert.equal(valueLabel('notes', null), '(비어 있음)')
  assert.equal(valueLabel('done', true), '했음')
  assert.match(entryLabel({ kind: 'booking', key: 'booking:b1', title: '인천 → 파리' }), /예약 '인천 → 파리'/)
  assert.match(entryLabel({ kind: 'day', key: 'day:2027-03-27', title: '도착' }), /3월 27일/)
})
