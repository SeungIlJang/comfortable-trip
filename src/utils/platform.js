// 앱(스토어 설치본, Capacitor 웹뷰) 안인지. @capacitor/core를 읽기 전에도 쓸 수 있게 네이티브 셸이 넣는 다리 객체로 본다.
export function isStoreApp(win = globalThis.window) {
  return Boolean(win?.androidBridge || win?.webkit?.messageHandlers?.bridge || win?.Capacitor?.isNativePlatform?.())
}
