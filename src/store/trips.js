// 저장한 여행들. 여행 하나 = { id, doc, base, state }
//   doc   지금 화면에 보이는 여행 (modu-trip 형식. 산 것·체크·예약번호는 원래 칸에)
//   base  마지막으로 가져온 파일의 값. 다시 가져올 때 "앱에서 고친 값"과 "새 파일에서 바뀐 값"을 가리는 기준
//   state 형식 밖의 사용자 상태: 메모, 가이드 진행, 직접 추가·수정한 것, 확인한 질문
import { reactive, computed } from 'vue'
import * as storage from './storage.js'
import * as edit from '../trip/edit.js'
import { defaultTripId } from '../trip/trips.js'
import { now as clock } from '../time/clock.js'

export const tripStore = reactive({ loaded: false, trips: [], currentId: null })

function readCurrent() {
  return storage.readSetting('currentTrip', null)
}

export const currentTrip = computed(() => tripStore.trips.find(trip => trip.id === tripStore.currentId) ?? tripStore.trips[0] ?? null)

export async function loadTrips(now = Date.now()) {
  tripStore.trips = await storage.loadAll()
  tripStore.currentId = defaultTripId(tripStore.trips, now, readCurrent())
  tripStore.loaded = true
}

// randomUUID는 보안 컨텍스트에서만 된다(같은 와이파이의 휴대폰으로 개발 서버를 열면 아님).
export const newTripId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

export const emptyState = () => ({ memos: {}, guideProgress: {}, added: [], edited: [], reviewDone: [], reviewAnswers: {}, chosenOptions: {}, importedAt: null, updatedAt: null })

const copy = value => JSON.parse(JSON.stringify(value))

// 가져온 여행을 새로 추가한다. base는 사용자가 확인 화면에서 고치기 전, 파일에 있던 그대로의 값.
export async function addTrip({ doc, base, edited = [], reviewDone = [], reviewAnswers = {} }) {
  const { appState, ...plain } = copy(doc)
  const { appState: _ignored, ...plainBase } = copy(base ?? doc)
  const now = new Date().toISOString()
  const state = {
    ...emptyState(),
    memos: appState?.memos ?? {},
    guideProgress: appState?.guideProgress ?? {},
    added: appState?.added ?? [],
    edited: [...new Set([...(appState?.edited ?? []), ...edited])],
    reviewDone: [...new Set([...(appState?.reviewDone ?? []), ...reviewDone])],
    reviewAnswers: { ...(appState?.reviewAnswers ?? {}), ...reviewAnswers },
    chosenOptions: appState?.chosenOptions ?? {},
    importedAt: now,
    updatedAt: now
  }
  const taken = appState?.tripId && tripStore.trips.some(trip => trip.id === appState.tripId)
  const record = { id: !taken && appState?.tripId ? appState.tripId : newTripId(), doc: plain, base: plainBase, state }
  await storage.saveTrip(record)
  tripStore.trips.push(record)
  selectTrip(record.id)
  return record
}

export function selectTrip(id) {
  tripStore.currentId = id
  storage.writeSetting('currentTrip', id)
}

export async function removeTrip(id) {
  await storage.removeTrip(id)
  tripStore.trips = tripStore.trips.filter(trip => trip.id !== id)
  if (tripStore.currentId === id) selectTrip(defaultTripId(tripStore.trips, clock.value))
}

// ---- 여행 고치기 ----
// 모든 변경은 여기를 거친다: 값을 바꾸고, 고친 칸을 state.edited에 적고, 저장한다.
// 산 것·체크·예약번호는 형식의 원래 칸(purchase.status, done, confirmation)에 쓴다.
// 4단계에서 여기서 알림을 다시 맞춘다.

function findRecord(id) {
  const record = tripStore.trips.find(trip => trip.id === id)
  if (!record) throw new Error(`trip ${id} not found`)
  record.state = { ...emptyState(), ...record.state }
  return record
}

async function change(tripId, apply, fields = []) {
  const record = findRecord(tripId)
  apply(record.doc, record.state)
  for (const field of fields) if (!record.state.edited.includes(field)) record.state.edited.push(field)
  record.state.updatedAt = new Date().toISOString()
  await storage.saveTrip(record)
  announce(record)
}

const bookingOf = (doc, id) => doc.bookings.find(booking => booking.id === id)
const itemOf = (doc, id) => doc.days.flatMap(day => day.items).find(item => item.id === id)
const checkOf = (doc, id) => doc.checklist.find(item => item.id === id)

export const setPurchaseStatus = (tripId, bookingId, status) =>
  change(tripId, doc => { bookingOf(doc, bookingId).purchase.status = status }, [`${bookingId}.purchase.status`])

export const setConfirmation = (tripId, bookingId, value) =>
  change(tripId, doc => { bookingOf(doc, bookingId).confirmation = value?.trim() || null }, [`${bookingId}.confirmation`])

export const setMemo = (tripId, bookingId, value) =>
  change(tripId, (doc, state) => {
    if (value?.trim()) state.memos[bookingId] = value.trim()
    else delete state.memos[bookingId]
  })

// 후보를 고르거나 직접 적으면 정한 것. 후보 목록은 남겨 두어 나중에 바꿀 수 있다. name이 null이면 "다시 정하기"
export const decideBooking = (tripId, bookingId, name) =>
  change(tripId, doc => {
    const booking = bookingOf(doc, bookingId)
    booking.provider = name?.trim() || null
    booking.decided = Boolean(booking.provider)
  }, [`${bookingId}.provider`, `${bookingId}.decided`])

export const decideItem = (tripId, itemId, name) =>
  change(tripId, doc => { itemOf(doc, itemId).place = name?.trim() || null }, [`${itemId}.place`])

// AI가 물어본 것(review)을 해결했다고 표시하거나 다시 연다. key는 questions.js의 questionKey
export const setQuestionDone = (tripId, key, done) =>
  change(tripId, (doc, state) => {
    state.reviewDone = state.reviewDone.filter(entry => entry !== key)
    if (done) state.reviewDone.push(key)
  })

// 선택지가 있는 질문의 답. answer가 비면 "나중에 정하기"로 되돌린다
export const setQuestionAnswer = (tripId, key, answer) =>
  change(tripId, (doc, state) => {
    if (answer?.trim()) state.reviewAnswers[key] = answer.trim()
    else delete state.reviewAnswers[key]
  })

// A안·B안 고르기. optionId가 null이면 고른 것을 취소
export const chooseOption = (tripId, date, optionId) =>
  change(tripId, (doc, state) => {
    if (optionId) state.chosenOptions[date] = optionId
    else delete state.chosenOptions[date]
  })

export const setCheckDone = (tripId, checkId, done) =>
  change(tripId, doc => { checkOf(doc, checkId).done = done }, [`${checkId}.done`])

// 직접 추가한 항목: id는 "u"로 시작해 파일의 id와 겹치지 않게
export function addCheck(tripId, { group, title, note = null }) {
  const record = findRecord(tripId)
  const item = { id: edit.newId(record.doc), group, title: title.trim(), note: note?.trim() || null, due: null, done: false }
  return change(tripId, (doc, state) => {
    doc.checklist.push(item)
    state.added.push(item.id)
  }).then(() => item)
}

// 지운 항목과 자리를 돌려준다(되돌리기용)
export function removeCheck(tripId, checkId) {
  const record = findRecord(tripId)
  const index = record.doc.checklist.findIndex(item => item.id === checkId)
  const item = record.doc.checklist[index]
  // 지운 것은 base에는 있고 doc에는 없어서 다시 가져올 때(5단계) "앱에서 지운 것"으로 알 수 있다
  return change(tripId, doc => { doc.checklist.splice(index, 1) }).then(() => ({ item, index }))
}

export const restoreCheck = (tripId, { item, index }) =>
  change(tripId, doc => { doc.checklist.splice(Math.min(index, doc.checklist.length), 0, item) })

// 가이드 진행: 가이드별로 끝낸 단계 id (state.guideProgress, 내보낼 때 appState.guideProgress)
export const setGuideStep = (tripId, guideId, stepId, done) =>
  change(tripId, (doc, state) => {
    const list = new Set(state.guideProgress[guideId] ?? [])
    if (done) list.add(stepId)
    else list.delete(stepId)
    state.guideProgress[guideId] = [...list]
  })

export const resetGuide = (tripId, guideId) =>
  change(tripId, (doc, state) => { delete state.guideProgress[guideId] })

// ---- 5단계: 앱에서 고치기·추가·지우기 ----
// 고친 칸은 state.edited에, 새로 만든 것은 state.added에 적는다(내보낼 때 appState로 함께 나간다).
// 다시 가져올 때 무엇을 앱에서 바꿨는지는 base와 doc을 비교해 알기 때문에, edited는 기록용이다.

const ensureId = (record, input) => input.id || edit.newId(record.doc)

async function putEntry(tripId, kind, input, put, find) {
  const record = findRecord(tripId)
  const id = ensureId(record, input)
  const before = find(record.doc, id)
  const entry = { ...input, id }
  const fields = before ? edit.changedFields(id, before, entry) : []
  await change(tripId, (doc, state) => {
    put(doc, entry)
    if (!before && !state.added.includes(id)) state.added.push(id)
  }, fields)
  return entry
}

export const saveBooking = (tripId, input) =>
  putEntry(tripId, 'booking', edit.cleanBooking(input), edit.putBooking, bookingOf)

export function saveItem(tripId, date, input) {
  const record = findRecord(tripId)
  const before = itemOf(record.doc, input.id)
  const beforeDay = before ? record.doc.days.find(day => day.items.includes(before)).date : null
  return putEntry(tripId, 'item', edit.cleanItem(input), (doc, entry) => edit.putItem(doc, date, entry), itemOf).then(async entry => {
    if (before && beforeDay !== date) await change(tripId, () => {}, [`${entry.id}.@day`])
    return entry
  })
}

export const saveCheck = (tripId, input) =>
  putEntry(tripId, 'check', edit.cleanCheck(input), edit.putCheck, checkOf)

export function saveGuide(tripId, input) {
  const record = findRecord(tripId)
  const id = input.id || edit.newId(record.doc)
  return putEntry(tripId, 'guide', edit.cleanGuide({ ...input, id }, record.doc), edit.putGuide, (doc, id) => doc.guides.find(guide => guide.id === id))
}

export const saveTripInfo = (tripId, { title, travelers }) =>
  change(tripId, doc => {
    doc.trip.title = title.trim()
    doc.trip.travelers = travelers
  }, ['trip.title', 'trip.travelers'].filter(field => {
    const record = findRecord(tripId)
    return field === 'trip.title' ? record.doc.trip.title !== title.trim() : record.doc.trip.travelers !== travelers
  }))

export const saveNotes = (tripId, notes) =>
  change(tripId, doc => {
    doc.notes = notes.map(note => ({ title: note.title?.trim() || null, text: note.text?.trim() || null })).filter(note => note.title || note.text)
  }, ['notes'])

// 지운 것과 비운 연결을 돌려준다. restoreEntry로 되돌린다.
export async function removeEntry(tripId, kind, id) {
  let removed
  await change(tripId, (doc, state) => {
    removed = kind === 'booking' ? edit.dropBooking(doc, id) : kind === 'item' ? edit.dropItem(doc, id) : edit.dropGuide(doc, id)
    if (kind !== 'item') delete state.memos[id]
    if (kind === 'guide') delete state.guideProgress[id]
  })
  return removed
}

export const restoreEntry = (tripId, removed) => change(tripId, doc => edit.restore(doc, removed))

// 다시 가져오기를 합친 결과로 바꾼다. base는 새 파일.
export async function replaceTrip(tripId, { doc, base, state }) {
  const record = findRecord(tripId)
  const { appState: _a, ...plain } = copy(doc)
  const { appState: _b, ...plainBase } = copy(base)
  record.doc = plain
  record.base = plainBase
  record.state = { ...emptyState(), ...state, importedAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
  await storage.saveTrip(record)
  selectTrip(tripId)
  announce(record)
  return record
}

// ---- 같이 쓰기(src/sync) ----
// 여행을 고칠 때마다 알린다. 같이 쓰는 여행이면 동기화가 이 알림을 듣고 서버로 올린다.
const listeners = new Set()
export const onTripChanged = listener => { listeners.add(listener) }
function announce(record) {
  for (const listener of listeners) listener(record)
}

// 동기화가 바꾼 여행(받아 온 내용, 공유 상태)을 저장한다. 그 사이 지운 여행은 다시 만들지 않는다
export async function persistTrip(record) {
  if (tripStore.trips.some(trip => trip.id === record.id)) await storage.saveTrip(record)
}

// 초대 코드로 받은 여행을 추가한다
export async function addSharedTrip({ payload, share }) {
  const now = new Date().toISOString()
  const record = {
    id: newTripId(),
    doc: copy(payload.doc),
    base: copy(payload.doc),
    state: { ...emptyState(), memos: copy(payload.state.memos), reviewDone: Object.keys(payload.state.reviewDone), reviewAnswers: copy(payload.state.reviewAnswers), chosenOptions: copy(payload.state.chosenOptions), importedAt: now, updatedAt: now },
    share
  }
  await storage.saveTrip(record)
  tripStore.trips.push(record)
  selectTrip(record.id)
  return tripStore.trips.find(trip => trip.id === record.id)
}
