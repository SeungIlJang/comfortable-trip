// 같이 쓰기: 초대한 여행만 서버와 맞춘다. 초대하지 않은 여행은 기기 밖으로 나가지 않는다.
// 서버로 가는 것은 암호화한 글뿐이다(code.js). 인터넷이 없으면 기기에서 그대로 쓰고, 연결되면 맞춘다.
//   언제 맞추나: 여행을 고친 직후, 앱을 다시 볼 때, 인터넷이 돌아올 때, 앱이 보이는 동안 15초마다
import { tripStore, currentTrip, onTripChanged, persistTrip, addSharedTrip, selectTrip } from '../store/trips.js'
import { showToast } from '../store/toast.js'
import { isStoreApp } from '../utils/platform.js'
import { copyText } from '../utils/clipboard.js'
import { createRoom, readRoom, syncOnce, deleteRoom, SyncError } from './engine.js'
import { normalizeCode, prettyCode } from './code.js'

const BUILT_URL = typeof __SYNC_URL__ === 'string' ? __SYNC_URL__ : ''
export const SYNC_URL = (BUILT_URL || (import.meta.env?.DEV ? '/sync-api' : '')).replace(/\/+$/, '')
export const syncAvailable = Boolean(SYNC_URL)

// 앱을 받는 곳. 지금은 내부 테스트 링크다. 스토어에 공개하면 스토어 주소로 바꾼다 (public/join.js에도 같은 주소가 있다)
export const INSTALL_URL = 'https://play.google.com/apps/internaltest/4701220103711267468'
const SITE_URL = typeof __SITE_URL__ === 'string' ? __SITE_URL__ : '/'
const POLL_MS = 15_000
const TIMEOUT_MS = 15_000

async function send(method, keys, query = '', body) {
  const response = await fetch(`${SYNC_URL}/v1/rooms/${keys.roomId}${query}`, {
    method,
    headers: { Authorization: `Bearer ${keys.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout?.(TIMEOUT_MS)
  })
  const filled = response.status === 200 || response.status === 409
  return { status: response.status, ...(filled ? await response.json() : {}) }
}

const transport = {
  get: (keys, rev) => send('GET', keys, `?rev=${rev}`),
  put: (keys, baseRev, data) => send('PUT', keys, '', { baseRev, data }),
  remove: keys => send('DELETE', keys)
}

export const isShared = record => Boolean(record?.share?.code && !record.share.gone)

// 통신 오류를 화면에 보일 말로
export function syncErrorText(error) {
  const code = error instanceof SyncError ? error.code : typeof error === 'string' ? error : 'offline'
  return {
    'bad-code': '초대 코드는 16글자예요. 받은 코드를 그대로 넣어 주세요.',
    'no-room': '이 코드로 같이 쓰는 여행을 찾지 못했어요. 코드를 다시 확인해 주세요.',
    unreadable: '받은 여행을 읽지 못했어요. 앱을 최신으로 바꾼 뒤 다시 해 보세요.',
    'too-large': '여행이 너무 커서 올리지 못했어요.',
    'create-failed': '같이 쓰기를 시작하지 못했어요. 잠시 뒤 다시 해 보세요.',
    failed: '서버와 맞추지 못했어요. 잠시 뒤 다시 해 볼게요.',
    offline: '인터넷이 안 돼서 아직 맞추지 못했어요. 연결되면 맞출게요.'
  }[code] ?? '서버와 맞추지 못했어요.'
}

// 한 여행을 맞춘다. 같은 여행을 겹쳐 맞추지 않고, 맞추는 사이 또 고쳤으면 끝난 뒤 한 번 더 맞춘다
const running = new Map()
export function syncTrip(record) {
  if (!syncAvailable || !isShared(record)) return Promise.resolve('gone')
  const busy = running.get(record.id)
  if (busy) {
    busy.again = true
    return busy.promise
  }
  const entry = { again: false, promise: null }
  entry.promise = (async () => {
    try {
      const before = record.share.error
      const outcome = await syncOnce(record, transport)
      if (outcome !== 'same' || before) await persistTrip(record)
      if (outcome === 'gone') showToast(`${record.doc.trip.title}: 같이 쓰기가 끝났어요. 여행은 이 기기에 남아 있어요`, 'info-circle')
      else if ((outcome === 'pulled' || outcome === 'merged') && record.id === currentTrip.value?.id && document.visibilityState === 'visible') showToast('일행이 바꾼 내용을 받았어요', 'refresh')
      return outcome
    } catch (error) {
      const code = error instanceof SyncError ? error.code : 'offline'
      if (record.share && record.share.error !== code) {
        record.share.error = code
        await persistTrip(record).catch(() => {})
      }
      return 'error'
    } finally {
      running.delete(record.id)
      if (entry.again) syncTrip(record)
    }
  })()
  running.set(record.id, entry)
  return entry.promise
}

export function syncAll() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return
  for (const record of tripStore.trips) if (isShared(record)) syncTrip(record)
}

let started = false
export function startSync() {
  if (started || !syncAvailable) return
  started = true
  const timers = new Map()
  // 고친 직후: 연달아 고치는 것을 한 번에 올리도록 조금 기다린다
  onTripChanged(record => {
    if (!isShared(record)) return
    clearTimeout(timers.get(record.id))
    timers.set(record.id, setTimeout(() => syncTrip(record), 1200))
  })
  const whenVisible = () => { if (document.visibilityState === 'visible') syncAll() }
  document.addEventListener('visibilitychange', whenVisible)
  window.addEventListener('online', syncAll)
  setInterval(whenVisible, POLL_MS)
  syncAll()
}

// ---- 초대하기 ----

export async function startSharing(record) {
  await createRoom(record, transport)
  await persistTrip(record)
  return record.share
}

// 이 기기에서만 그만둔다. 여행은 기기에 남고, 다른 기기들은 계속 같이 쓴다
export async function stopSharing(record) {
  delete record.share
  await persistTrip(record)
}

// 서버의 여행을 지운다. 모든 기기에서 같이 쓰기가 끝난다(여행은 각 기기에 남는다)
export async function endSharing(record) {
  await deleteRoom(record, transport)
  await stopSharing(record)
}

export const inviteLink = record => `${import.meta.env?.DEV ? `${location.origin}/` : SITE_URL}join.html#${prettyCode(record.share.code)}`

export const inviteText = record => [
  `모두의 편안한여행 "${record.doc.trip.title}" 일정에 초대합니다.`,
  `아래 링크에서 ① 앱을 설치한 뒤 ② "일정 같이 보기"를 누르면 들어옵니다.\n${inviteLink(record)}`,
  `링크가 안 열리면 앱의 내 여행 → "초대 코드로 참여"에 코드 ${prettyCode(record.share.code)} 를 넣어 주세요.`
].join('\n')

// 기기의 공유 창을 띄운다. 공유 창이 없으면 문구를 복사한다 → 'shared' | 'copied' | 'cancelled' | 'failed'
export async function shareInvite(record) {
  const text = inviteText(record)
  const title = '모두의 편안한여행 초대'
  try {
    if (isStoreApp()) {
      const { Share } = await import('@capacitor/share')
      await Share.share({ title, text, dialogTitle: '초대 보내기' })
      return 'shared'
    }
    if (navigator.share) {
      await navigator.share({ title, text })
      return 'shared'
    }
  } catch (error) {
    if (error?.name === 'AbortError' || /cancel/i.test(error?.message ?? '')) return 'cancelled'
  }
  return (await copyText(text)) ? 'copied' : 'failed'
}

// ---- 초대받기 ----

// 코드로 여행을 받아 온다. 이미 받은 여행이면 그 여행을 연다 → { record, already }
export async function joinTrip(input) {
  const code = normalizeCode(input)
  if (!code) throw new SyncError('bad-code')
  const mine = tripStore.trips.find(trip => trip.share?.code === code)
  if (mine) {
    selectTrip(mine.id)
    if (mine.share.gone) throw new SyncError('no-room')
    syncTrip(mine)
    return { record: mine, already: true }
  }
  const record = await addSharedTrip(await readRoom(code, transport))
  return { record, already: false }
}
