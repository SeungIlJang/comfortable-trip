// 시간대 계산. 날짜 라이브러리 없이 브라우저의 Intl로 한다.
// 형식의 시각은 "그 장소의 현지 시각 + IANA 시간대"다. 비교하거나 알림을 잡을 때만 절대 시각(ms)으로 바꾸고,
// 폰의 시간대는 쓰지 않는다. 그래서 폰이 한국 시각이든 현지 시각이든 같은 결과가 나온다.

const formats = new Map()
function formatFor(timeZone) {
  let format = formats.get(timeZone)
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
    })
    formats.set(timeZone, format)
  }
  return format
}

export function isValidTimeZone(timeZone) {
  if (typeof timeZone !== 'string' || !timeZone.trim()) return false
  try {
    formatFor(timeZone)
    return true
  } catch {
    return false
  }
}

function partsAt(ms, timeZone) {
  const parts = {}
  for (const { type, value } of formatFor(timeZone).formatToParts(new Date(ms))) parts[type] = Number(value)
  return parts
}

// 그 순간 그 시간대가 UTC보다 몇 분 앞서는지 (서울은 540)
export function offsetMinutes(ms, timeZone) {
  const p = partsAt(ms, timeZone)
  return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000) / 60000
}

// "2027-03-18", "09:25", "Asia/Seoul" → 절대 시각(ms). time이 없으면 그날 00:00.
// 서머타임으로 없는 시각(예: 02:30)은 앞으로 밀리고, 두 번 있는 시각은 앞의 것을 쓴다.
export function zonedToInstant(date, time, timeZone) {
  const [year, month, day] = date.split('-').map(Number)
  const [hour, minute] = (time ?? '00:00').split(':').map(Number)
  const wall = Date.UTC(year, month - 1, day, hour, minute)
  const first = wall - offsetMinutes(wall, timeZone) * 60000
  const second = wall - offsetMinutes(first, timeZone) * 60000
  if (first === second) return first
  // 두 후보 중 그 시간대에서 다시 읽었을 때 원래 벽시계와 같은 쪽(두 번 있는 시각이면 이른 쪽)
  const matches = [first, second].filter(ms => sameWall(ms, timeZone, wall)).sort((a, b) => a - b)
  return matches[0] ?? Math.max(first, second)
}

function sameWall(ms, timeZone, wall) {
  const p = partsAt(ms, timeZone)
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) === wall
}

// 절대 시각 → 그 시간대의 { date: "YYYY-MM-DD", time: "HH:MM" }
export function instantToZoned(ms, timeZone) {
  const p = partsAt(ms, timeZone)
  const two = n => String(n).padStart(2, '0')
  return { date: `${p.year}-${two(p.month)}-${two(p.day)}`, time: `${two(p.hour)}:${two(p.minute)}` }
}

// 날짜 문자열 계산 (시간대와 무관한 달력 날짜)
export function addDays(date, days) {
  const [year, month, day] = date.split('-').map(Number)
  const result = new Date(Date.UTC(year, month - 1, day + days))
  return result.toISOString().slice(0, 10)
}

export function daysBetween(from, to) {
  const toUtc = date => { const [y, m, d] = date.split('-').map(Number); return Date.UTC(y, m - 1, d) }
  return Math.round((toUtc(to) - toUtc(from)) / 86400000)
}
