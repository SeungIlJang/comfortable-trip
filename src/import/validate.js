// modu-trip 형식 검사. 형식의 기준은 docs/TRIP_FORMAT.md다(그 문서의 "검사 규칙 요약"과 같은 일을 한다).
//
// 엄격하게 검사하되, 고칠 수 있는 것은 고쳐서 가져올 수 있게 한다.
//   fatal    가져올 수 없음: modu-trip이 아님, 모르는 버전 (JSON이 아님·끊김은 extract.js에서)
//   error    틀린 값: 비우거나 고쳐서 가져온다 (fixed가 있으면 그 값으로 고쳤다는 뜻)
//   warning  확인 필요: 값은 그대로 둔다
//   missing  빠진 값: 없어도 되는 칸이 빠져 빈 값으로 채웠다
//
// 문제마다 원래 JSON에서의 위치(path)를 남긴다. 사람이 읽을 문장은 messages.js가 만든다.

import { addDays, daysBetween, isValidTimeZone, zonedToInstant } from '../time/zoned.js'

export const SUPPORTED_VERSION = 1
export const BOOKING_TYPES = ['flight', 'lodging', 'car', 'ferry', 'train', 'bus', 'pass', 'ticket', 'activity', 'restaurant', 'other']
// onsite: 미리 사거나 예약하지 않고 현장에서 한다(예약 없이 가는 식당, 현장 구매 입장권). 더 할 일이 없는 상태
export const PURCHASE_STATUSES = ['todo', 'done', 'onsite', 'unknown']
export const PRICE_PER = ['person', 'total']
export const CHECK_GROUPS = ['준비물', '출발 전 할 일', '예약·구매', '현지에서 할 일']
export const ID_PATTERN = /^[a-z0-9-]+$/
export const SOURCE_MAX = 30

// 형식에 있는 칸 (이 순서대로 저장하고 내보낸다)
export const KEYS = {
  root: ['format', 'version', 'trip', 'bookings', 'days', 'guides', 'checklist', 'notes', 'review', 'appState'],
  trip: ['title', 'startDate', 'endDate', 'homeTimezone', 'travelers', 'destinations'],
  destination: ['id', 'name', 'country', 'timezone', 'startDate', 'endDate'],
  booking: ['id', 'type', 'title', 'provider', 'decided', 'candidates', 'start', 'end', 'purchase', 'price', 'confirmation', 'notes', 'guideId', 'links', 'source'],
  place: ['place', 'date', 'time', 'timezone'],
  purchase: ['status', 'deadline', 'where', 'url'],
  price: ['amount', 'amountMax', 'currency', 'per'],
  candidate: ['name', 'note'],
  day: ['date', 'title', 'destinationId', 'options', 'items'],
  option: ['id', 'title', 'condition'],
  item: ['id', 'time', 'endTime', 'timezone', 'title', 'place', 'address', 'detail', 'option', 'candidates', 'bookingId', 'guideId', 'links', 'source'],
  guide: ['id', 'title', 'when', 'date', 'links', 'steps'],
  step: ['id', 'title', 'detail', 'sign', 'links'],
  check: ['id', 'group', 'title', 'note', 'due', 'done'],
  note: ['title', 'text'],
  review: ['ref', 'question', 'options'],
  link: ['title', 'url'],
  appState: ['app', 'tripId', 'exportedAt', 'memos', 'guideProgress', 'added', 'edited', 'reviewDone', 'reviewAnswers', 'chosenOptions']
}

const TIMEZONE_ALIASES = { KST: 'Asia/Seoul', JST: 'Asia/Tokyo', 'SEOUL': 'Asia/Seoul', 'TOKYO': 'Asia/Tokyo', UTC: 'UTC' }
const CURRENCY_ALIASES = { '원': 'KRW', '₩': 'KRW', '엔': 'JPY', '¥': 'JPY', '円': 'JPY', '달러': 'USD', '$': 'USD', '유로': 'EUR', '€': 'EUR', '위안': 'CNY', '元': 'CNY', '바트': 'THB', '동': 'VND', '파운드': 'GBP', '£': 'GBP' }

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key)

export function isValidDate(value) {
  const match = typeof value === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const date = new Date(Date.UTC(+match[1], +match[2] - 1, +match[3]))
  return date.getUTCFullYear() === +match[1] && date.getUTCMonth() === +match[2] - 1 && date.getUTCDate() === +match[3]
}

export function isValidTime(value) {
  const match = typeof value === 'string' && /^(\d{2}):(\d{2})$/.exec(value)
  return Boolean(match) && +match[1] < 24 && +match[2] < 60
}

export function isHttpUrl(value) {
  if (typeof value !== 'string') return false
  try {
    const url = new URL(value.trim())
    return (url.protocol === 'http:' || url.protocol === 'https:') && Boolean(url.hostname)
  } catch {
    return false
  }
}

function createContext() {
  const issues = []
  return {
    issues,
    ids: new Map(),      // 최종 id → { kind, path }
    idMap: new Map(),    // 원래 적힌 id → 최종 id (처음 나온 것)
    refs: [],            // 모든 id를 모은 뒤 확인할 참조
    counters: {},
    add(level, path, code, params = {}) { issues.push({ level, path, code, ...params }) }
  }
}

// 형식에 있는 칸만 남긴다. 대소문자나 밑줄만 다른 칸 이름은 고쳐서 읽는다.
function keyed(ctx, raw, path, kind) {
  const known = KEYS[kind]
  const out = {}
  const squash = key => key.toLowerCase().replace(/[\s_-]/g, '')
  for (const [key, value] of Object.entries(raw)) {
    if (known.includes(key)) { out[key] = value; continue }
    const match = known.find(name => squash(name) === squash(key))
    if (match && !has(raw, match) && !has(out, match)) {
      out[match] = value
      ctx.add('error', [...path, key], 'key-renamed', { value: key, fixed: match })
    } else {
      ctx.add('warning', [...path, key], 'unknown-key', { value: key })
    }
  }
  return out
}

function short(value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  return text && text.length > 40 ? text.slice(0, 40) + '…' : text
}

// ---- 값 하나씩 읽기 ----

function text(ctx, object, key, path, { required = false } = {}) {
  const at = [...path, key]
  if (!has(object, key)) {
    ctx.add(required ? 'error' : 'missing', at, required ? 'required' : 'missing')
    return null
  }
  const value = object[key]
  if (typeof value === 'number' || typeof value === 'boolean') {
    ctx.add('error', at, 'not-text', { value, fixed: String(value) })
    return String(value)
  }
  if (value !== null && typeof value !== 'string') {
    ctx.add('error', at, 'not-text', { value: short(value) })
    return null
  }
  const trimmed = value?.trim() ?? ''
  if (!trimmed) {
    if (required) ctx.add('error', at, 'required')
    return null
  }
  const length = [...trimmed].length
  if (key === 'source' && length > SOURCE_MAX) ctx.add('warning', at, 'source-long', { value: trimmed, length })
  const kind = sensitiveKind(trimmed)
  if (kind) ctx.add('warning', at, 'sensitive', { kind })
  return trimmed
}

function lenientDate(value) {
  const match = /^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?\.?$/.exec(value.trim())
  if (!match) return null
  const fixed = `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`
  return isValidDate(fixed) ? fixed : null
}

function date(ctx, object, key, path, { required = false } = {}) {
  const at = [...path, key]
  if (!has(object, key)) {
    ctx.add(required ? 'error' : 'missing', at, required ? 'required' : 'missing')
    return null
  }
  const value = object[key]
  if (value === null || value === '') {
    if (required) ctx.add('error', at, 'required')
    return null
  }
  if (isValidDate(value)) return value
  const fixed = typeof value === 'string' ? lenientDate(value) : null
  if (fixed) {
    ctx.add('error', at, 'date-format', { value, fixed })
    return fixed
  }
  ctx.add('error', at, 'bad-date', { value: short(value) })
  return null
}

function time(ctx, object, key, path) {
  const at = [...path, key]
  if (!has(object, key)) {
    ctx.add('missing', at, 'missing')
    return null
  }
  const value = object[key]
  if (value === null || value === '') return null
  if (isValidTime(value)) return value
  const match = typeof value === 'string' && /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(value.trim())
  if (match && +match[1] < 24 && +match[2] < 60) {
    const fixed = `${match[1].padStart(2, '0')}:${match[2]}`
    ctx.add('error', at, 'time-format', { value, fixed })
    return fixed
  }
  ctx.add('error', at, 'bad-time', { value: short(value) })
  return null
}

function timezone(ctx, object, key, path, { required = false, fallback = null } = {}) {
  const at = [...path, key]
  if (!has(object, key) || object[key] === null || object[key] === '') {
    if (!has(object, key) || required) {
      ctx.add(required ? 'error' : 'missing', at, required ? 'required' : 'missing', fallback ? { fixed: fallback } : {})
    }
    return fallback
  }
  const value = object[key]
  if (isValidTimeZone(value) && value.includes('/') || value === 'UTC') return value
  const alias = typeof value === 'string' ? TIMEZONE_ALIASES[value.trim().toUpperCase()] : null
  if (alias) {
    ctx.add('error', at, 'timezone-alias', { value, fixed: alias })
    return alias
  }
  ctx.add('error', at, 'bad-timezone', { value: short(value), ...(fallback ? { fixed: fallback } : {}) })
  return fallback
}

function oneOf(ctx, object, key, path, allowed, fallback) {
  const at = [...path, key]
  if (!has(object, key)) {
    ctx.add('missing', at, 'missing', { fixed: fallback })
    return fallback
  }
  const value = object[key]
  if (allowed.includes(value)) return value
  if (value === null && fallback === null) return null
  const match = typeof value === 'string' && allowed.find(option => option?.toLowerCase?.() === value.trim().toLowerCase())
  if (match) {
    ctx.add('error', at, 'enum-case', { value, fixed: match })
    return match
  }
  ctx.add('error', at, 'bad-enum', { value: short(value), allowed: allowed.filter(Boolean), fixed: fallback })
  return fallback
}

function bool(ctx, object, key, path, fallback) {
  const at = [...path, key]
  if (!has(object, key)) {
    ctx.add('missing', at, 'missing', { fixed: fallback })
    return fallback
  }
  const value = object[key]
  if (typeof value === 'boolean') return value
  if (value === 'true' || value === 'false') {
    ctx.add('error', at, 'not-bool', { value, fixed: value === 'true' })
    return value === 'true'
  }
  ctx.add('error', at, 'not-bool', { value: short(value), fixed: fallback })
  return fallback
}

function amount(ctx, object, key, path, { required = false } = {}) {
  const at = [...path, key]
  if (!has(object, key) || object[key] === null) {
    if (required) ctx.add('error', at, 'required')
    else if (!has(object, key)) ctx.add('missing', at, 'missing')
    return null
  }
  const value = object[key]
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value
  if (typeof value === 'string') {
    const digits = value.replace(/[,\s]/g, '').match(/\d+(?:\.\d+)?/)
    if (digits) {
      const fixed = Number(digits[0])
      ctx.add('error', at, 'not-number', { value, fixed })
      return fixed
    }
  }
  ctx.add('error', at, 'not-number', { value: short(value) })
  return null
}

function url(ctx, object, key, path) {
  const at = [...path, key]
  if (!has(object, key)) {
    ctx.add('missing', at, 'missing')
    return null
  }
  const value = object[key]
  if (value === null || value === '') return null
  if (isHttpUrl(value)) return value.trim()
  ctx.add('error', at, 'bad-url', { value: short(value) })
  return null
}

function array(ctx, object, key, path) {
  const at = [...path, key]
  if (!has(object, key) || object[key] === null) {
    ctx.add('missing', at, 'missing')
    return []
  }
  if (Array.isArray(object[key])) return object[key]
  ctx.add('error', at, 'not-array', { value: short(object[key]) })
  return []
}

// 목록의 각 칸을 read로 읽는다. 객체가 아닌 칸은 빼고 알린다.
function list(ctx, object, key, path, read) {
  const out = []
  array(ctx, object, key, path).forEach((entry, index) => {
    const at = [...path, key, index]
    if (!isObject(entry)) {
      ctx.add('error', at, 'not-object-item', { value: short(entry) })
      return
    }
    const result = read(entry, at, index)
    if (result) out.push(result)
  })
  return out
}

function links(ctx, object, key, path) {
  return list(ctx, object, key, path, (raw, at) => {
    const link = keyed(ctx, raw, at, 'link')
    const address = url(ctx, link, 'url', at)
    if (!address) {
      if (!has(link, 'url') || link.url === null) ctx.add('error', [...at, 'url'], 'required')
      return null
    }
    return { title: text(ctx, link, 'title', at), url: address }
  })
}

function candidates(ctx, object, key, path) {
  return list(ctx, object, key, path, (raw, at) => {
    const candidate = keyed(ctx, raw, at, 'candidate')
    const name = text(ctx, candidate, 'name', at, { required: true })
    return name ? { name, note: text(ctx, candidate, 'note', at) } : null
  })
}

// ---- id와 참조 ----

const ID_PREFIX = { destination: 'place', booking: 'b', item: 'i', guide: 'g', step: 's', check: 'c' }

function freshId(ctx, base) {
  let n = 2
  while (ctx.ids.has(`${base}-${n}`)) n++
  return `${base}-${n}`
}

function id(ctx, object, path, kind) {
  const at = [...path, 'id']
  const raw = has(object, 'id') ? object.id : undefined
  let value = typeof raw === 'number' ? String(raw) : typeof raw === 'string' ? raw.trim() : null
  if (!value) {
    ctx.counters[kind] = (ctx.counters[kind] ?? 0) + 1
    let generated = `${ID_PREFIX[kind]}${ctx.counters[kind]}`
    while (ctx.ids.has(generated)) { ctx.counters[kind]++; generated = `${ID_PREFIX[kind]}${ctx.counters[kind]}` }
    ctx.add('error', at, 'id-missing', { fixed: generated })
    ctx.ids.set(generated, { kind, path })
    return generated
  }
  let final = value
  if (!ID_PATTERN.test(value)) {
    final = value.toLowerCase().replace(/[\s_.·/]+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/^-+|-+$/g, '') || `${ID_PREFIX[kind]}`
    if (ctx.ids.has(final)) final = freshId(ctx, final)
    ctx.add('error', at, 'id-format', { value, fixed: final })
  } else if (ctx.ids.has(value)) {
    final = freshId(ctx, value)
    ctx.add('error', at, 'id-duplicate', { value, fixed: final, firstPath: ctx.ids.get(value).path })
  }
  if (!ctx.idMap.has(value)) ctx.idMap.set(value, final)
  ctx.ids.set(final, { kind, path })
  return final
}

// target[key]를 나중에(모든 id를 읽은 뒤) kind의 id로 맞춘다.
function ref(ctx, object, key, path, target, kind) {
  const at = [...path, key]
  if (!has(object, key)) {
    ctx.add('missing', at, 'missing')
    target[key] = null
    return
  }
  const value = object[key]
  target[key] = null
  if (value === null || value === '') return
  if (typeof value !== 'string' && typeof value !== 'number') {
    ctx.add('error', at, 'bad-ref', { value: short(value), kind })
    return
  }
  ctx.refs.push({ target, key, value: String(value).trim(), path: at, kind })
}

function resolveRefs(ctx) {
  for (const { target, key, value, path, kind } of ctx.refs) {
    const mapped = ctx.idMap.get(value) ?? ctx.idMap.get(value.toLowerCase())
    const found = mapped && ctx.ids.get(mapped)
    if (found && found.kind === kind) {
      target[key] = mapped
      if (mapped !== value) ctx.add('error', path, 'ref-renamed', { value, fixed: mapped })
    } else {
      ctx.add('error', path, 'bad-ref', { value, kind })
    }
  }
}

// ---- 항목별 읽기 ----

function readPlace(ctx, object, key, path) {
  const at = [...path, key]
  if (!has(object, key)) {
    ctx.add('missing', at, 'missing')
    return null
  }
  if (object[key] === null) return null
  if (!isObject(object[key])) {
    ctx.add('error', at, 'not-object', { value: short(object[key]) })
    return null
  }
  const raw = keyed(ctx, object[key], at, 'place')
  return {
    place: text(ctx, raw, 'place', at),
    date: date(ctx, raw, 'date', at),
    time: time(ctx, raw, 'time', at),
    timezone: timezone(ctx, raw, 'timezone', at)
  }
}

function readPurchase(ctx, object, path) {
  const at = [...path, 'purchase']
  if (!has(object, 'purchase') || object.purchase === null) {
    ctx.add('missing', at, 'missing')
    return { status: 'unknown', deadline: null, where: null, url: null }
  }
  if (!isObject(object.purchase)) {
    ctx.add('error', at, 'not-object', { value: short(object.purchase) })
    return { status: 'unknown', deadline: null, where: null, url: null }
  }
  const raw = keyed(ctx, object.purchase, at, 'purchase')
  return {
    status: oneOf(ctx, raw, 'status', at, PURCHASE_STATUSES, 'unknown'),
    deadline: date(ctx, raw, 'deadline', at),
    where: text(ctx, raw, 'where', at),
    url: url(ctx, raw, 'url', at)
  }
}

function currency(ctx, object, path) {
  const at = [...path, 'currency']
  const value = has(object, 'currency') ? object.currency : undefined
  if (typeof value === 'string' && /^[A-Z]{3}$/.test(value) && isCurrencyCode(value)) return value
  if (typeof value === 'string') {
    const trimmed = value.trim()
    const fixed = /^[a-z]{3}$/i.test(trimmed) && isCurrencyCode(trimmed.toUpperCase()) ? trimmed.toUpperCase() : CURRENCY_ALIASES[trimmed]
    if (fixed) {
      ctx.add('error', at, 'currency-format', { value, fixed })
      return fixed
    }
  }
  if (value === undefined || value === null) ctx.add('error', at, 'required')
  else ctx.add('error', at, 'bad-currency', { value: short(value) })
  return null
}

const CURRENCIES = typeof Intl.supportedValuesOf === 'function' ? new Set(Intl.supportedValuesOf('currency')) : null
export const isCurrencyCode = code => CURRENCIES ? CURRENCIES.has(code) : /^[A-Z]{3}$/.test(code)

function readPrice(ctx, object, path) {
  const at = [...path, 'price']
  if (!has(object, 'price')) {
    ctx.add('missing', at, 'missing')
    return null
  }
  if (object.price === null) return null
  if (!isObject(object.price)) {
    // "¥2,700" 같은 글 하나로 적은 금액
    ctx.add('error', at, 'not-object', { value: short(object.price) })
    return null
  }
  const raw = keyed(ctx, object.price, at, 'price')
  const low = amount(ctx, raw, 'amount', at, { required: true })
  if (low === null) return null
  let high = amount(ctx, raw, 'amountMax', at)
  let base = low
  if (high !== null && high < low) {
    ctx.add('error', [...at, 'amountMax'], 'range-reversed', { value: `${low}~${high}`, fixed: `${high}~${low}` })
    ;[base, high] = [high, low]
  }
  if (high === base) high = null
  return { amount: base, amountMax: high, currency: currency(ctx, raw, at), per: oneOf(ctx, raw, 'per', at, [...PRICE_PER, null], null) }
}

function readTrip(ctx, root) {
  const at = ['trip']
  let raw = {}
  if (!has(root, 'trip') || !isObject(root.trip)) {
    ctx.add('error', at, has(root, 'trip') ? 'not-object' : 'required')
  } else {
    raw = keyed(ctx, root.trip, at, 'trip')
  }
  const homeTimezone = timezone(ctx, raw, 'homeTimezone', at, { fallback: 'Asia/Seoul' })
  let travelers = null
  if (!has(raw, 'travelers')) ctx.add('missing', [...at, 'travelers'], 'missing')
  else if (Number.isInteger(raw.travelers) && raw.travelers > 0) travelers = raw.travelers
  else if (raw.travelers !== null) {
    const fixed = Number(String(raw.travelers).match(/\d+/)?.[0])
    if (fixed > 0) travelers = fixed
    ctx.add('error', [...at, 'travelers'], 'not-number', { value: short(raw.travelers), ...(fixed > 0 ? { fixed } : {}) })
  }
  return {
    title: text(ctx, raw, 'title', at, { required: true }),
    startDate: date(ctx, raw, 'startDate', at),
    endDate: date(ctx, raw, 'endDate', at),
    homeTimezone,
    travelers,
    destinations: list(ctx, raw, 'destinations', at, (entry, path) => {
      const d = keyed(ctx, entry, path, 'destination')
      return {
        id: id(ctx, d, path, 'destination'),
        name: text(ctx, d, 'name', path, { required: true }),
        country: text(ctx, d, 'country', path),
        timezone: timezone(ctx, d, 'timezone', path, { required: true, fallback: homeTimezone }),
        startDate: date(ctx, d, 'startDate', path),
        endDate: date(ctx, d, 'endDate', path)
      }
    })
  }
}

function readBooking(ctx, entry, path) {
  const b = keyed(ctx, entry, path, 'booking')
  const booking = {
    id: id(ctx, b, path, 'booking'),
    type: oneOf(ctx, b, 'type', path, BOOKING_TYPES, 'other'),
    title: text(ctx, b, 'title', path, { required: true }),
    provider: text(ctx, b, 'provider', path),
    decided: null,
    candidates: candidates(ctx, b, 'candidates', path),
    start: readPlace(ctx, b, 'start', path),
    end: readPlace(ctx, b, 'end', path),
    purchase: readPurchase(ctx, b, path),
    price: readPrice(ctx, b, path),
    confirmation: text(ctx, b, 'confirmation', path),
    notes: text(ctx, b, 'notes', path),
    guideId: null,
    links: links(ctx, b, 'links', path),
    source: text(ctx, b, 'source', path)
  }
  // decided가 없으면 후보가 있는지로 짐작한다(이전 문서로 변환한 파일에는 이 칸이 없다).
  booking.decided = bool(ctx, b, 'decided', path, booking.candidates.length === 0)
  ref(ctx, b, 'guideId', path, booking, 'guide')
  return booking
}

function readDay(ctx, entry, path) {
  const d = keyed(ctx, entry, path, 'day')
  const day = { date: date(ctx, d, 'date', path, { required: true }), title: text(ctx, d, 'title', path), destinationId: null, options: [], items: [] }
  ref(ctx, d, 'destinationId', path, day, 'destination')
  const optionIds = new Set()
  day.options = list(ctx, d, 'options', path, (raw, at) => {
    const o = keyed(ctx, raw, at, 'option')
    let optionId = typeof o.id === 'string' || typeof o.id === 'number' ? String(o.id).trim().toLowerCase() : ''
    if (!optionId || !ID_PATTERN.test(optionId)) {
      const fixed = String.fromCharCode(97 + optionIds.size)
      ctx.add('error', [...at, 'id'], optionId ? 'id-format' : 'id-missing', { value: o.id ?? null, fixed })
      optionId = fixed
    }
    if (optionIds.has(optionId)) {
      const fixed = `${optionId}-${optionIds.size + 1}`
      ctx.add('error', [...at, 'id'], 'id-duplicate', { value: optionId, fixed, firstPath: null })
      optionId = fixed
    }
    optionIds.add(optionId)
    return { id: optionId, title: text(ctx, o, 'title', at, { required: true }), condition: text(ctx, o, 'condition', at) }
  })
  day.items = list(ctx, d, 'items', path, (raw, at) => readItem(ctx, raw, at, optionIds))
  return day
}

function readItem(ctx, raw, path, optionIds) {
  const i = keyed(ctx, raw, path, 'item')
  const item = {
    id: id(ctx, i, path, 'item'),
    time: time(ctx, i, 'time', path),
    endTime: time(ctx, i, 'endTime', path),
    timezone: timezone(ctx, i, 'timezone', path),
    title: text(ctx, i, 'title', path, { required: true }),
    place: text(ctx, i, 'place', path),
    address: text(ctx, i, 'address', path),
    detail: text(ctx, i, 'detail', path),
    option: null,
    candidates: candidates(ctx, i, 'candidates', path),
    bookingId: null,
    guideId: null,
    links: links(ctx, i, 'links', path),
    source: text(ctx, i, 'source', path)
  }
  if (!has(i, 'option')) ctx.add('missing', [...path, 'option'], 'missing')
  else if (i.option !== null && i.option !== '') {
    const value = String(i.option).trim().toLowerCase()
    if (optionIds.has(value)) {
      item.option = value
      if (value !== i.option) ctx.add('error', [...path, 'option'], 'ref-renamed', { value: i.option, fixed: value })
    } else ctx.add('error', [...path, 'option'], 'bad-option', { value: short(i.option), allowed: [...optionIds] })
  }
  if (item.endTime && !item.time) ctx.add('warning', [...path, 'endTime'], 'end-without-start', { value: item.endTime })
  ref(ctx, i, 'bookingId', path, item, 'booking')
  ref(ctx, i, 'guideId', path, item, 'guide')
  return item
}

function readGuide(ctx, entry, path) {
  const g = keyed(ctx, entry, path, 'guide')
  const guide = {
    id: id(ctx, g, path, 'guide'),
    title: text(ctx, g, 'title', path, { required: true }),
    when: text(ctx, g, 'when', path),
    date: date(ctx, g, 'date', path),
    links: links(ctx, g, 'links', path),
    steps: list(ctx, g, 'steps', path, (raw, at) => {
      const s = keyed(ctx, raw, at, 'step')
      return {
        id: id(ctx, s, at, 'step'),
        title: text(ctx, s, 'title', at, { required: true }),
        detail: text(ctx, s, 'detail', at),
        sign: text(ctx, s, 'sign', at),
        links: links(ctx, s, 'links', at)
      }
    })
  }
  if (!guide.steps.length) ctx.add('warning', [...path, 'steps'], 'no-steps')
  return guide
}

function readCheck(ctx, entry, path) {
  const c = keyed(ctx, entry, path, 'check')
  return {
    id: id(ctx, c, path, 'check'),
    group: oneOf(ctx, c, 'group', path, CHECK_GROUPS, '출발 전 할 일'),
    title: text(ctx, c, 'title', path, { required: true }),
    note: text(ctx, c, 'note', path),
    due: date(ctx, c, 'due', path),
    done: bool(ctx, c, 'done', path, false)
  }
}

function readAppState(ctx, root) {
  if (!has(root, 'appState') || root.appState === null) return null
  const at = ['appState']
  if (!isObject(root.appState)) {
    ctx.add('warning', at, 'app-state-invalid')
    return null
  }
  const raw = root.appState
  const strings = value => Array.isArray(value) ? value.filter(entry => typeof entry === 'string') : []
  const stringMap = value => isObject(value) ? Object.fromEntries(Object.entries(value).filter(([, v]) => typeof v === 'string')) : {}
  const progress = isObject(raw.guideProgress)
    ? Object.fromEntries(Object.entries(raw.guideProgress).map(([key, value]) => [key, strings(value)]))
    : {}
  return {
    app: typeof raw.app === 'string' ? raw.app : null,
    tripId: typeof raw.tripId === 'string' && raw.tripId.trim() ? raw.tripId.trim() : null,
    exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : null,
    memos: stringMap(raw.memos),
    guideProgress: progress,
    added: strings(raw.added),
    edited: strings(raw.edited),
    reviewDone: strings(raw.reviewDone),
    reviewAnswers: stringMap(raw.reviewAnswers),
    chosenOptions: stringMap(raw.chosenOptions)
  }
}

// ---- 전체 ----

export function validateTrip(raw) {
  if (!isObject(raw)) return { fatal: { code: 'not-object' }, issues: [], doc: null }
  const ctx = createContext()

  if (raw.format !== 'modu-trip') {
    const looksLikeTrip = isObject(raw.trip) && (Array.isArray(raw.days) || Array.isArray(raw.bookings))
    const squashed = typeof raw.format === 'string' ? raw.format.trim().toLowerCase().replace(/[\s_]+/g, '-') : null
    if (squashed === 'modu-trip') ctx.add('error', ['format'], 'format-case', { value: raw.format, fixed: 'modu-trip' })
    else if (raw.format === undefined && looksLikeTrip) ctx.add('error', ['format'], 'format-missing', { fixed: 'modu-trip' })
    else return { fatal: { code: 'not-modu-trip', value: raw.format === undefined ? null : short(raw.format) }, issues: [], doc: null }
  }

  let version = raw.version
  if (typeof version === 'string' && /^\s*\d+\s*$/.test(version)) {
    ctx.add('error', ['version'], 'version-text', { value: version, fixed: Number(version) })
    version = Number(version)
  }
  if (version === undefined || version === null) ctx.add('error', ['version'], 'version-missing', { fixed: SUPPORTED_VERSION })
  else if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return { fatal: { code: 'unknown-version', value: short(version) }, issues: [], doc: null }
  else if (version > SUPPORTED_VERSION) return { fatal: { code: 'newer-version', value: version }, issues: [], doc: null }

  const root = keyed(ctx, raw, [], 'root')
  const trip = readTrip(ctx, root)
  const bookings = list(ctx, root, 'bookings', [], (entry, path) => readBooking(ctx, entry, path))
  const rawDays = list(ctx, root, 'days', [], (entry, path) => ({ day: readDay(ctx, entry, path), path }))
  const guides = list(ctx, root, 'guides', [], (entry, path) => readGuide(ctx, entry, path))
  const checklist = list(ctx, root, 'checklist', [], (entry, path) => readCheck(ctx, entry, path))
  const notes = list(ctx, root, 'notes', [], (entry, path) => {
    const n = keyed(ctx, entry, path, 'note')
    const note = { title: text(ctx, n, 'title', path), text: text(ctx, n, 'text', path, { required: !n.title }) }
    return note.title || note.text ? note : null
  })
  const review = list(ctx, root, 'review', [], (entry, path) => {
    const r = keyed(ctx, entry, path, 'review')
    const question = text(ctx, r, 'question', path, { required: true })
    // options는 없어도 되는 칸(예전 파일에는 없다). 글자가 아닌 것은 버리고 6개까지만
    const options = Array.isArray(r.options)
      ? [...new Set(r.options.filter(option => typeof option === 'string' && option.trim()).map(option => option.trim().slice(0, 40)))].slice(0, 6)
      : []
    return question ? { ref: text(ctx, r, 'ref', path), question, options, path } : null
  })
  const appState = readAppState(ctx, root)

  resolveRefs(ctx)
  const days = settleDays(ctx, trip, rawDays)
  checkDates(ctx, trip, bookings, days, guides, rawDays)
  checkDayOrder(ctx, rawDays)
  for (const entry of review) {
    if (entry.ref && entry.ref !== 'trip') {
      const mapped = ctx.idMap.get(entry.ref)
      if (mapped) entry.ref = mapped
      else ctx.add('warning', [...entry.path, 'ref'], 'review-ref', { value: entry.ref })
    }
    delete entry.path
  }

  const doc = { format: 'modu-trip', version: SUPPORTED_VERSION, trip, bookings, days, guides, checklist, notes, review }
  if (appState) doc.appState = appState
  return { fatal: null, issues: ctx.issues, doc }
}

// 날짜 없는 날 채우기, 여행 기간 정하기, 날짜순 정렬, 빠진 날 넣기
function settleDays(ctx, trip, rawDays) {
  rawDays.forEach(({ day, path }, index) => {
    if (!day.date && trip.startDate) {
      const guess = addDays(trip.startDate, index)
      if (!rawDays.some(other => other.day.date === guess)) {
        day.date = guess
        ctx.add('error', [...path, 'date'], 'date-derived', { fixed: guess })
      }
    }
  })
  const dated = rawDays.filter(({ day }) => day.date)
  rawDays.filter(({ day }) => !day.date).forEach(({ path }) => ctx.add('error', path, 'day-dropped'))

  const sortedDates = dated.map(({ day }) => day.date).sort()
  if (!trip.startDate && sortedDates.length) {
    trip.startDate = sortedDates[0]
    ctx.add('error', ['trip', 'startDate'], 'date-derived', { fixed: trip.startDate })
  }
  if (!trip.endDate && sortedDates.length) {
    trip.endDate = sortedDates.at(-1)
    ctx.add('error', ['trip', 'endDate'], 'date-derived', { fixed: trip.endDate })
  }
  if (!trip.startDate || !trip.endDate) ctx.add('error', ['trip'], 'trip-dates-unknown')
  if (trip.startDate && trip.endDate && trip.endDate < trip.startDate) {
    ctx.add('error', ['trip', 'endDate'], 'range-reversed', { value: `${trip.startDate}~${trip.endDate}`, fixed: `${trip.endDate}~${trip.startDate}` })
    ;[trip.startDate, trip.endDate] = [trip.endDate, trip.startDate]
  }

  const isSorted = dated.every(({ day }, i) => i === 0 || dated[i - 1].day.date <= day.date)
  if (!isSorted) ctx.add('warning', ['days'], 'days-order')
  const days = dated.map(({ day }) => day).sort((a, b) => a.date.localeCompare(b.date))
  const seen = new Set()
  for (const { day, path } of dated) {
    if (seen.has(day.date)) ctx.add('warning', [...path, 'date'], 'day-duplicate', { value: day.date })
    seen.add(day.date)
  }
  if (trip.startDate && trip.endDate && daysBetween(trip.startDate, trip.endDate) <= 366) {
    for (let date = trip.startDate; date <= trip.endDate; date = addDays(date, 1)) {
      if (seen.has(date)) continue
      ctx.add('warning', ['days'], 'day-missing', { value: date })
      days.push({ date, title: null, destinationId: destinationOn(trip, date), options: [], items: [] })
    }
    days.sort((a, b) => a.date.localeCompare(b.date))
  }
  for (const day of days) {
    if (!day.destinationId) day.destinationId = destinationOn(trip, day.date)
  }
  return days
}

function destinationOn(trip, date) {
  const found = [...trip.destinations].reverse().find(d => d.startDate && d.endDate && d.startDate <= date && date <= d.endDate)
  return found?.id ?? (trip.destinations.length === 1 ? trip.destinations[0].id : null)
}

function inRange(trip, date) {
  return !trip.startDate || !trip.endDate || (trip.startDate <= date && date <= trip.endDate)
}

function checkDates(ctx, trip, bookings, days, guides, rawDays) {
  const outside = (path, value) => {
    if (value && !inRange(trip, value)) ctx.add('warning', path, 'out-of-range', { value, start: trip.startDate, end: trip.endDate })
  }
  trip.destinations.forEach((d, i) => {
    outside(['trip', 'destinations', i, 'startDate'], d.startDate)
    outside(['trip', 'destinations', i, 'endDate'], d.endDate)
    if (d.startDate && d.endDate && d.endDate < d.startDate) ctx.add('warning', ['trip', 'destinations', i], 'end-before-start', { value: d.startDate, end: d.endDate })
  })
  const bookingPath = new Map([...ctx.ids].filter(([, v]) => v.kind === 'booking').map(([key, v]) => [key, v.path]))
  for (const booking of bookings) {
    const path = bookingPath.get(booking.id)
    outside([...path, 'start', 'date'], booking.start?.date)
    outside([...path, 'end', 'date'], booking.end?.date)
    const { start, end } = booking
    if (start?.date && end?.date) {
      const zone = place => place.timezone ?? trip.homeTimezone
      const a = zonedToInstant(start.date, start.time, zone(start))
      const b = zonedToInstant(end.date, end.time, zone(end))
      if (b < a) ctx.add('warning', path, 'end-before-start', { value: `${start.date} ${start.time ?? ''}`.trim(), end: `${end.date} ${end.time ?? ''}`.trim() })
    }
  }
  for (const { day, path } of rawDays) if (day.date) outside([...path, 'date'], day.date)
  const guidePath = new Map([...ctx.ids].filter(([, v]) => v.kind === 'guide').map(([key, v]) => [key, v.path]))
  for (const guide of guides) outside([...guidePath.get(guide.id), 'date'], guide.date)
}

// 시각이 있는 일정이 시간순인지. A안·B안처럼 option이 다른 일정은 따로 본다.
function checkDayOrder(ctx, rawDays) {
  for (const { day, path } of rawDays) {
    const last = new Map()
    day.items.forEach((item, index) => {
      if (!item.time) return
      const lane = item.option ?? ''
      const previous = last.get(lane)
      if (previous && item.time < previous) ctx.add('warning', [...path, 'items', index, 'time'], 'time-order', { value: item.time, previous })
      last.set(lane, item.time)
    })
  }
}

// 카드번호·주민등록번호처럼 보이는 글 (변환 원칙 5: 계획에 있어도 넣지 않는다)
export function sensitiveKind(value) {
  if (/(?<!\d)\d{6}-?[1-4]\d{6}(?!\d)/.test(value)) return 'rrn'
  for (const match of value.matchAll(/(?<![\d-])(?:\d[ -]?){12,18}\d(?![\d-])/g)) {
    const digits = match[0].replace(/\D/g, '')
    if (digits.length >= 13 && digits.length <= 19 && luhn(digits)) return 'card'
  }
  return null
}

function luhn(digits) {
  let sum = 0
  for (let i = 0; i < digits.length; i++) {
    let n = +digits[digits.length - 1 - i]
    if (i % 2) { n *= 2; if (n > 9) n -= 9 }
    sum += n
  }
  return sum % 10 === 0
}
