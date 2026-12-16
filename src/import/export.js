// 내보내기: 앱의 여행을 modu-trip 형식 그대로 + appState(앱만 쓰는 칸). 다시 가져오면 같은 상태가 된다.
// 산 것·체크·예약번호는 형식의 원래 칸에 이미 들어 있고, 그 밖의 앱 상태만 appState에 담는다.
import { KEYS, SUPPORTED_VERSION } from './validate.js'

export const APP_ID = 'com.moduseries.comfortabletrip'

const clone = value => JSON.parse(JSON.stringify(value))

export function exportDoc(record, now = Date.now()) {
  const doc = clone(record.doc)
  const state = record.state ?? {}
  const out = {}
  for (const key of KEYS.root) {
    if (key === 'appState') continue
    out[key] = key === 'format' ? 'modu-trip' : key === 'version' ? SUPPORTED_VERSION : doc[key]
  }
  out.appState = {
    app: APP_ID,
    tripId: record.id,
    exportedAt: new Date(now).toISOString(),
    memos: clone(state.memos ?? {}),
    guideProgress: clone(state.guideProgress ?? {}),
    added: [...(state.added ?? [])],
    edited: [...(state.edited ?? [])],
    reviewDone: [...(state.reviewDone ?? [])],
    reviewAnswers: clone(state.reviewAnswers ?? {}),
    chosenOptions: clone(state.chosenOptions ?? {})
  }
  return out
}

export const exportText = (record, now) => `${JSON.stringify(exportDoc(record, now), null, 2)}\n`

// "제주도-2박-3일-여행-2026-12-19.trip.json". 파일 이름에 쓸 수 없는 글자와 공백은 하이픈으로
export function exportFileName(record) {
  const title = String(record.doc.trip.title ?? 'trip').replace(/[\\/:*?"<>|\s.]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'trip'
  return `${title}${record.doc.trip.startDate ? `-${record.doc.trip.startDate}` : ''}.trip.json`
}
