// 화면이 쓰는 "지금". 30초마다, 그리고 앱으로 돌아올 때 새로 읽는다.
// 개발 중에는 localStorage의 'modu-trip.debug.now'(예: "2026-12-20T10:30:00+09:00")로 시각을 고정해 화면을 확인할 수 있다.
import { ref } from 'vue'

const DEBUG_KEY = 'modu-trip.debug.now'

function read() {
  if (import.meta.env?.DEV) {
    const fixed = Date.parse(localStorage.getItem(DEBUG_KEY) ?? '')
    if (Number.isFinite(fixed)) return fixed
  }
  return Date.now()
}

export const now = ref(read())
export const tick = () => { now.value = read() }

setInterval(tick, 30000)
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick() })
