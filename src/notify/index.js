// 알림 연결: 여행 내용·알림 설정·시각이 바뀌면 계산을 다시 하고, 결과가 달라졌을 때만 기기 예약을 다시 맞춘다.
// (샀어요·체크·일정 수정·안 고르기·다시 가져오기·여행 삭제·설정 변경이 모두 여기로 모인다)
import { computed, reactive, watch } from 'vue'
import { tripStore, selectTrip } from '../store/trips.js'
import { notifySettings } from '../store/settings.js'
import { now } from '../time/clock.js'
import { planNotifications } from './plan.js'
import { syncNotifications, onNotificationTap, permissionState, requestPermission } from './device.js'

export const upcoming = computed(() => planNotifications(tripStore.trips, notifySettings, now.value))

export const notifyStatus = reactive({ permission: 'unsupported', lastSync: null })

const signature = list => list.map(entry => `${entry.id}@${entry.at}:${entry.title}|${entry.body}|${entry.route}`).join('\n')

let timer = null
let lastSignature = null

function scheduleSync(force = false) {
  clearTimeout(timer)
  timer = setTimeout(async () => {
    const list = upcoming.value
    const key = `${notifySettings.enabled}\n${signature(list)}`
    if (!force && key === lastSignature) return
    lastSignature = key
    notifyStatus.lastSync = await syncNotifications(list, notifySettings.enabled)
  }, 800)
}

export async function refreshPermission() {
  notifyStatus.permission = await permissionState()
  return notifyStatus.permission
}

// 설명 카드나 설정에서 "알림 받기"를 눌렀을 때
export async function turnOnNotifications() {
  notifySettings.asked = true
  const state = await requestPermission()
  notifyStatus.permission = state === 'unsupported' ? 'unsupported' : state
  notifySettings.enabled = state === 'granted'
  scheduleSync(true)
  return state
}

export function turnOffNotifications() {
  notifySettings.enabled = false
  scheduleSync(true)
}

export function startNotifications(router) {
  refreshPermission()
  watch([upcoming, () => notifySettings.enabled], () => scheduleSync(), { immediate: true })
  // 기기 설정에서 권한을 바꾸고 돌아오면 다시 확인
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) return
    const before = notifyStatus.permission
    if ((await refreshPermission()) !== before) scheduleSync(true)
  })
  onNotificationTap(({ route, tripId }) => {
    if (tripId && tripStore.trips.some(trip => trip.id === tripId)) selectTrip(tripId)
    if (typeof route === 'string' && route.startsWith('/')) router.push(route)
  })
}
