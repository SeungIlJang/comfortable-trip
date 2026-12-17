# modu-trip 형식 (버전 1)

여행 계획을 앱이 읽는 JSON 형식이다. 사용자는 아래 "변환 프롬프트"를 자기 AI에 붙여 넣어
여행 계획을 이 형식으로 바꾼 뒤 앱으로 가져온다.

- 이 문서의 "변환 프롬프트"가 형식의 기준이다. 앱의 검사 규칙과 앱 안의 "프롬프트 복사"는
  이 문서와 같아야 한다. 앱 안의 프롬프트는 `npm run prompts`가 이 문서에서 그대로 옮기고,
  `npm test`가 둘이 같은지 확인한다.
- 형식을 바꾸면 `version`을 올리고, 옛 버전 파일을 읽는 처리를 앱에 남긴다.

## 변환 프롬프트

````text
여행 계획을 아래 형식의 JSON으로 변환해줘.
변환할 계획은 이 대화에서 만든 계획이거나, 내가 첨부하거나 붙여 넣은 문서다.
이 JSON은 여행 확인 앱이 읽어서 D-day, 살 티켓, 도착 후 할 일, 준비물 체크, 알림에 쓴다.
앱이 기계적으로 읽으므로 형식을 정확히 지켜야 한다.

[출력 방법]
- 파일을 만들 수 있으면 trip.json 파일로 준다. 없으면 JSON 코드 블록 하나로 준다
- JSON 앞뒤에 설명, 인사, 요약을 쓰지 않는다
- 중간에 끊기지 않게 한 번에 끝까지 출력한다. 주석(//)과 마지막 쉼표를 쓰지 않는다

[변환 원칙]
1. 계획에 있는 내용만 옮긴다. 없는 정보는 추측하지 말고 null로 둔다.
   단, 출발 전 준비물은 예외다. 아래 checklist 설명대로 계획의 일정에 꼭 필요한 것을 더한다
2. 이미 결정한 것은 최종 결정만 담는다. 비교표와 탈락한 선택지는 넣지 않는다.
   아직 결정하지 않은 것은 빼지 말고 decided를 false로 두고 후보를 candidates에 담는다
3. "A or B", "A 또는 B", "A나 B", "A 아니면 B"는 아직 고르지 않은 선택지다.
   장소·숙소·식당이면 그 항목의 candidates에, 하루 일정 전체가 갈리면 그날의 options(A안·B안)에 담는다.
   "/"와 쉼표는 선택지가 아니라 차례로 모두 하는 것이다. 각각 따로 일정(items)으로 넣는다.
   예: "마노르블랑 / 카멜리아힐 or 제주동백수목원 / 비자림"은 마노르블랑, (카멜리아힐과 제주동백수목원 중 하나), 비자림의 세 일정이다
4. 확실하지 않거나 계획 안에서 서로 어긋나는 내용은 값을 비우고 review에 질문으로 적는다
5. 여권번호, 카드번호, 주민등록번호는 계획에 있어도 넣지 않는다
6. 글은 한국어로, 앱 화면에서 한눈에 읽히게 짧게 쓴다. 여행지에서 보고 따라 할 수 있어야 한다
7. 아래 [형식]에 적힌 값(김포, 교토, 여권 등)은 모양을 보여주는 예시다. 계획에 없으면 옮기지 않는다

[표기 규칙]
- 날짜: "YYYY-MM-DD" (예: "2027-03-18")
- 시각: "HH:MM" 24시간제, 그 장소의 현지 시각. 시각이 없으면 null. 24:00 이상은 쓰지 않는다
- 자정을 넘는 일정: endTime이 time보다 이르면 다음 날 끝나는 것으로 읽는다.
  자정이 지나서 시작하는 일정은 다음 날짜의 days에 넣는다
- 시간대: IANA 이름 (예: "Asia/Seoul", "Asia/Tokyo")
- 금액: amount는 숫자만, currency는 "KRW", "JPY" 같은 통화 코드.
  "900~1,100엔"처럼 범위면 amount에 작은 값, amountMax에 큰 값. 범위가 아니면 amountMax는 null
- 링크: links에 { "title": "무슨 링크인지", "url": "https://..." }. http와 https 주소만. 없으면 []
- id: 영문 소문자와 숫자, 하이픈만 쓴다. 파일 안에서 겹치지 않게 한다
  (예약 b1, b2 … / 일정 d1-1, d1-2 … / 가이드 g1, 단계 g1-s1 … / 체크리스트 c1 …)
- source: 그 항목의 근거가 된 원문 구절을 30자 이내로 그대로 옮긴다. 없으면 null

[형식]
{
  "format": "modu-trip",
  "version": 1,
  "trip": {
    "title": "여행 제목",
    "startDate": "YYYY-MM-DD",
    "endDate": "YYYY-MM-DD",
    "homeTimezone": "Asia/Seoul",
    "travelers": 2,
    "destinations": [
      { "id": "kyoto", "name": "교토", "country": "일본", "timezone": "Asia/Tokyo",
        "startDate": "YYYY-MM-DD", "endDate": "YYYY-MM-DD" }
    ]
  },
  "bookings": [
    {
      "id": "b1",
      "type": "flight",
      "title": "김포 → 간사이",
      "provider": "항공사·업체 이름",
      "decided": true,
      "candidates": [],
      "start": { "place": "김포공항", "date": "YYYY-MM-DD", "time": "HH:MM", "timezone": "Asia/Seoul" },
      "end":   { "place": "간사이공항", "date": "YYYY-MM-DD", "time": "HH:MM", "timezone": "Asia/Tokyo" },
      "purchase": {
        "status": "todo",
        "deadline": "YYYY-MM-DD",
        "where": "어디서 어떻게 사는지 한 줄",
        "url": null
      },
      "price": { "amount": 0, "amountMax": null, "currency": "KRW", "per": "person" },
      "confirmation": null,
      "notes": "알아둘 점 한두 줄",
      "guideId": null,
      "links": [],
      "source": "원문 구절"
    }
  ],
  "days": [
    {
      "date": "YYYY-MM-DD",
      "title": "그날의 제목",
      "destinationId": "kyoto",
      "options": [],
      "items": [
        {
          "id": "d1-1",
          "time": "HH:MM",
          "endTime": null,
          "timezone": null,
          "title": "할 일 한 줄",
          "place": "장소",
          "address": null,
          "detail": "자세한 설명. 없으면 null",
          "option": null,
          "candidates": [],
          "bookingId": "b1",
          "guideId": null,
          "links": [],
          "source": "원문 구절"
        }
      ]
    }
  ],
  "guides": [
    {
      "id": "g1",
      "title": "간사이공항 → 교토 숙소",
      "when": "언제 보는 안내인지 한 줄 (예: 간사이공항 도착 직후)",
      "date": "YYYY-MM-DD",
      "links": [],
      "steps": [
        { "id": "g1-s1", "title": "단계 제목", "detail": "따라 할 수 있게 구체적으로",
          "sign": null, "links": [] }
      ]
    }
  ],
  "checklist": [
    { "id": "c1", "group": "준비물", "title": "여권", "note": null, "due": null, "done": false }
  ],
  "notes": [
    { "title": "제목", "text": "위 어디에도 들어가지 않는 참고 내용" }
  ],
  "review": [
    { "ref": "b2", "question": "확인이 필요한 내용을 질문으로", "options": [] }
  ]
}

[항목별 설명]
- trip
  - travelers: 인원. 계획에 없으면 null
  - destinations: 머무는 도시를 방문 순서대로
- bookings: 돈을 내고 예약하거나 사야 하는 모든 것. 항공권, 숙소, 렌터카, 배편, 열차·버스표,
  교통패스, 교통카드, 입장권, 체험·투어, 식당 예약 등
  - type: "flight", "lodging", "car", "ferry", "train", "bus", "pass", "ticket",
    "activity", "restaurant", "other" 중 하나
  - start, end: 항공·배·열차는 출발과 도착, 숙소는 체크인과 체크아웃,
    렌터카는 인수와 반납, 입장권·패스·체험은 사용 시작과 끝. 끝이 없으면 end는 null
  - decided: 어느 것으로 할지 정했으면 true. 숙소나 식당을 아직 고르지 않았으면 false로 두고
    title은 "1일차 숙소"처럼 무엇인지 알 수 있게, provider는 null로 쓴다
  - candidates: 아직 정하지 않았을 때의 후보. [{ "name": "후보 이름", "note": "특징. 없으면 null" }].
    정했으면 빈 배열 []
  - purchase.status: 계획에 이미 샀다고(예약했다고) 적혀 있으면 "done", 사야(예약해야) 한다고 적혀 있으면 "todo",
    미리 하지 않고 현장에서 한다고 적혀 있으면(예약 없이 가는 식당, 현장 구매 입장권) "onsite",
    알 수 없으면 "unknown"
  - purchase.deadline: 언제까지 사야 하는지. 계획에 없으면 null
  - price.per: "person"(1인 금액), "total"(전체 금액), 알 수 없으면 null.
    금액 자체가 없으면 price를 null로
  - confirmation: 예약번호. 계획에 없으면 null
  - guideId: 사는 방법이나 쓰는 방법을 단계별로 안내하는 가이드가 있으면 그 id, 없으면 null
  - links: 예약·구매 페이지, 공식 안내, 지도 경로처럼 그 예약에 관한 링크
- days: 여행 첫날부터 마지막 날까지 하루도 빠짐없이, 날짜순으로
  - options: 그날 계획이 A안·B안처럼 둘 이상으로 나뉘어 있고 아직 고르지 않았을 때만 쓴다.
    [{ "id": "a", "title": "A안. 이름", "condition": "어떤 경우에 고르는지. 없으면 null" }].
    나뉘어 있지 않으면 빈 배열 []
  - items: 시간순. 시각을 모르는 일정은 time을 null로 두고 계획에 나온 순서를 지킨다
  - option: 그 일정이 속한 안의 id. 어느 안에서나 하는 일정이거나 안이 없는 날이면 null.
    안이 있는 날은 안마다 하루 전체 일정을 따로 적는다(겹치는 일정도 안마다 적는다)
  - timezone: 그날 destinationId의 시간대와 다른 곳에서 하는 일정(출발 공항, 귀국 공항 등)만
    그곳의 시간대를 적는다. 같으면 null
  - address: 주소가 계획에 있으면 적는다. 없으면 null
  - candidates: 갈 곳을 아직 정하지 않았을 때의 후보. 형태는 bookings의 candidates와 같다.
    정했으면 빈 배열 []
  - bookingId: 그 일정에서 쓰는 예약이 있으면 그 id, 없으면 null
  - guideId: 그 일정에서 따라 할 단계별 안내가 있으면 그 id, 없으면 null
- guides: 순서대로 따라 해야 하는 안내. 공항에서 숙소 가는 법, 표 사는 법,
  환승 방법, 체크인 절차 등
  - 한 단계에는 한 가지 행동만 담는다
  - 타는 곳, 노선 이름, 내릴 역, 소요 시간, 요금처럼 현장에서 필요한 정보를 빠뜨리지 않는다
  - sign: 그 단계에서 찾아야 할 표지판·역 이름을 현지 글자 그대로 (예: "関西空港駅"). 없으면 null
  - date: 특정한 날에 쓰는 안내면 그 날짜, 아니면 null
  - links: 공식 안내, 지도 경로처럼 그 가이드나 단계에서 열어 볼 링크
- checklist
  - group: "준비물", "출발 전 할 일", "예약·구매", "현지에서 할 일" 중 하나
  - bookings에 넣은 구매 항목은 여기에 다시 넣지 않는다
  - 계획에 적힌 준비물과 할 일은 모두 넣는다
  - 계획에 준비물이 없거나 빠진 것이 있으면, 계획의 일정에 꼭 필요한 출발 전 준비물을 "준비물" group으로 더한다.
    예: 비행기 → 신분증, 렌터카 → 운전면허증, 겨울 산행 → 아이젠·방한 장갑, 온천·수영 → 수영복, 해외 → 여권·충전 어댑터.
    계획에 없이 더한 항목은 note에 "추천: 이유"를 짧게 쓴다 (예: "추천: 한라산 영실코스"). 일정과 상관없는 일반 물건은 넣지 않는다
  - note: 어디서, 언제부터 하는지 같은 한 줄 (예: "간사이공항에서", "2월 16일부터 가능"). 없으면 null
  - due: 기한이 있으면 날짜, 없으면 null
  - done: 계획에 이미 했다고 적혀 있을 때만 true
- notes: 교통비 합계, 주의사항, 연락처처럼 위 항목에 들어가지 않는 내용
- review: 사용자가 확인해야 할 것. 없으면 빈 배열 []
  - ref: 질문이 가리키는 항목의 id. 여행 전체에 관한 것이면 "trip"
  - options: 몇 가지 중 하나를 고르는 질문이면 그 선택지를 짧게 (예: ["택시", "버스"]). 아니면 빈 배열 [].
    숙소·식당·갈 곳의 후보는 여기가 아니라 그 항목의 candidates에 담는다
- 계획에 해당 내용이 없는 부분(예: guides)은 빈 배열 []로 둔다. 항목 이름 자체를 빼지 않는다

[출력 전에 스스로 확인]
- 모든 날짜가 trip의 startDate와 endDate 사이에 있는가 (구매 기한과 체크리스트 기한은 예외)
- days에 빠진 날이 없는가
- bookingId와 guideId가 실제로 있는 id를 가리키는가
- id가 겹치지 않는가
- option이 그날의 options에 있는 id를 가리키는가
- 아직 정하지 않은 숙소·식당·코스가 빠지지 않고 candidates나 options로 들어갔는가
- "/"나 쉼표로 이어진 장소를 후보로 묶지 않았는가. 후보는 or·또는으로 이어진 것만이다
- 계획에 나온 살 것, 예약할 것이 bookings에 모두 들어갔는가
- 계획의 체크리스트 항목이 모두 들어갔는가
- 일정에 꼭 필요한 출발 전 준비물이 checklist에 있는가
- JSON 문법이 맞는가
````

## 계획 수정용 프롬프트

앱에서 내보낸 파일을 AI에게 주고 계획을 고칠 때 쓴다. 앱 안의 "계획 수정용 프롬프트 복사"와 같다.

````text
첨부하거나 아래에 붙인 JSON은 여행 확인 앱에서 내보낸 내 여행 계획이다. 형식 이름은 modu-trip 버전 1이다.
이 계획을 내가 말하는 대로 고쳐서, 같은 형식의 JSON 전체로 다시 줘.
앱은 이 파일을 다시 가져올 때 id로 항목을 맞춰 바뀐 것만 반영한다. 그래서 아래 규칙을 꼭 지켜야 한다.

[고칠 내용]
(여기에 고칠 내용을 적는다. 예: 둘째 날 오전 일정을 아라시야마로 바꾸고, 그에 맞게 교통 안내도 고쳐줘)

[규칙]
1. 내가 고쳐 달라고 한 것과, 그 때문에 함께 바뀌어야 하는 것만 바꾼다. 나머지는 글자 하나도 바꾸지 않는다
2. 이미 있는 항목의 id는 절대 바꾸지 않는다. 내용이 바뀌어도 같은 항목이면 같은 id를 쓴다
3. 새 항목에는 파일 안의 어떤 id와도 겹치지 않는 새 id를 붙인다 (예: 마지막이 b7이면 b8)
4. 없어진 항목은 지운다. 지운 항목의 id를 다른 항목에 다시 쓰지 않는다
5. purchase.status, confirmation, checklist의 done은 내가 앱에서 적은 값이다.
   내가 바꿔 달라고 하지 않았으면 그대로 둔다
6. 후보 중 하나로 정하라고 하면 decided를 true로, candidates를 []로 바꾸고 title과 provider를 정한 것으로 쓴다.
   A안·B안 중 하나로 정하라고 하면 그날의 options를 []로, 고른 안 일정의 option을 null로 바꾸고 다른 안의 일정은 지운다
7. appState는 앱이 쓰는 칸이다. 읽지도 고치지도 말고 그대로 둔다
8. 형식 규칙은 처음 변환할 때와 같다: 날짜 "YYYY-MM-DD", 시각 "HH:MM"(그 장소의 현지 시각, 없으면 null),
   시간대는 IANA 이름, id는 영문 소문자·숫자·하이픈, 확실하지 않은 것은 값을 비우고 review에 질문으로 적는다
9. review에는 이번 수정으로 생긴 확인 사항만 남긴다. 이미 답한 질문은 지운다

[출력 방법]
- 파일을 만들 수 있으면 trip.json 파일로 준다. 없으면 JSON 코드 블록 하나로 준다
- JSON 앞뒤에 설명을 쓰지 않는다. 무엇이 바뀌었는지는 앱이 비교해서 보여준다
- 중간에 끊기지 않게 한 번에 끝까지 출력한다. 주석(//)과 마지막 쉼표를 쓰지 않는다
````

## 앱이 쓰는 칸: appState

앱에서 내보낸 파일에만 있다. AI가 변환할 때는 만들지 않는다. 내보낸 파일을 다시 가져오면 앱의 상태가 그대로 돌아오게 하는 칸이다.
산 것, 체크한 것, 예약번호는 원래 칸(`purchase.status`, `checklist[].done`, `confirmation`)에 쓰고, 그 밖의 것만 여기에 둔다.

```json
"appState": {
  "app": "com.moduseries.comfortabletrip",
  "tripId": "앱이 붙인 여행 id",
  "exportedAt": "2027-03-01T10:00:00.000Z",
  "memos": { "b5": "사용자가 적은 메모" },
  "guideProgress": { "g3": ["g3-s1", "g3-s2"] },
  "added": ["b9", "c5"],
  "edited": ["b5.purchase.deadline", "d1-5.time"],
  "reviewDone": ["b1", "d1-5"],
  "reviewAnswers": { "d2-3": "택시" },
  "chosenOptions": { "2027-03-19": "a" }
}
```

- `tripId`: 같은 여행인지 알아보는 값. 다시 가져올 때 이 값이 같은 여행이 있으면 그 여행에 합친다.
  없으면(처음 변환한 파일) 제목과 날짜가 겹치는 여행을 찾아 합칠지 새로 추가할지 묻는다
- `memos`: 예약에 적은 메모
- `guideProgress`: 가이드별로 끝낸 단계 id
- `added`: 앱에서 직접 추가한 항목 id. 다시 가져올 때 새 파일에 없어도 지우지 않는다
- `edited`: 앱에서 직접 고친 칸(`항목 id.칸 이름`, 일정을 다른 날로 옮기면 `id.@day`). 기록용이다.
  다시 가져올 때 앱은 마지막으로 가져온 파일과 지금 값을 비교해 고친 칸을 알아내고, 새 파일도 그 칸을 다르게 바꿨을 때만 어느 쪽을 쓸지 묻는다
- `reviewDone`: 해결했다고 표시한 review 질문의 ref (ref가 없는 질문은 `q:` + 질문 글). 후보를 골라서 답한 질문은 적지 않는다
- `reviewAnswers`: review 질문의 options 중에서 고르거나 직접 적은 답(reviewDone과 같은 이름 → 답). 답이 있으면 해결한 질문이다
- `chosenOptions`: A안·B안이 있는 날에 고른 안(날짜 → 안 id). 고르지 않은 날은 없다. 파일의 options와 일정은 지우지 않는다

## 검사 규칙 요약

앱(`src/import/validate.js`)이 가져올 때 하는 일이다. 테스트가 규칙마다 통과와 실패를 확인한다.

- **가져올 수 없음**: JSON이 아님, 중간에 끊김, `format`이 `modu-trip`이 아님, 앱이 모르는 `version`.
  코드 블록 표시, JSON 앞뒤의 설명 문장, 주석, 마지막 쉼표는 걸러내고 읽는다
- **틀린 값**: 규칙에 맞지 않는 값. 예: 시각 `25:10`, 없는 날짜 `2027-02-30`, 모르는 시간대, 정해진 목록에 없는 type·status·group,
  http/https가 아닌 링크, 없는 id를 가리키는 bookingId·guideId·option, 겹치는 id.
  앱은 그 값을 비우거나 고친 뒤 가져올 수 있고, AI에게 줄 수정 요청 문구를 만든다
- **확인 필요**: 값은 그대로 두지만 이상한 것. 여행 기간 밖의 날짜, 시간순이 아닌 일정, 빠진 날, 끝이 시작보다 이른 기간,
  30자를 넘는 source, 카드번호·주민등록번호처럼 보이는 글
- **빠진 값**: 없어도 되는 칸이 빠짐(예: 이전 문서로 변환한 파일의 `decided`, `links`). 빈 값으로 채운다
