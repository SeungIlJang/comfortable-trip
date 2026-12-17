// 모두의 편안한여행: 같이 쓰는 여행을 맞추는 서버 (Cloudflare Worker + D1).
//
// 서버가 아는 것: 방 id, 판 번호(rev), 암호화된 글 한 덩어리, 마지막으로 바뀐 때.
// 서버가 모르는 것: 여행 내용(기기에서 초대 코드로 만든 키로 암호화해서 올린다), 누가 쓰는지(계정·이름·기기 정보를 받지 않는다).
// 방 id와 쓰기 토큰은 초대 코드에서 한 방향으로 만든 값이라, 서버에 있는 값으로는 코드나 키를 되찾을 수 없다.
//
//   GET    /v1/rooms/:id?rev=N   → 200 { rev, data } | 304(바뀐 것 없음) | 404
//   PUT    /v1/rooms/:id         { baseRev, data } → 200 { rev } | 409 { rev, data }(그 사이 다른 기기가 바꿈)
//                                baseRev 0은 방 만들기
//   DELETE /v1/rooms/:id         → 204
// 모두 Authorization: Bearer <토큰> 이 있어야 한다.

export const MAX_DATA_CHARS = 800_000 // 암호화한 글(base64)의 길이 한도. 여행 하나는 보통 수만 자
const KEEP_MS = 400 * 24 * 60 * 60 * 1000 // 이만큼 아무도 고치지 않은 방은 지운다
const ROOM_PATH = /^\/v1\/rooms\/([a-f0-9]{32})$/
const TOKEN = /^Bearer ([a-f0-9]{64})$/
const DATA = /^[A-Za-z0-9+/]+={0,2}$/

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400'
}
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
const empty = status => new Response(null, { status, headers: { ...CORS, 'Cache-Control': 'no-store' } })
const fail = (status, error) => json({ error }, status)

async function sha256Hex(text) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  return [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('')
}

export async function handle(request, env, now = Date.now()) {
  if (request.method === 'OPTIONS') return empty(204)
  const url = new URL(request.url)
  if (url.pathname === '/') return new Response('ok', { headers: CORS })
  const match = ROOM_PATH.exec(url.pathname)
  if (!match) return fail(404, 'not-found')
  const token = TOKEN.exec(request.headers.get('Authorization') ?? '')
  if (!token) return fail(401, 'no-token')
  const id = match[1]
  const tokenHash = await sha256Hex(token[1])
  const db = env.DB
  const find = () => db.prepare('SELECT rev, data, token_hash FROM rooms WHERE id = ?').bind(id).first()
  const row = await find()
  if (row && row.token_hash !== tokenHash) return fail(403, 'forbidden')

  if (request.method === 'GET') {
    if (!row) return fail(404, 'no-room')
    if (String(row.rev) === url.searchParams.get('rev')) return empty(304)
    return json({ rev: row.rev, data: row.data })
  }

  if (request.method === 'DELETE') {
    if (row) await db.prepare('DELETE FROM rooms WHERE id = ? AND token_hash = ?').bind(id, tokenHash).run()
    return empty(204)
  }

  if (request.method === 'PUT') {
    let body
    try {
      const text = await request.text()
      if (text.length > MAX_DATA_CHARS + 200) return fail(413, 'too-large')
      body = JSON.parse(text)
    } catch {
      return fail(400, 'bad-json')
    }
    const { baseRev, data } = body ?? {}
    if (!Number.isInteger(baseRev) || baseRev < 0) return fail(400, 'bad-rev')
    if (typeof data !== 'string' || !data.length || !DATA.test(data)) return fail(400, 'bad-data')
    if (data.length > MAX_DATA_CHARS) return fail(413, 'too-large')

    if (baseRev === 0) {
      if (!row) {
        const made = await db.prepare('INSERT OR IGNORE INTO rooms(id, token_hash, rev, data, updated_at) VALUES(?, ?, 1, ?, ?)').bind(id, tokenHash, data, now).run()
        if (made.meta.changes === 1) return json({ rev: 1 })
      }
    } else {
      if (!row) return fail(404, 'no-room')
      const saved = await db.prepare('UPDATE rooms SET data = ?, rev = rev + 1, updated_at = ? WHERE id = ? AND token_hash = ? AND rev = ?').bind(data, now, id, tokenHash, baseRev).run()
      if (saved.meta.changes === 1) return json({ rev: baseRev + 1 })
    }
    // 그 사이 다른 기기가 먼저 올렸다. 지금 값을 돌려주면 기기가 합쳐서 다시 올린다
    const current = await find()
    if (!current) return fail(404, 'no-room')
    if (current.token_hash !== tokenHash) return fail(403, 'forbidden')
    return json({ rev: current.rev, data: current.data }, 409)
  }

  return fail(405, 'method')
}

export async function cleanUp(env, now = Date.now()) {
  await env.DB.prepare('DELETE FROM rooms WHERE updated_at < ?').bind(now - KEEP_MS).run()
}

export default {
  fetch: (request, env) => handle(request, env).catch(() => fail(500, 'server')),
  scheduled: (event, env, ctx) => ctx.waitUntil(cleanUp(env))
}
