// 같이 쓰는 여행을 서버와 맞추는 순서 (화면·저장·통신과 떨어진 부분. 테스트가 서버 코드와 직접 붙여 본다).
//   record.share = { code, rev, synced, syncedAt, error, gone }
//     synced  서버와 마지막으로 같았던 값(같이 쓰는 부분만). 무엇을 이 기기에서 바꿨는지 가리는 기준
//   transport = { get(keys, rev), put(keys, baseRev, data), remove(keys) } → { status, rev?, data? }
import { deriveKeys, seal, open, newCode } from './code.js'
import { toPayload, readPayload, applyPayload } from './payload.js'
import { merge3, deepEqual } from './merge3.js'

export class SyncError extends Error {
  constructor(code) {
    super(code)
    this.code = code
  }
}

async function openRemote(keys, data) {
  let value
  try { value = await open(keys.key, data) } catch { throw new SyncError('unreadable') }
  const payload = readPayload(value)
  if (!payload) throw new SyncError('unreadable')
  return payload
}

// 여행을 서버에 올리고 초대 코드를 만든다
export async function createRoom(record, transport, now = Date.now()) {
  const code = newCode()
  const keys = await deriveKeys(code)
  const local = toPayload(record)
  const result = await transport.put(keys, 0, await seal(keys.key, local))
  if (result.status !== 200) throw new SyncError('create-failed')
  record.share = { code, rev: result.rev, synced: local, syncedAt: now, error: null, gone: false }
  return record.share
}

// 초대 코드로 여행을 받아 온다 → { payload, share }
export async function readRoom(code, transport, now = Date.now()) {
  const keys = await deriveKeys(code)
  const result = await transport.get(keys, 0)
  if (result.status === 404) throw new SyncError('no-room')
  if (result.status !== 200) throw new SyncError('failed')
  const payload = await openRemote(keys, result.data)
  // synced는 따로 복사해 둔다(여행을 고쳐도 기준이 같이 바뀌지 않게)
  return { payload, share: { code, rev: result.rev, synced: JSON.parse(JSON.stringify(payload)), syncedAt: now, error: null, gone: false } }
}

// 한 번 맞춘다 → 'same' | 'pushed' | 'pulled' | 'merged' | 'gone'
// pulled·merged면 다른 기기가 바꾼 것이 이 여행에 들어왔다.
export async function syncOnce(record, transport, now = Date.now()) {
  const share = record.share
  if (!share?.code || share.gone) return 'gone'
  const keys = await deriveKeys(share.code)
  let outcome = 'same'
  const takeRemote = async (data, rev) => {
    const remote = await openRemote(keys, data)
    const merged = merge3(share.synced, toPayload(record), remote) // 기다리는 사이 이 기기에서 고친 것도 함께 합친다
    applyPayload(record, merged, now)
    share.synced = remote
    share.rev = rev
    return deepEqual(toPayload(record), remote)
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    const local = toPayload(record)
    if (deepEqual(local, share.synced)) {
      const result = await transport.get(keys, share.rev)
      if (result.status === 304) break
      if (result.status === 404) { share.gone = true; return 'gone' }
      if (result.status !== 200) throw new SyncError('failed')
      const settled = await takeRemote(result.data, result.rev)
      outcome = settled ? 'pulled' : 'merged'
      if (settled) break
    } else {
      const result = await transport.put(keys, share.rev, await seal(keys.key, local))
      if (result.status === 200) {
        share.rev = result.rev
        share.synced = local
        if (outcome === 'same') outcome = 'pushed'
        break
      }
      if (result.status === 404) { share.gone = true; return 'gone' }
      if (result.status !== 409) throw new SyncError(result.status === 413 ? 'too-large' : 'failed')
      await takeRemote(result.data, result.rev)
      outcome = 'merged'
    }
  }
  share.syncedAt = now
  share.error = null
  return outcome
}

// 서버의 방을 지운다. 같이 쓰던 모든 기기의 공유가 끝난다
export async function deleteRoom(record, transport) {
  const keys = await deriveKeys(record.share.code)
  const result = await transport.remove(keys)
  if (result.status !== 204) throw new SyncError('failed')
}
