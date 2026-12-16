// 여러 여행: 지금·다가오는 여행과 다녀온 여행을 나누고, 처음 열 여행을 고른다.
import { phaseOf, tripBounds, daysUntilStart } from './timeline.js'

// active: 여행 중인 것 먼저, 그다음 출발이 가까운 순. past: 최근에 다녀온 순
export function tripGroups(records, now) {
  const rows = records.map(record => {
    const phase = phaseOf(record.doc, now)
    const { start, end } = tripBounds(record.doc)
    return { record, phase, start, end, days: phase === 'before' ? daysUntilStart(record.doc, now) : null }
  })
  const rank = { during: 0, before: 1 }
  const active = rows.filter(row => row.phase !== 'after').sort((a, b) => rank[a.phase] - rank[b.phase] || a.start - b.start)
  const past = rows.filter(row => row.phase === 'after').sort((a, b) => b.end - a.end)
  return { active, past }
}

// 앱을 열 때 보여 줄 여행: 마지막으로 본 여행. 단 그 여행이 끝났고 여행 중이거나 다가오는 여행이 있으면 그쪽.
// 마지막으로 본 여행이 없으면 여행 중 → 가장 가까운 출발 → 가장 최근에 다녀온 여행.
export function defaultTripId(records, now, lastId = null) {
  const { active, past } = tripGroups(records, now)
  const last = records.find(record => record.id === lastId)
  if (last && (phaseOf(last.doc, now) !== 'after' || !active.length)) return last.id
  return active[0]?.record.id ?? past[0]?.record.id ?? null
}
