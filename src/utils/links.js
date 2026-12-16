// 가져온 파일의 링크는 http/https만 연다. 앱에서는 기기의 브라우저로(앱 안에서 열지 않음).
import { Capacitor } from '@capacitor/core'
import { AppLauncher } from '@capacitor/app-launcher'
import { isHttpUrl } from '../import/validate.js'

export function linkHost(url) {
  try { return new URL(url).host } catch { return '' }
}

export async function openLink(url) {
  if (!isHttpUrl(url)) return false
  const href = new URL(url.trim()).href
  if (Capacitor.isNativePlatform()) {
    try {
      await AppLauncher.openUrl({ url: href })
      return true
    } catch {
      return false
    }
  }
  // noopener를 주면 window.open은 늘 null을 돌려줘 열렸는지 알 수 없다
  window.open(href, '_blank', 'noopener,noreferrer')
  return true
}
