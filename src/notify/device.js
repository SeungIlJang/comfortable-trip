// 기기 알림 예약. 계산은 plan.js가 하고, 여기서는 그 결과를 기기에 그대로 반영만 한다.
// 웹(브라우저 미리보기)에서는 아무것도 하지 않는다. 앱(iOS·Android)에서만 울린다.
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'

const APP = 'modu-trip'
const CHANNEL = 'trip-reminders'

export const notificationsSupported = () => Capacitor.isNativePlatform()

// 'granted' | 'denied' | 'prompt' | 'unsupported'
export async function permissionState() {
  if (!notificationsSupported()) return 'unsupported'
  try {
    const { display } = await LocalNotifications.checkPermissions()
    return display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'prompt'
  } catch {
    return 'unsupported'
  }
}

// 설명을 보여 준 뒤에만 부른다(사용자가 "알림 받기"를 눌렀을 때)
export async function requestPermission() {
  if (!notificationsSupported()) return 'unsupported'
  try {
    const { display } = await LocalNotifications.requestPermissions()
    return display === 'granted' ? 'granted' : 'denied'
  } catch {
    return 'denied'
  }
}

let channelReady = false
async function ensureChannel() {
  if (channelReady || Capacitor.getPlatform() !== 'android') return
  await LocalNotifications.createChannel({ id: CHANNEL, name: '여행 알림', description: '구매 기한, 준비물, 출발일, 여행 중 일정(예약 시각, 체크아웃, 렌터카 반납, 안 정한 것) 알림', importance: 4, visibility: 1 })
  channelReady = true
}

async function cancelOurs() {
  const { notifications } = await LocalNotifications.getPending()
  const ours = notifications.filter(entry => entry.extra?.app === APP)
  if (ours.length) await LocalNotifications.cancel({ notifications: ours.map(entry => ({ id: entry.id })) })
}

let running = Promise.resolve()

// 우리 알림을 모두 지우고 목록대로 다시 예약한다. enabled가 false거나 권한이 없으면 지우기만.
// 실패해도 앱 사용을 막지 않도록 오류는 삼킨다(다음 변경 때 다시 맞춘다).
export function syncNotifications(list, enabled) {
  if (!notificationsSupported()) return Promise.resolve({ scheduled: 0, skipped: 'unsupported' })
  running = running.then(async () => {
    try {
      await cancelOurs()
      if (!enabled) return { scheduled: 0, skipped: 'off' }
      if ((await permissionState()) !== 'granted') return { scheduled: 0, skipped: 'permission' }
      if (!list.length) return { scheduled: 0 }
      await ensureChannel()
      await LocalNotifications.schedule({
        notifications: list.map(entry => ({
          id: entry.id,
          title: entry.title,
          body: entry.body,
          largeBody: entry.body,
          schedule: { at: new Date(entry.at), allowWhileIdle: true },
          // 정확한 알람 권한을 요구하지 않는다(집안의 모든것과 같이). 몇 분 늦게 울릴 수 있다
          isExactNotification: false,
          channelId: CHANNEL,
          extra: { app: APP, route: entry.route, tripId: entry.tripId, kind: entry.kind }
        }))
      })
      return { scheduled: list.length }
    } catch (error) {
      console.warn('알림 예약 실패', error)
      return { scheduled: 0, skipped: 'error' }
    }
  })
  return running
}

// 알림을 눌러 앱이 열리면 그 화면으로
export function onNotificationTap(handler) {
  if (!notificationsSupported()) return
  LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => {
    const extra = notification?.extra
    if (extra?.app === APP) handler(extra)
  })
}
