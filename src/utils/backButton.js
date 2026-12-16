// 안드로이드 뒤로 가기: 홈에서는 앱을 닫고, 그 밖에서는 앞 화면으로. 없으면 어느 화면에서든 앱이 닫힌다.
import { App } from '@capacitor/app'

export function startBackButton(router) {
  App.addListener('backButton', ({ canGoBack }) => {
    if (router.currentRoute.value.path === '/') App.exitApp()
    else if (canGoBack) router.back()
    else router.replace('/')
  })
}
