import type { CapacitorConfig } from '@capacitor/cli'

// 모두의 팔자의 설정을 따랐다. 광고·로그인·분석 플러그인은 없다.
const PLUGINS = [
  '@capacitor/app',
  '@capacitor/app-launcher',
  '@capacitor/filesystem',
  '@capacitor/local-notifications',
  '@capacitor/preferences',
  '@capacitor/share',
  '@capgo/capacitor-updater'
]

const config: CapacitorConfig = {
  appId: 'com.moduseries.comfortabletrip',
  appName: '모두의 편안한여행',
  webDir: 'dist',
  backgroundColor: '#F7F4EC',
  server: { androidScheme: 'https' },
  android: { includePlugins: PLUGINS },
  ios: { includePlugins: PLUGINS },
  plugins: {
    // 새 웹 번들은 앱이 직접 확인해 받는다(src/update/index.js). 플러그인이 스스로 서버에 묻지 않게 autoUpdate를 끄고,
    // 기본값이면 Capgo 서버로 가는 통계(업데이트 기록, 앱 오류 등)는 statsUrl을 비워 보내지 않는다.
    CapacitorUpdater: { autoUpdate: false, statsUrl: '' },
    // 알림 아이콘(android/app/src/main/res/drawable/ic_stat_trip.xml)과 색
    LocalNotifications: { smallIcon: 'ic_stat_trip', iconColor: '#1D3B6E' }
  }
}

export default config
