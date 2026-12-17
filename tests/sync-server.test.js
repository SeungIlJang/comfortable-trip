// 공유 서버(worker/src/index.js): 방 만들기, 읽기, 판 번호가 어긋날 때, 권한
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handle, cleanUp, MAX_DATA_CHARS } from '../worker/src/index.js'
import { memoryD1 } from '../worker/dev/d1-node.mjs'

const ID = 'a'.repeat(32)
const TOKEN = 'b'.repeat(64)
const call = (env, method, { id = ID, token = TOKEN, body, rev, now } = {}) =>
  handle(new Request(`https://sync.test/v1/rooms/${id}${rev === undefined ? '' : `?rev=${rev}`}`, {
    method, headers: token ? { Authorization: `Bearer ${token}` } : {}, body: body ? JSON.stringify(body) : undefined
  }), env, now)

test('방을 만들고 읽는다. 판 번호가 같으면 304', async () => {
  const env = { DB: memoryD1() }
  assert.equal((await call(env, 'GET')).status, 404)
  const made = await call(env, 'PUT', { body: { baseRev: 0, data: 'QUJD' } })
  assert.deepEqual([made.status, await made.json()], [200, { rev: 1 }])
  const got = await call(env, 'GET', { rev: 0 })
  assert.deepEqual(await got.json(), { rev: 1, data: 'QUJD' })
  assert.equal((await call(env, 'GET', { rev: 1 })).status, 304)
})

test('판 번호가 맞으면 올라가고, 어긋나면 409와 지금 값을 준다', async () => {
  const env = { DB: memoryD1() }
  await call(env, 'PUT', { body: { baseRev: 0, data: 'QUJD' } })
  assert.deepEqual(await (await call(env, 'PUT', { body: { baseRev: 1, data: 'REVG' } })).json(), { rev: 2 })
  const late = await call(env, 'PUT', { body: { baseRev: 1, data: 'R0hJ' } })
  assert.deepEqual([late.status, await late.json()], [409, { rev: 2, data: 'REVG' }])
  const again = await call(env, 'PUT', { body: { baseRev: 0, data: 'R0hJ' } })
  assert.equal(again.status, 409, '이미 있는 방을 다시 만들 수 없다')
})

test('토큰이 없거나 다르면 읽지도 쓰지도 지우지도 못한다', async () => {
  const env = { DB: memoryD1() }
  await call(env, 'PUT', { body: { baseRev: 0, data: 'QUJD' } })
  const other = 'c'.repeat(64)
  assert.equal((await call(env, 'GET', { token: null })).status, 401)
  assert.equal((await call(env, 'GET', { token: other })).status, 403)
  assert.equal((await call(env, 'PUT', { token: other, body: { baseRev: 1, data: 'REVG' } })).status, 403)
  assert.equal((await call(env, 'DELETE', { token: other })).status, 403)
  assert.equal((await call(env, 'GET', { rev: 0 })).status, 200)
  assert.equal((await call(env, 'DELETE')).status, 204)
  assert.equal((await call(env, 'GET')).status, 404)
})

test('틀린 요청을 거절한다', async () => {
  const env = { DB: memoryD1() }
  assert.equal((await call(env, 'GET', { id: 'zz' })).status, 404)
  assert.equal((await call(env, 'PUT', { body: { baseRev: -1, data: 'QUJD' } })).status, 400)
  assert.equal((await call(env, 'PUT', { body: { baseRev: 0, data: '<script>' } })).status, 400)
  assert.equal((await call(env, 'PUT', { body: { baseRev: 0, data: 'A'.repeat(MAX_DATA_CHARS + 4) } })).status, 413)
  assert.equal((await call(env, 'PUT', { body: { baseRev: 3, data: 'QUJD' } })).status, 404)
})

test('오래 아무도 고치지 않은 방은 지운다', async () => {
  const env = { DB: memoryD1() }
  const day = 24 * 60 * 60 * 1000
  await call(env, 'PUT', { body: { baseRev: 0, data: 'QUJD' }, now: 0 })
  await cleanUp(env, 399 * day)
  assert.equal((await call(env, 'GET', { rev: 0 })).status, 200)
  await cleanUp(env, 401 * day)
  assert.equal((await call(env, 'GET')).status, 404)
})
