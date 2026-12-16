// 다시 가져오기: id 기준 3방향 비교.
//   base   = 마지막으로 가져온 파일(record.base)
//   ours   = 지금 앱의 여행(record.doc). 사용자가 앱에서 고친 것, 산 것·체크·예약번호가 들어 있다
//   theirs = 새로 가져온 파일
// 칸마다: 둘이 같으면 그대로 / 앱만 바꿨으면 앱 값 / 파일만 바꿨으면 파일 값 / 둘 다 다르게 바꿨으면 "충돌"로 묻는다.
// 항목(예약·일정·체크 등)마다: 파일에만 새로 있으면 추가, 앱에서 직접 추가한 것은 지키고, 파일에서 빠졌으면 지운다
// (단 앱에서 고친 항목이 파일에서 빠졌거나, 앱에서 지운 항목을 파일이 고쳤으면 묻는다).
import { KEYS, validateTrip } from './validate.js'
import { FIELDS, STATUS_NAMES } from './messages.js'
import { dateLabel, priceLabel, BOOKING_TYPE_LABELS } from '../utils/format.js'

const clone = value => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)))
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

// ---- 문서 → 항목 목록 ----

const without = (object, keys) => Object.fromEntries(Object.entries(object).filter(([key]) => !keys.includes(key)))

function flatten(doc) {
  const map = new Map()
  const order = { bookings: [], days: [], items: [], guides: [], checklist: [] }
  if (!doc) return { map, order }
  const put = (key, kind, title, fields) => map.set(key, { key, kind, title, fields })
  put('trip', 'trip', '여행 정보', without(doc.trip, []))
  for (const booking of doc.bookings) {
    const fields = without(booking, ['id', 'purchase'])
    for (const name of KEYS.purchase) fields[`purchase.${name}`] = booking.purchase?.[name] ?? null
    put(`booking:${booking.id}`, 'booking', booking.title, fields)
    order.bookings.push(`booking:${booking.id}`)
  }
  for (const day of doc.days) {
    put(`day:${day.date}`, 'day', day.title, { title: day.title, destinationId: day.destinationId, options: day.options })
    order.days.push(`day:${day.date}`)
    for (const item of day.items) {
      put(`item:${item.id}`, 'item', item.title, { '@day': day.date, ...without(item, ['id']) })
      order.items.push(`item:${item.id}`)
    }
  }
  for (const guide of doc.guides) {
    put(`guide:${guide.id}`, 'guide', guide.title, without(guide, ['id']))
    order.guides.push(`guide:${guide.id}`)
  }
  for (const check of doc.checklist) {
    put(`check:${check.id}`, 'check', check.title, without(check, ['id']))
    order.checklist.push(`check:${check.id}`)
  }
  put('notes', 'notes', '메모', { list: doc.notes })
  return { map, order }
}

const idOf = key => key.slice(key.indexOf(':') + 1)

// ---- 비교 ----

// 반환: { entries, conflicts, counts, apply(choices) }
//   entries: 화면에 보여 줄 차이. type: added | removed | changed | kept | conflict
//   conflicts: entries 중 type === 'conflict' (id로 choices에 'ours' | 'theirs'를 넣는다)
export function planMerge(record, incoming) {
  const base = flatten(record.base)
  const ours = flatten(record.doc)
  const theirs = flatten(incoming)
  const keys = new Set([...base.map.keys(), ...ours.map.keys(), ...theirs.map.keys()])
  const entries = []
  const decisions = new Map() // key → { presence: 'ours'|'theirs'|'none'|conflictId, fields: {name: 'ours'|'theirs'|conflictId} }
  let next = 0
  const conflictId = () => `c${++next}`

  for (const key of keys) {
    const b = base.map.get(key)
    const o = ours.map.get(key)
    const t = theirs.map.get(key)
    const sample = o ?? t ?? b
    const head = { key, kind: sample.kind, title: (t ?? o ?? b).title }
    if (o && t) {
      const fields = {}
      for (const name of new Set([...Object.keys(o.fields), ...Object.keys(t.fields)])) {
        const ov = o.fields[name]
        const tv = t.fields[name]
        const bv = b?.fields[name]
        if (same(ov, tv)) { fields[name] = 'ours'; continue }
        if (b && same(ov, bv)) {
          fields[name] = 'theirs'
          entries.push({ ...head, type: 'changed', field: name, ours: ov, theirs: tv })
        } else if (b && same(tv, bv)) {
          fields[name] = 'ours'
          entries.push({ ...head, type: 'kept', field: name, ours: ov, theirs: tv })
        } else {
          const id = conflictId()
          fields[name] = id
          entries.push({ ...head, type: 'conflict', id, field: name, ours: ov, theirs: tv })
        }
      }
      decisions.set(key, { presence: 'both', fields })
    } else if (o) {
      if (!b) {
        decisions.set(key, { presence: 'ours' })
        entries.push({ ...head, type: 'kept', field: null, reason: 'added-in-app' })
      } else if (same(o.fields, b.fields)) {
        decisions.set(key, { presence: 'none' })
        entries.push({ ...head, type: 'removed' })
      } else {
        const id = conflictId()
        decisions.set(key, { presence: id, keep: 'ours' })
        entries.push({ ...head, type: 'conflict', id, field: null, reason: 'removed-in-file', ours: 'keep', theirs: 'remove' })
      }
    } else if (t) {
      if (!b) {
        decisions.set(key, { presence: 'theirs' })
        entries.push({ ...head, type: 'added' })
      } else if (same(t.fields, b.fields)) {
        decisions.set(key, { presence: 'none' })
        entries.push({ ...head, type: 'kept', field: null, reason: 'removed-in-app' })
      } else {
        const id = conflictId()
        decisions.set(key, { presence: id, keep: 'theirs' })
        entries.push({ ...head, type: 'conflict', id, field: null, reason: 'removed-in-app', ours: 'remove', theirs: 'keep' })
      }
    }
  }

  const conflicts = entries.filter(entry => entry.type === 'conflict')
  const counts = { added: 0, removed: 0, changed: 0, kept: 0, conflict: 0 }
  for (const entry of entries) counts[entry.type]++

  function apply(choices = {}) {
    const missing = conflicts.filter(entry => choices[entry.id] !== 'ours' && choices[entry.id] !== 'theirs')
    if (missing.length) throw new Error(`${missing.length} conflicts are not answered`)
    const merged = new Map()
    for (const [key, decision] of decisions) {
      const o = ours.map.get(key)
      const t = theirs.map.get(key)
      let presence = decision.presence
      if (presence.startsWith?.('c')) {
        const pick = choices[presence]
        // 고친 항목이 파일에서 빠짐: ours = 남기기 / 지운 항목을 파일이 고침: theirs = 되살리기
        presence = decision.keep === 'ours' ? (pick === 'ours' ? 'ours' : 'none') : (pick === 'theirs' ? 'theirs' : 'none')
      }
      if (presence === 'none') continue
      if (presence === 'ours') { merged.set(key, clone(o.fields)); continue }
      if (presence === 'theirs') { merged.set(key, clone(t.fields)); continue }
      const fields = {}
      for (const [name, from] of Object.entries(decision.fields)) {
        const side = from === 'ours' || from === 'theirs' ? from : choices[from]
        const value = side === 'ours' ? o.fields[name] : t.fields[name]
        if (value !== undefined) fields[name] = clone(value)
      }
      merged.set(key, fields)
    }
    const doc = rebuild(merged, ours.order, theirs.order, incoming)
    const checked = validateTrip(doc)
    return { doc: checked.doc ?? doc, issues: checked.issues ?? [] }
  }

  return { entries, conflicts, counts, apply }
}

// 파일의 순서를 따르고, 앱에만 있는 항목은 앱에서 바로 앞에 있던 항목 뒤에 넣는다
export function mergeOrder(ourKeys, theirKeys, present) {
  const result = theirKeys.filter(key => present(key))
  let anchor = -1
  for (const key of ourKeys) {
    if (!present(key)) continue
    const at = result.indexOf(key)
    if (at >= 0) { anchor = at; continue }
    result.splice(anchor + 1, 0, key)
    anchor++
  }
  return result
}

function rebuild(merged, ourOrder, theirOrder, incoming) {
  const present = key => merged.has(key)
  const trip = merged.get('trip') ?? clone(incoming.trip)
  const bookings = mergeOrder(ourOrder.bookings, theirOrder.bookings, present).map(key => {
    const fields = merged.get(key)
    const purchase = Object.fromEntries(KEYS.purchase.map(name => [name, fields[`purchase.${name}`] ?? null]))
    const rest = Object.fromEntries(Object.entries(fields).filter(([name]) => !name.startsWith('purchase.')))
    return { id: idOf(key), ...rest, purchase }
  })
  const dayKeys = [...new Set([...ourOrder.days, ...theirOrder.days])].filter(present).sort()
  const days = dayKeys.map(key => ({ date: idOf(key), ...merged.get(key), items: [] }))
  const byDate = new Map(days.map(day => [day.date, day]))
  for (const key of mergeOrder(ourOrder.items, theirOrder.items, present)) {
    const { '@day': date, ...fields } = merged.get(key)
    let day = byDate.get(date)
    if (!day) {
      day = { date, title: '', destinationId: null, options: [], items: [] }
      byDate.set(date, day)
      days.push(day)
    }
    day.items.push({ id: idOf(key), ...fields })
  }
  days.sort((a, b) => a.date.localeCompare(b.date))
  const guides = mergeOrder(ourOrder.guides, theirOrder.guides, present).map(key => ({ id: idOf(key), ...merged.get(key) }))
  const checklist = mergeOrder(ourOrder.checklist, theirOrder.checklist, present).map(key => ({ id: idOf(key), ...merged.get(key) }))
  const notes = merged.get('notes')?.list ?? []
  return { format: 'modu-trip', version: incoming.version, trip, bookings, days, guides, checklist, notes, review: clone(incoming.review ?? []) }
}

// 합친 뒤의 앱 상태: 앱의 상태를 지키고, 파일의 appState(다른 기기에서 내보낸 파일)로 빈 곳을 채운다. 없어진 항목을 가리키는 것은 지운다
export function mergeState(state, incomingAppState, doc) {
  const ids = new Set([...doc.bookings.map(entry => entry.id), ...doc.days.flatMap(day => day.items.map(item => item.id)), ...doc.guides.map(entry => entry.id), ...doc.checklist.map(entry => entry.id)])
  const stepIds = new Map(doc.guides.map(guide => [guide.id, new Set(guide.steps.map(step => step.id))]))
  const from = incomingAppState ?? {}
  const memos = Object.fromEntries(Object.entries({ ...(from.memos ?? {}), ...(state.memos ?? {}) }).filter(([id]) => ids.has(id)))
  const guideProgress = {}
  for (const [id, steps] of Object.entries({ ...(from.guideProgress ?? {}), ...(state.guideProgress ?? {}) })) {
    const valid = steps.filter(step => stepIds.get(id)?.has(step))
    if (valid.length) guideProgress[id] = valid
  }
  const chosenOptions = {}
  for (const [date, option] of Object.entries({ ...(from.chosenOptions ?? {}), ...(state.chosenOptions ?? {}) })) {
    if (doc.days.find(day => day.date === date)?.options.some(entry => entry.id === option)) chosenOptions[date] = option
  }
  const existing = list => [...new Set(list)].filter(id => ids.has(id.split('.')[0]))
  return {
    ...state,
    memos,
    guideProgress,
    chosenOptions,
    added: existing([...(state.added ?? []), ...(from.added ?? [])]),
    edited: existing([...(state.edited ?? []), ...(from.edited ?? [])]),
    reviewDone: [...new Set([...(state.reviewDone ?? []), ...(from.reviewDone ?? [])])],
    reviewAnswers: { ...(from.reviewAnswers ?? {}), ...(state.reviewAnswers ?? {}) }
  }
}

// ---- 같은 여행 찾기 ----

// appState.tripId가 같으면 그 여행. 없으면 제목이 같거나 기간이 겹치는 여행을 "같은 여행인가요?"로 묻는다
export function findMatches(trips, incoming) {
  const tripId = incoming.appState?.tripId
  const exact = tripId ? trips.find(trip => trip.id === tripId) ?? null : null
  if (exact) return { exact, similar: [] }
  const { title, startDate, endDate } = incoming.trip
  const similar = trips.filter(record => {
    const other = record.doc.trip
    const overlap = startDate && endDate && other.startDate && other.endDate && startDate <= other.endDate && other.startDate <= endDate
    return other.title === title || overlap
  })
  return { exact: null, similar }
}

// ---- 화면 글자 ----

const KIND_LABELS = { trip: '여행 정보', booking: '예약', day: '날', item: '일정', guide: '가이드', check: '체크리스트', notes: '메모' }

export function entryLabel(entry) {
  const kind = KIND_LABELS[entry.kind] ?? entry.kind
  if (entry.kind === 'trip' || entry.kind === 'notes') return kind
  if (entry.kind === 'day') return `${kind} ${dateLabel(idOf(entry.key))}${entry.title ? ` '${entry.title}'` : ''}`
  return `${kind} '${entry.title ?? idOf(entry.key)}'`
}

const EXTRA_FIELDS = { '@day': '날짜', 'purchase.status': '구매 상태', 'purchase.deadline': '구매 기한', 'purchase.where': '구매처', 'purchase.url': '구매 링크', list: '목록' }

export const fieldLabel = name => EXTRA_FIELDS[name] ?? (FIELDS[name] ?? name).replace(/\(.*\)$/, '')

export function valueLabel(name, value) {
  if (value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length)) return '(비어 있음)'
  if (name === 'purchase.status') return (STATUS_NAMES[value] ?? value).replace(/\(.*\)$/, '')
  if (name === 'done') return value ? '했음' : '안 함'
  if (name === 'decided') return value ? '정함' : '아직 안 정함'
  if (name === 'type') return BOOKING_TYPE_LABELS[value] ?? value
  if (name === '@day' || name.endsWith('Date') || name === 'date' || name === 'due' || name === 'purchase.deadline') return dateLabel(value)
  if (name === 'start' || name === 'end') return [value.place, value.date ? dateLabel(value.date) : null, value.time].filter(Boolean).join(' · ') || '(비어 있음)'
  if (name === 'price') return priceLabel(value)
  if (name === 'links') return value.map(link => link.title || link.url).join(', ')
  if (name === 'candidates') return value.map(entry => entry.name).join(', ')
  if (name === 'options') return value.map(entry => entry.title).join(' / ')
  if (name === 'steps') return `${value.length}단계: ${value.slice(0, 3).map(step => step.title).join(', ')}${value.length > 3 ? ' …' : ''}`
  if (name === 'destinations') return value.map(entry => entry.name).join(', ')
  if (name === 'list') return value.map(entry => entry.title).join(', ')
  if (typeof value === 'boolean') return value ? '예' : '아니요'
  return String(value)
}
