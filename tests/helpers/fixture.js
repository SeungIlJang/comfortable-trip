// 형식의 모든 칸을 갖춘 올바른 여행. 규칙 테스트는 이것을 하나씩 망가뜨려 본다.
export function validDoc() {
  return {
    format: 'modu-trip',
    version: 1,
    trip: {
      title: '파리 2박 3일',
      startDate: '2027-03-27',
      endDate: '2027-03-29',
      homeTimezone: 'Asia/Seoul',
      travelers: 2,
      destinations: [
        { id: 'paris', name: '파리', country: '프랑스', timezone: 'Europe/Paris', startDate: '2027-03-27', endDate: '2027-03-29' }
      ]
    },
    bookings: [
      {
        id: 'b1', type: 'flight', title: '인천 → 파리', provider: '항공사', decided: true, candidates: [],
        start: { place: '인천공항', date: '2027-03-27', time: '10:30', timezone: 'Asia/Seoul' },
        end: { place: '샤를드골공항', date: '2027-03-27', time: '16:00', timezone: 'Europe/Paris' },
        purchase: { status: 'done', deadline: null, where: '항공사 홈페이지', url: 'https://example.com/air' },
        price: { amount: 1200000, amountMax: null, currency: 'KRW', per: 'person' },
        confirmation: 'ABC123', notes: '위탁 수하물 23kg', guideId: null, links: [], source: '인천 10:30 출발'
      },
      {
        id: 'b2', type: 'lodging', title: '1일차 숙소', provider: null, decided: false,
        candidates: [{ name: '호텔 A', note: '역 앞' }, { name: '호텔 B', note: null }],
        start: { place: null, date: '2027-03-27', time: null, timezone: 'Europe/Paris' },
        end: { place: null, date: '2027-03-29', time: null, timezone: 'Europe/Paris' },
        purchase: { status: 'todo', deadline: '2027-03-01', where: '예약 사이트', url: null },
        price: { amount: 150, amountMax: 200, currency: 'EUR', per: 'total' },
        confirmation: null, notes: null, guideId: 'g1', links: [{ title: '예약 페이지', url: 'https://example.com/hotel' }], source: null
      }
    ],
    days: [
      {
        date: '2027-03-27', title: '도착', destinationId: 'paris', options: [],
        items: [
          { id: 'd1-1', time: '08:00', endTime: null, timezone: 'Asia/Seoul', title: '인천공항 도착', place: '인천공항', address: null, detail: null, option: null, candidates: [], bookingId: 'b1', guideId: null, links: [], source: null },
          { id: 'd1-2', time: '10:30', endTime: null, timezone: 'Asia/Seoul', title: '출발', place: '인천공항', address: null, detail: null, option: null, candidates: [], bookingId: 'b1', guideId: null, links: [], source: null },
          { id: 'd1-3', time: '18:00', endTime: null, timezone: null, title: '숙소 체크인', place: null, address: null, detail: null, option: null, candidates: [], bookingId: 'b2', guideId: 'g1', links: [], source: null }
        ]
      },
      {
        date: '2027-03-28', title: '시내', destinationId: 'paris',
        options: [{ id: 'a', title: 'A안. 박물관', condition: '비가 오면' }, { id: 'b', title: 'B안. 공원', condition: null }],
        items: [
          { id: 'd2-1', time: '09:00', endTime: '12:00', timezone: null, title: '루브르', place: '루브르', address: null, detail: null, option: 'a', candidates: [], bookingId: null, guideId: null, links: [], source: null },
          { id: 'd2-2', time: '08:00', endTime: '11:00', timezone: null, title: '뤽상부르 공원', place: null, address: null, detail: null, option: 'b', candidates: [], bookingId: null, guideId: null, links: [], source: null },
          { id: 'd2-3', time: '22:00', endTime: '01:00', timezone: null, title: '야경 투어', place: null, address: null, detail: null, option: null, candidates: [], bookingId: null, guideId: null, links: [], source: null }
        ]
      },
      { date: '2027-03-29', title: '귀국', destinationId: 'paris', options: [], items: [] }
    ],
    guides: [
      {
        id: 'g1', title: '공항 → 숙소', when: '도착 직후', date: '2027-03-27', links: [],
        steps: [{ id: 'g1-s1', title: 'RER B 타기', detail: '파리 방면', sign: 'RER B', links: [{ title: '노선도', url: 'https://example.com/rer' }] }]
      }
    ],
    checklist: [
      { id: 'c1', group: '준비물', title: '여권', note: null, due: null, done: false },
      { id: 'c2', group: '출발 전 할 일', title: '환전', note: '공항에서', due: '2027-03-20', done: true }
    ],
    notes: [{ title: '비상 연락처', text: '대사관' }],
    review: [{ ref: 'b2', question: '숙소를 정했나요?' }, { ref: 'trip', question: '인원이 맞나요?' }]
  }
}

export const clone = value => JSON.parse(JSON.stringify(value))
