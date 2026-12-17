# 같이 쓰기 (초대하기)

여행 하나를 일행과 같이 보고 같이 고치는 기능이다. 로그인이 없고, 초대 코드 하나로 묶인다.

## 원칙이 바뀐 곳

처음 원칙은 "서버 없음", "모든 데이터는 기기에만"이었다. 같이 쓰기를 넣으면서 이렇게 바뀌었다.

1. 서버는 같이 쓰기용 하나뿐이다. 로그인·AI 호출은 여전히 없다
2. **초대한 여행만** 기기 밖으로 나간다. 나가는 것은 기기에서 암호화한 글이라 서버와 운영자가 읽을 수 없다. 초대하지 않은 여행은 지금처럼 기기에만 있다
3. 인터넷 없이 모든 기능이 동작한다(그대로). 같이 쓰는 여행도 기기에 저장되어 있고, 오프라인에서 고친 것은 연결되면 올라간다
4. 서버에서 받은 여행도 파일을 가져올 때와 같은 검사(validateTrip)를 거쳐 글자로만 다룬다

## 구조

| 부분 | 위치 | 하는 일 |
|---|---|---|
| 서버 | `worker/src/index.js` (Cloudflare Worker + D1) | 방마다 암호화된 글 하나와 판 번호(rev)를 보관한다. 판 번호가 맞을 때만 덮어쓰고, 어긋나면 지금 값을 돌려준다 |
| 초대 코드·암호화 | `src/sync/code.js` | 코드 16자(80비트)에서 방 id, 토큰, AES-GCM 키를 한 방향으로 만든다. 키와 코드는 서버로 가지 않는다 |
| 같이 쓸 것 가르기 | `src/sync/payload.js` | 같이: 여행 내용, 메모, 고른 안, 질문 답. 각자: 준비물 체크, 가이드 진행, 알림 설정 |
| 합치기 | `src/sync/merge3.js` | 마지막으로 같았던 값을 기준으로, 한쪽만 바꾼 칸은 바꾼 쪽을 쓴다. id가 있는 목록은 항목마다 합친다. 같은 칸을 둘 다 바꿨으면 나중에 올린 쪽이 남는다 |
| 맞추는 순서 | `src/sync/engine.js` | 바꾼 것이 있으면 올리고(어긋나면 받아서 합친 뒤 다시), 없으면 판 번호만 물어본다 |
| 언제 맞추나 | `src/sync/index.js` | 고친 직후(1.2초 뒤), 앱을 다시 볼 때, 인터넷이 돌아올 때, 앱이 보이는 동안 15초마다 |
| 초대 페이지 | `public/join.html`, `public/join.js` | ① 앱 설치하기 ② 일정 같이 보기(앱 열기) ③ 코드. 코드는 주소의 # 뒤라 GitHub로 가지 않는다 |
| 앱 열기 링크 | `android/.../AndroidManifest.xml`, `src/sync/links.js` | `com.moduseries.comfortabletrip://join?code=…`를 받아 참여 화면으로 |

아직 없는 것: 앱이 꺼져 있을 때의 반영(일행이 일정을 바꿔도 내 앱을 열기 전에는 내 알림이 옛 시각으로 울린다). 필요하면 FCM으로 2단계에서.

## 서버 올리기

2026-12-17에 올렸다: `https://comfortable-trip-sync.season-masil.workers.dev` (D1 `comfortable-trip-sync`, APAC). 아래는 다시 만들 때의 순서다.
서버 코드를 고치면 `worker` 폴더에서 `npx wrangler deploy`만 다시 하면 된다.

Cloudflare 계정으로 로그인해야 해서 직접 한다. 계정 비밀번호나 API 토큰은 저장소에 넣지 않는다.

```powershell
cd worker
npx wrangler login
npx wrangler d1 create comfortable-trip-sync
```

마지막 명령이 알려 주는 `database_id`를 `worker/wrangler.jsonc`의 `REPLACE_WITH_D1_ID` 자리에 넣는다. 이어서:

```powershell
npx wrangler d1 migrations apply comfortable-trip-sync --remote
npx wrangler deploy
```

`deploy`가 알려 주는 주소(`https://comfortable-trip-sync.<계정>.workers.dev`)를 `package.json`의 `"syncUrl"`에 넣고 push하면
사이트와 OTA에 반영되어 앱의 초대하기가 켜진다. `syncUrl`이 비어 있는 동안에는 초대 화면에 "서버가 아직 준비되지 않았어요"가 나온다.

## 개발할 때

```powershell
node worker/dev/server.mjs
```

배포하는 것과 같은 서버 코드를 메모리 DB로 돌린다(끄면 내용이 사라진다). 개발 서버(vite)는 `/sync-api`를 이 서버로 넘긴다.
기기 두 대 역할은 `http://localhost:5193`과 `http://[::1]:5193`처럼 주소가 다른 두 창으로 한다(저장소가 따로다).

## 스토어 공개 때 바꿀 것

- 앱을 받는 곳: `src/sync/index.js`의 `INSTALL_URL`과 `public/join.html`·`public/join.js`의 주소(지금은 내부 테스트 링크)
- 앱 열기 링크는 versionCode 3부터 된다(AndroidManifest의 intent-filter). 그 전 버전은 코드를 직접 넣는다
- iOS: `ios/App/App/Info.plist`에 URL 스킴(`com.moduseries.comfortabletrip`)을 더해야 링크로 열린다. 아직 넣지 않았다
