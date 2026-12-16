// 앱에 들어가는 자료와 라이선스(앱의 "사용한 자료와 라이선스" 화면). docs/LICENSES.md와 같은 내용이다.
// 전문(file)은 scripts/copy-licenses.mjs가 public/licenses/에 넣는다. tests/licenses.test.js가 빠진 것이 없는지 본다.
export const LICENSES = [
  { name: 'Vue', package: 'vue', license: 'MIT', use: '화면', url: 'https://github.com/vuejs/core' },
  { name: 'Vue Router', package: 'vue-router', license: 'MIT', use: '화면 이동', url: 'https://github.com/vuejs/router' },
  { name: 'Capacitor', package: '@capacitor/core', license: 'MIT', use: '앱 셸', url: 'https://github.com/ionic-team/capacitor' },
  { name: 'Capacitor Android', package: '@capacitor/android', license: 'MIT', use: 'Android 앱', url: 'https://github.com/ionic-team/capacitor' },
  { name: 'Capacitor iOS', package: '@capacitor/ios', license: 'MIT', use: 'iOS 앱', url: 'https://github.com/ionic-team/capacitor' },
  { name: '@capacitor/app', package: '@capacitor/app', license: 'MIT', use: 'Android 뒤로 가기', url: 'https://github.com/ionic-team/capacitor-plugins' },
  { name: '@capacitor/app-launcher', package: '@capacitor/app-launcher', license: 'MIT', use: '링크를 기기 브라우저로 열기', url: 'https://github.com/ionic-team/capacitor-plugins' },
  { name: '@capacitor/filesystem', package: '@capacitor/filesystem', license: 'MIT', use: '여행 저장', url: 'https://github.com/ionic-team/capacitor-plugins' },
  { name: '@capacitor/local-notifications', package: '@capacitor/local-notifications', license: 'MIT', use: '알림', url: 'https://github.com/ionic-team/capacitor-plugins' },
  { name: '@capacitor/preferences', package: '@capacitor/preferences', license: 'MIT', use: '설정 저장', url: 'https://github.com/ionic-team/capacitor-plugins' },
  { name: '@capacitor/share', package: '@capacitor/share', license: 'MIT', use: '여행 파일 건네기', url: 'https://github.com/ionic-team/capacitor-plugins' },
  { name: 'Capacitor Updater', package: '@capgo/capacitor-updater', license: 'MPL-2.0', use: '앱 화면 업데이트(파일을 고치지 않고 씀)', url: 'https://github.com/Cap-go/capacitor-updater' },
  { name: 'Tabler Icons', package: '@tabler/icons', license: 'MIT', use: '아이콘', url: 'https://github.com/tabler/tabler-icons', file: 'Tabler-Icons-MIT.txt' },
  { name: 'Noto Sans KR', package: null, license: 'SIL Open Font License 1.1', use: '글꼴', url: 'https://github.com/google/fonts/tree/main/ofl/notosanskr', file: 'Noto-Sans-KR-OFL.txt' }
]

export const licenseFile = entry => entry.file ?? `${entry.package.replace(/^@/, '').replace(/\//g, '-')}.txt`
