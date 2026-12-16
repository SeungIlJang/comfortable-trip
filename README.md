# 모두의 편안한여행

AI로 짠 여행 계획을 정해진 형식(modu-trip)의 파일로 가져와서, 여행이 언제인지, 티켓은 샀는지,
도착하면 뭘 해야 하는지, 준비물은 챙겼는지를 한곳에서 확인하고 알려주는 앱이다. 앱 ID `com.moduseries.comfortabletrip`.

1. 여행 계획을 다 짠 뒤, 앱이 주는 "변환 프롬프트"를 자기 AI에 붙여 넣는다
2. AI가 계획을 modu-trip 형식의 JSON으로 바꿔 준다
3. 그 파일을 앱으로 가져오면 앱이 정리해서 보여주고, 체크하고, 알려준다

앱은 AI를 부르지 않는다. 서버·로그인·운영 비용이 없고, 모든 데이터는 기기에만 저장한다.
가져온 내용은 글자로만 다룬다(HTML로 그리거나 실행하지 않음, 링크는 http/https만).

## 실행

Node.js 22.12 이상이 필요하다(Vite 8). 이 PC의 기본 Node는 20.16이라 nvm으로 22를 쓴다.

```powershell
nvm use 22.18.0
npm install
npm run dev
npm test
npm run build
```

## 폴더

| 위치 | 내용 |
|---|---|
| `docs/TRIP_FORMAT.md` | 형식의 기준. 변환 프롬프트와 계획 수정용 프롬프트, appState, 검사 규칙 요약 |
| `docs/PLAN.md` | 구현 계획(단계, 저장 방식, 시간·알림 규칙) |
| `docs/DESIGN.md` | 디자인 방향, 토큰, 화면 구성 |
| `docs/LICENSES.md` | 쓴 자료와 라이선스 |
| `docs/STORE.md` | Play 스토어에 올리기 전 확인 결과, 서명 방법, Console 답변, 등록 문구. 그래픽은 `store-assets/` |
| `docs/DEVICE_CHECKS.md` | 실제 기기에서만 확인할 수 있는 것과 확인 방법 |
| `samples/` | 실제 변환 파일. `npm test`가 오류 없이 들어오는지 확인한다 |
| `src/import/` | 가져오기(다른 부분과 분리): `extract.js` 너그럽게 읽기, `validate.js` 엄격한 검사, `messages.js` 사람이 읽을 문구, `repairPrompt.js` 수정 요청 문구, `review.js` 요약·빈 값, `inbox.js`·`receive.js` 다른 앱의 열기·공유로 받기(Android는 `MainActivity`에 등록한 `TripInboxPlugin`), `index.js` 입구 |
| `src/time/zoned.js` | 시간대 계산(Intl, 라이브러리 없음) |
| `src/store/` | 저장(`storage.js`), 여행(`trips.js`), 화면 설정, 가져오기 임시 결과 |
| `src/styles/tokens.css` | 디자인 토큰 |

## 형식을 바꿀 때

1. `docs/TRIP_FORMAT.md`를 고친다
2. `npm run prompts` — 앱 안의 프롬프트(`src/import/prompts.generated.js`)를 문서에서 다시 만든다
3. 검사 규칙(`src/import/validate.js`)과 테스트를 고친다. `npm test`의 "[형식] 예시가 앱이 아는 칸만 쓰는지" 테스트가 문서와 검사기의 칸 목록이 어긋나면 알려준다
4. 칸을 더하기만 했으면 이전 파일도 "빠진 값"으로 들어온다. 뜻이 바뀌면 `version`을 올리고 옛 버전 읽기를 남긴다

## 다시 만드는 파일

- `npm run icons` — 아이콘을 더했을 때 (`scripts/build-icons.mjs`의 목록)
- `npm run fonts` — 글꼴 부분 파일 (`pip install fonttools brotli`, 원본 `fonts-src/NotoSansKR-VF.ttf`)
- `npm run licenses` — 라이브러리를 더했을 때 (`src/data/licenses.js`에 적은 뒤. 전문을 `public/licenses/`로)
- `npm run app-assets` — 앱 아이콘·시작 화면을 바꿀 때 (`scripts/build-app-assets.mjs`가 `resources/`를 그리고 Android·iOS 크기별로 만든다)

## 앱 (Android·iOS)

```powershell
npm run build
npx cap sync
```

- Android: `android/`. 이 PC에서는 `android/local.properties`의 `sdk.dir`가 `D:\AI\workspace\utilities\.android-sdk`를 가리킨다(다른 프로젝트가 받아 둔 SDK를 같이 씀).
  `cd android; ./gradlew assembleDebug` → `android/app/build/outputs/apk/debug/app-debug.apk`. GitHub에 올리면 `.github/workflows/android-apk.yml`이 같은 APK를 만든다.
- iOS: `ios/`. Mac의 Xcode에서 `ios/App/App.xcodeproj`를 열어 빌드한다(Swift Package Manager, CocoaPods 없음).
- 여행 자료: iOS는 `Library/NoCloud`(iCloud 백업 안 됨), Android는 앱 파일 폴더(백업·기기 간 이전 끔). 다른 기기로 옮길 때는 앱의 "파일로 저장".

## 앱 화면 업데이트 (라이브 업데이트)

스토어 앱은 실행할 때 `homepage`(package.json) 아래의 `ota/latest.json`을 읽고, 새 웹 번들이 있으면 zip을 받아 SHA-256을 확인한 뒤
홈 화면에 있으면 바로, 아니면 다음 실행 때 적용한다(`src/update/`). 받기만 하고 보내는 것은 없다. 업데이트 플러그인의 통계 전송은
`capacitor.config.ts`의 `statsUrl: ''`로 껐고 `autoUpdate: false`라 플러그인이 스스로 서버에 묻지도 않는다.

- 화면 안내(`src/components/UpdateBanner.vue`): 받는 동안 위쪽에 작은 띠("새 버전을 받는 중이에요 42%", 버전 a → b), 홈에서 바로 적용할 때는 화면을 덮는 "업데이트 중이에요"를 1.5초 보여 준 뒤 다시 연다. 다른 화면에 있었으면 "다음에 앱을 열 때 적용돼요" 토스트만 띄운다. 개발 서버에서는 콘솔에서 `__update.status = 'applying'`으로 띄워 볼 수 있다.
- 게시: `.github/workflows/deploy.yml`이 사이트를 GitHub Pages에 올리면서 앱용 번들(`dist-app`)을 `ota/`에 함께 올린다.
- 플러그인을 더하거나 빼는 등 앱 셸이 바뀌면 `package.json`의 `liveUpdate.nativeApi`를 올린다. 값이 다른 앱은 새 번들을 받지 않고 스토어 업데이트를 기다린다.
