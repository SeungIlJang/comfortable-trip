// 화면 설정(밝기, 글자 크기)과 알림 설정. 이 기기에만 저장한다.
// 앱에서는 저장소(Preferences)를 비동기로 읽으므로, main.js가 storage.loadSettings() 뒤에 initSettings()를 부른다.
import { reactive, watch } from 'vue'
import { readSetting, writeSetting } from './storage.js'
import { mergeNotify } from '../notify/plan.js'

export const DEFAULT_SETTINGS = Object.freeze({ theme: 'system', size: 'normal' })
export const settings = reactive({ ...DEFAULT_SETTINGS })
export const notifySettings = reactive(mergeNotify(null))

let started = false
export function initSettings() {
  Object.assign(settings, DEFAULT_SETTINGS, readSetting('display', {}))
  Object.assign(notifySettings, mergeNotify(readSetting('notify', null)))
  if (started) return
  started = true
  watch(settings, value => { writeSetting('display', { ...value }); applySettings() }, { deep: true })
  watch(notifySettings, value => writeSetting('notify', JSON.parse(JSON.stringify(value))), { deep: true })
}

export function applySettings() {
  if (typeof document === 'undefined') return
  const dark = settings.theme === 'dark' || (settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  const root = document.documentElement
  root.dataset.theme = dark ? 'dark' : 'light'
  root.dataset.size = settings.size
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim())
}

if (typeof window !== 'undefined') matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applySettings)
