// 앱(스토어 설치본)의 웹 번들 업데이트. 사이트에 올린 ota/latest.json을 읽어 새 번들(zip)을 받기만 한다.
// 여행 자료나 기기 정보는 보내지 않는다. 업데이트 플러그인의 통계 전송은 capacitor.config.ts에서 statsUrl: ''로 껐다.
// 받은 번들은 홈 화면에 있을 때만 바로 적용하고, 다른 화면(고치는 중, 가이드 보는 중)이면 다음 실행 때 적용한다.
// 받는 중·적용 중 안내는 components/UpdateBanner.vue가 어느 화면에서든 보여 준다.
import { reactive } from 'vue'
import { updateDecision } from './decision.js'
import { showToast } from '../store/toast.js'

// status: idle | checking | current | downloading | applying | ready | blocked | failed
// version: 지금 도는 번들, next: 받고 있는 새 번들
export const update = reactive({ status: 'idle', percent: null, version: null, next: null, built: null, native: null, error: '' })

// 개발 서버에서만: 업데이트 안내 화면을 손으로 띄워 볼 수 있게 한다(__update.status = 'applying')
if (import.meta.env.DEV) globalThis.__update = update

export async function loadVersion() {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}ota-version.json`, { cache: 'no-store' })
    if (!response.ok) return null
    const own = await response.json()
    update.version = own.version ?? null
    update.built = own.built ?? null
    return own
  } catch {
    return null
  }
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const readLatest = () => fetch(`${__SITE_URL__}ota/latest.json`, { cache: 'no-store' })
  .then(response => (response.ok ? response.json() : null)).catch(() => null)

export async function startLiveUpdate(own, router) {
  const { CapacitorUpdater: updater } = await import('@capgo/capacitor-updater')
  const onIdleHome = () => router.currentRoute.value.path === '/'
  try {
    // 실행할 때마다 가장 먼저. 없으면 플러그인이 새 번들을 고장 난 것으로 보고 되돌린다
    await updater.notifyAppReady()
    update.status = 'checking'
    updater.current().then(info => { update.native = info?.native ?? null }).catch(() => {})
    const latest = await readLatest()
    const decision = updateDecision(own, latest)
    if (!decision.update) {
      update.status = decision.reason === 'same' ? 'current' : 'blocked'
      update.error = decision.reason === 'same' ? '' : decision.reason
      return
    }
    update.next = latest.version
    update.status = 'downloading'
    const progress = await updater.addListener('download', event => { update.percent = event?.percent ?? null })
    // 플러그인이 풀기 전에 zip을 이 SHA-256으로 검사한다
    const bundle = await updater.download({ url: latest.url, version: latest.version, checksum: latest.checksum })
    progress?.remove?.()
    if (onIdleHome()) {
      // "업데이트 중이에요" 화면을 읽을 수 있게 잠깐 보여 준 뒤 바꾼다
      update.status = 'applying'
      await wait(1500)
      // set()은 번들을 바꾸고 앱을 다시 연다. 뒤는 실행되지 않는다
      if (onIdleHome()) return await updater.set({ id: bundle.id })
    }
    await updater.next({ id: bundle.id })
    update.status = 'ready'
    showToast('새 버전을 받았어요. 다음에 앱을 열 때 적용돼요', 'download')
  } catch (error) {
    update.status = 'failed'
    update.error = String(error?.message ?? error).slice(0, 140)
  }
}
