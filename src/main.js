import { createApp } from 'vue'
import App from './App.vue'
import router from './router/index.js'
import { loadSettings } from './store/storage.js'
import { applySettings, initSettings } from './store/settings.js'
import { loadTrips } from './store/trips.js'
import { startNotifications } from './notify/index.js'
import { now } from './time/clock.js'
import { isStoreApp } from './utils/platform.js'
import { loadVersion } from './update/index.js'
import './styles/fonts.css'
import './styles/tokens.css'
import './styles/app.css'

async function start() {
  await loadSettings()
  initSettings()
  applySettings()
  await loadTrips(now.value).catch(error => console.warn('여행을 읽지 못했어요', error))
  createApp(App).use(router).mount('#app')
  startNotifications(router)
  // 같이 쓰는 여행이 있으면 서버와 맞추기 시작한다(초대하지 않은 여행은 보내지 않는다)
  import('./sync/index.js').then(({ startSync }) => startSync()).catch(() => {})
  // 설정 화면이 지금 버전을 보여 준다. 앱에서는 뒤로 가기 처리, 다른 앱에서 받은 여행 파일 열기, 웹 번들 업데이트를 켠다.
  const version = loadVersion()
  if (isStoreApp()) {
    import('./utils/backButton.js').then(({ startBackButton }) => startBackButton(router)).catch(() => {})
    import('./import/receive.js').then(({ startReceiving }) => startReceiving(router)).catch(() => {})
    import('./sync/links.js').then(({ startInviteLinks }) => startInviteLinks(router)).catch(() => {})
    Promise.all([import('./update/index.js'), version]).then(([{ startLiveUpdate }, own]) => startLiveUpdate(own, router)).catch(() => {})
  }
}

start()
