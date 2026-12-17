# Play 스토어에 올리기 전 확인과 등록 문구

2026-12-16에 확인한 결과다. 그래픽은 `store-assets/`에 있다.

- 그래픽 다시 만들기: `python scripts/store-graphics.py store-assets`
- 스크린샷 다시 찍기: `npm run dev` 상태에서 `node scripts/store-screenshots.mjs http://localhost:5193/ store-assets` (앱의 예시 여행으로 찍는다)

## 1. 확인 결과

| 항목 | 상태 | 내용 |
|---|---|---|
| 패키지 이름 | 확인 | `com.moduseries.comfortabletrip` (올린 뒤에는 바꿀 수 없다) |
| 버전 | 확인 | versionCode 2, versionName 1.1.0 (1.1.0: 다른 앱에서 열기·공유받기 추가, nativeApi 2) (`android/app/build.gradle`). 다시 올릴 때마다 versionCode를 1씩 올린다 |
| 대상 SDK | 확인 | targetSdk 36, compileSdk 36, minSdk 24 (Android 7.0 이상) |
| 릴리스 AAB 빌드 | 확인 | `cd android; ./gradlew bundleRelease` 성공 → `android/app/build/outputs/bundle/release/app-release.aab` (약 6MB) |
| 릴리스 서명 | **할 일** | 업로드 키가 아직 없다. 아래 2번. 다른 PC에서 GitHub로 소스를 받아 빌드하므로 키도 그 PC에서 만든다. 키 없이 만든 AAB는 Play Console이 받지 않는다 |
| 16KB 페이지 크기 | 해당 없음 | AAB에 네이티브 라이브러리(.so)가 없다 |
| 권한 | 확인 | INTERNET, POST_NOTIFICATIONS, RECEIVE_BOOT_COMPLETED, WAKE_LOCK, ACCESS_NETWORK_STATE, FOREGROUND_SERVICE(업데이트 플러그인의 WorkManager가 넣음. 유형을 선언한 포그라운드 서비스는 없어 Console 신고 대상 아님). 정확한 알람 권한은 뺐다. 위치·카메라·연락처·광고 ID 없음 |
| 백업 | 확인 | allowBackup=false, 기기 간 이전 제외 |
| 디버그 설정 | 확인 | 릴리스는 debuggable 아님. 시각을 고정하는 개발용 기능은 개발 빌드에서만 동작(`import.meta.env.DEV`) |
| 통신 | 확인 | https만(androidScheme https, cleartext 허용 없음). 업데이트 플러그인 통계 끔(`statsUrl: ''`, AAB 안의 capacitor.config.json에서 확인) |
| 개인정보처리방침 | 확인 | GitHub Pages에 게시됨: `https://seungiljang.github.io/comfortable-trip/privacy.html` (2026-12-16 응답 200). 문의처는 GitHub 저장소 SeungIlJang/comfortable-trip의 Issues |
| 스토어 그래픽 | 확인 | 아이콘 512, 그래픽 이미지 1024×500, 휴대전화 스크린샷 6장(1080×1920) |
| 실제 기기 실행 | **할 일** | 아직 한 번도 휴대폰에서 실행하지 않았다. 올리기 전에 `docs/DEVICE_CHECKS.md`를 따라 확인한다(특히 파일 가져오기, 알림, 파일로 저장, 뒤로 가기) |
| 라이브 업데이트 | 사이트 확인 | `ota/latest.json`과 번들 zip이 게시됨(응답 200, 크기 일치). 실제 기기에서 받는 것은 아직 확인하지 않았다 |
| 테스트 | 확인 | `npm test` 114개 통과 |

## 2. 업로드 키 만들기와 서명 (한 번만)

키와 비밀번호는 본인이 만들어 보관한다. 잃어버리면 Play Console에서 업로드 키 재설정을 요청해야 한다.

```powershell
keytool -genkeypair -v -keystore android\upload-keystore.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload
```

`android/keystore.properties`를 만든다(git에 올라가지 않게 `.gitignore`에 넣어 두었다).

```
storeFile=upload-keystore.jks
storePassword=(정한 비밀번호)
keyAlias=upload
keyPassword=(정한 비밀번호)
```

그다음 다시 빌드한다. 이 파일이 있으면 AAB가 자동으로 서명된다.

```powershell
npm run build
npx cap sync android
cd android; .\gradlew bundleRelease
```

Play Console에서는 "Play 앱 서명"을 켠다(기본값). 위 키는 업로드용이고 배포용 키는 Google이 보관한다.

## 3. Play Console에서 답할 것

| 항목 | 답 |
|---|---|
| 앱 카테고리 | 여행 및 지역정보 |
| 광고 포함 | 아니요 |
| 앱 액세스 권한 | 제한 없음(로그인 없음) |
| 콘텐츠 등급 설문 | 폭력·성적 내용·도박 등 모두 없음. **같이 쓰기를 넣은 뒤로는** 초대한 일행끼리 여행 내용을 같이 보고 고친다(모르는 사람과의 소통·공개 게시는 없음). 설문의 사용자 간 공유 문항을 다시 답한다 |
| 타겟층 | 만 13세 이상(어린이 대상 아님) |
| 데이터 보안: 수집하는 데이터 | 초대하지 않은 여행은 기기에만 있다. 초대한 여행은 기기에서 암호화(종단 간)해 서버에 두며 운영자가 읽을 수 없다. Play 도움말은 종단 간 암호화되어 개발자가 읽을 수 없는 데이터를 "수집"으로 보지 않는다고 안내하지만, **제출 전에 Play Console의 데이터 보안 도움말에서 다시 확인한다** |
| 데이터 보안: 공유하는 데이터 | 없음. "파일로 저장"은 사용자가 직접 고른 곳으로 건네는 것이라 공유에 해당하지 않는다 |
| 데이터 보안: 전송 중 암호화 | 예(https, 그리고 내용 자체도 기기에서 암호화) |
| 데이터 삭제 요청 방법 | 계정이 없어 해당 없음. 기기: 앱의 "여행 지우기" 또는 앱 삭제. 서버의 같이 쓰는 여행: 초대 화면의 "모두의 같이 쓰기 끝내기"(400일 동안 안 고치면 자동 삭제) |
| 광고 ID | 사용 안 함 |
| 정부 앱·금융·건강 | 해당 없음 |
| 개인정보처리방침 URL | `https://seungiljang.github.io/comfortable-trip/privacy.html` |

새 개인 개발자 계정이면 프로덕션 전에 비공개 테스트(테스터 12명, 14일)가 필요할 수 있다. 내부 테스트 트랙은 바로 올릴 수 있다.

## 4. 등록 문구

### 앱 이름 (30자 이내)

```
모두의 편안한여행 - AI 여행계획 확인
```

### 간단한 설명 (80자 이내)

```
AI와 짠 여행 계획을 가져와 살 것, 일정, 준비물을 한곳에서 확인하고 알림으로 챙겨요.
```

### 자세한 설명 (4,000자 이내)

```
AI와 대화하며 짠 여행 계획, 어디에 뒀는지 다시 찾기 번거로우셨죠?
계획을 이 앱으로 가져오면 언제 떠나는지, 무엇을 사야 하는지, 도착하면 뭘 해야 하는지, 준비물은 챙겼는지 한곳에서 보여 드리고 때맞춰 알려 드려요.

■ 이렇게 써요
1. 평소 쓰는 AI와 여행 계획을 다 짜요.
2. 앱의 "변환 프롬프트"를 복사해 그 AI에 붙여 넣어요.
3. AI가 준 파일이나 글을 앱으로 가져와요. 설명이 붙어 있어도 괜찮아요.

■ 홈: 지금 가장 먼저 할 것 하나
· 출발 전에는 D-day와 남은 준비, 여행 중에는 지금 할 일과 다음 일정을 맨 위에 크게 보여 드려요.

■ 살 것
· 항공권, 숙소, 교통패스, 입장권을 기한이 가까운 순서로. 한 번 눌러 "샀어요", 예약번호와 메모도 적어 둘 수 있어요.

■ 일정
· 날짜별 일정을 그곳의 현지 시각으로. 시간대가 다른 출발 공항 일정도 헷갈리지 않게 표시해요.
· A안·B안처럼 아직 못 정한 계획은 나란히 비교하고 골라요.

■ 지금 할 일과 따라 하기
· 여행지에서는 지금 일정, 남은 시간, 다음 일정을 큰 글자로.
· 교통카드 사기, 공항에서 시내 가기 같은 절차를 한 화면에 한 단계씩 따라 할 수 있어요.

■ 체크리스트
· 준비물과 출발 전 할 일. 안 한 것이 위에, 한 것은 아래로. 잘못 누르면 되돌릴 수 있어요.

■ 알림
· 구매 기한, 안 챙긴 준비물, 출발일 아침, 여행 중 아침 첫 일정을 알려 드려요. 시점은 설정에서 바꾸거나 끌 수 있어요.

■ 고치기와 다시 가져오기
· 앱에서 바로 고치고 넣을 수 있어요.
· AI에게 계획을 다시 고쳐 달라고 한 뒤 가져오면, 바뀐 것만 보여 드리고 산 것·체크·메모는 그대로 지켜요.
· 여행을 파일로 저장해 보관하거나 다른 휴대폰으로 옮길 수 있어요.

■ 보기 편하게
· 큰 글자, 높은 대비, 큰 버튼. 글자 크기와 밝은·어두운 화면을 고를 수 있어요.

■ 개인정보
· 회원가입, 로그인, 광고가 없어요.
· 여행 계획과 앱에서 적은 것은 이 기기에만 저장되고 어디로도 보내지 않아요.
· 앱은 AI를 부르지 않아요. 가져온 뒤에는 인터넷 없이 모든 기능이 동작해요.

■ 이용 안내
· 이 앱은 여행 계획을 만들어 주지 않아요. 가지고 있는 계획을 확인하고 챙기는 앱이에요.
· 예약과 결제는 앱에서 하지 않아요. 시각과 기한은 가져온 계획의 내용이니 중요한 것은 예약처에서 다시 확인해 주세요.
```

### 그래픽 (`store-assets/`)

| Play Console 항목 | 파일 | 규격 |
|---|---|---|
| 앱 아이콘 | `app-icon-512.png` | 512×512 PNG |
| 그래픽 이미지 | `feature-graphic-1024x500.png` | 1024×500 PNG, 투명 없음 |
| 휴대전화 스크린샷 | `phone-1-home.png` ~ `phone-6-guide.png` | 1080×1920 PNG (9:16), 6장 |

스크린샷의 여행은 앱 안의 "예시 여행"(교토·오사카)이다. 그래픽의 글꼴은 Noto Sans KR(SIL OFL 1.1), 그림은 직접 만든 앱 아이콘이다.
