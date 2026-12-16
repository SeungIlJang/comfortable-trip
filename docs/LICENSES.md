# 사용 자료와 라이선스

모두 상업적 이용이 가능한 자료만 쓴다. 새 라이브러리·글꼴·아이콘·이미지를 넣으면 이 표에 먼저 적는다.

| 이름 | 출처 | 라이선스 | 사용 위치 |
|---|---|---|---|
| Vue 3.5 | https://github.com/vuejs/core | MIT | 화면 |
| vue-router 4.6 | https://github.com/vuejs/router | MIT | 화면 이동 |
| Vite 8.4 | https://github.com/vitejs/vite | MIT | 빌드. 앱에는 들어가지 않음 |
| @vitejs/plugin-vue 6.1 | https://github.com/vitejs/vite-plugin-vue | MIT | Vue 빌드 연결. 앱에는 들어가지 않음 |
| Capacitor (@capacitor/core, @capacitor/cli) 8.7 | https://github.com/ionic-team/capacitor | MIT | 앱 셸. cli는 빌드 도구 |
| @capacitor/android, @capacitor/ios 8.7 | https://github.com/ionic-team/capacitor | MIT | Android·iOS 앱 (`android/`, `ios/`) |
| @capacitor/app 8.1 | https://github.com/ionic-team/capacitor-plugins | MIT | Android 뒤로 가기 |
| @capacitor/filesystem 8.1 | https://github.com/ionic-team/capacitor-plugins | MIT | 앱에서 여행을 앱 데이터 폴더에 저장 |
| @capacitor/app-launcher 8.0 | https://github.com/ionic-team/capacitor-plugins | MIT | 링크를 기기의 브라우저로 열기 |
| @capacitor/local-notifications 8.3 | https://github.com/ionic-team/capacitor-plugins | MIT | 기기 알림 예약 |
| @capacitor/preferences 8.0 | https://github.com/ionic-team/capacitor-plugins | MIT | 설정 저장 |
| @capacitor/share 8.0 | https://github.com/ionic-team/capacitor-plugins | MIT | 내보낸 여행 파일을 기기의 공유 창으로 건네기 |
| @capgo/capacitor-updater 8.54 | https://github.com/Cap-go/capacitor-updater | MPL-2.0 (파일을 고치지 않고 그대로 씀. 고치면 그 파일의 소스를 공개해야 한다) | 앱의 웹 번들 업데이트. 통계 전송은 끔(`statsUrl: ''`) |
| @capacitor/assets 4.0 | https://github.com/ionic-team/capacitor-assets | MIT | 아이콘·시작 화면 크기별로 만들기(빌드 도구, 안의 sharp 포함). 앱에는 들어가지 않음 |
| TypeScript 5.9 | https://github.com/microsoft/TypeScript | Apache-2.0 | Capacitor 설정 파일 타입. 앱에는 들어가지 않음 |
| Tabler Icons 3.59 (@tabler/icons) | https://github.com/tabler/tabler-icons | MIT (`licenses/Tabler-Icons-MIT.txt`) | 선 아이콘 70개를 `scripts/build-icons.mjs`로 `src/components/icons.generated.js`에 옮겨 씀 |
| Noto Sans KR (가변 글꼴) | https://github.com/google/fonts/tree/main/ofl/notosanskr | SIL Open Font License 1.1 (`licenses/Noto-Sans-KR-OFL.txt`) | 모든 글자. `scripts/subset-fonts.py`로 줄여 `public/fonts/`에 넣음. 원본은 모두의 팔자 프로젝트의 `fonts-src/`에서 복사 |
| fonttools | https://github.com/fonttools/fonttools | MIT | 글꼴 줄이기(빌드 도구). 앱에는 들어가지 않음 |

직접 만든 것: 빈 상태 그림(`public/assets/empty-trip.svg`), 앱 아이콘·시작 화면(`scripts/build-app-assets.mjs`가 그림. 비행기 모양은 Tabler Icons의 plane, 알림 아이콘도 같음), 화면 디자인과 색. 인터넷의 사진이나 다른 앱의 화면은 쓰지 않았다.

예시 여행(`samples/japan-2027-03.trip.json`)은 사용자가 자기 여행 계획을 변환한 파일이다. 앱 안의 "예시 여행"은 이 파일의 날짜를 오늘부터 2주 뒤로 옮겨 보여준다.

앱 안의 "설정 → 사용한 자료와 라이선스" 화면은 `src/data/licenses.js`를 보여 주고, 전문은 `npm run licenses`가 `public/licenses/`에 옮긴 글 파일이다.
`tests/licenses.test.js`가 package.json의 dependencies가 모두 이 문서와 앱 목록에 있는지, 라이선스가 설치된 패키지와 같은지, 전문 파일이 있는지 확인한다.
