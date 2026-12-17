// 같이 쓰는 여행을 합치는 규칙 (순수 함수).
//   base   두 기기가 마지막으로 같았던 값
//   local  이 기기의 지금 값
//   remote 서버에서 받은 값
// 한쪽만 바꾼 칸은 바꾼 쪽을 쓴다. 둘 다 같은 칸을 바꿨으면 이 기기 값을 쓴다(나중에 올린 쪽이 남는다).
// id가 있는 목록(예약, 일정, 체크리스트 등)은 id로 짝을 지어 항목마다 합친다.

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

export function deepEqual(a, b) {
  if (a === b) return true
  if (a === undefined || b === undefined || a === null || b === null) return (a ?? null) === (b ?? null) && (a === undefined) === (b === undefined)
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((item, index) => deepEqual(item, b[index]))
  if (isObject(a)) {
    if (!isObject(b)) return false
    const keys = new Set([...Object.keys(a), ...Object.keys(b)])
    for (const key of keys) if (!deepEqual(a[key], b[key])) return false
    return true
  }
  return false
}

// 목록의 항목을 알아보는 이름: 예약·일정·가이드·체크리스트는 id, 날짜별 일정(days)은 date
const keyOf = item => (isObject(item) ? (typeof item.id === 'string' ? item.id : typeof item.date === 'string' && Array.isArray(item.items) ? item.date : null) : null)

function keyed(list) {
  if (!Array.isArray(list)) return null
  const map = new Map()
  for (const item of list) {
    const key = keyOf(item)
    if (key === null || map.has(key)) return null
    map.set(key, item)
  }
  return map
}

function mergeList(base, local, remote, maps) {
  const [b, l, r] = maps
  const kept = new Map()
  for (const key of new Set([...l.keys(), ...r.keys()])) {
    const inBase = b.has(key)
    if (l.has(key) && r.has(key)) kept.set(key, merge3(b.get(key), l.get(key), r.get(key)))
    else if (l.has(key)) { if (!inBase || !deepEqual(l.get(key), b.get(key))) kept.set(key, l.get(key)) } // 저쪽이 지웠어도 여기서 고쳤으면 남긴다
    else if (!inBase || !deepEqual(r.get(key), b.get(key))) kept.set(key, r.get(key))
  }
  // 순서: 저쪽이 순서를 그대로 뒀으면 이 기기 순서를, 아니면 저쪽 순서를 따른다. 다른 쪽에만 있는 것은 앞 항목 뒤에 끼운다
  const order = list => list.map(keyOf)
  const common = (keys, other) => keys.filter(key => other.has(key))
  const remoteKept = deepEqual(common(order(remote), b), common(order(base), r))
  const [first, second] = remoteKept ? [order(local), order(remote)] : [order(remote), order(local)]
  const out = first.filter(key => kept.has(key))
  second.forEach((key, index) => {
    if (!kept.has(key) || out.includes(key)) return
    const before = second.slice(0, index).reverse().find(other => out.includes(other))
    out.splice(before === undefined ? 0 : out.indexOf(before) + 1, 0, key)
  })
  return out.map(key => kept.get(key))
}

export function merge3(base, local, remote) {
  if (deepEqual(local, remote)) return local
  if (deepEqual(local, base)) return remote
  if (deepEqual(remote, base)) return local
  if (isObject(local) && isObject(remote)) {
    const origin = isObject(base) ? base : {}
    const out = {}
    for (const key of new Set([...Object.keys(remote), ...Object.keys(local)])) {
      const value = merge3(origin[key], local[key], remote[key])
      if (value !== undefined) out[key] = value
    }
    return out
  }
  if (Array.isArray(local) && Array.isArray(remote)) {
    const maps = [keyed(Array.isArray(base) ? base : []), keyed(local), keyed(remote)]
    if (maps.every(Boolean)) return mergeList(Array.isArray(base) ? base : [], local, remote, maps)
  }
  return local
}
