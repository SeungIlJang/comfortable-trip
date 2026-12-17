// 같이 쓰는 여행: 합치는 규칙, 암호화, 두 기기가 서버를 사이에 두고 맞춰지는지
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { merge3, deepEqual } from '../src/sync/merge3.js'
import { newCode, normalizeCode, prettyCode, deriveKeys, seal, open } from '../src/sync/code.js'
import { toPayload } from '../src/sync/payload.js'
import { createRoom, readRoom, syncOnce, deleteRoom, SyncError } from '../src/sync/engine.js'
import { handle } from '../worker/src/index.js'
import { memoryD1 } from '../worker/dev/d1-node.mjs'
import { validateTrip } from '../src/import/validate.js'
import { validDoc } from './helpers/fixture.js'

test('합치기: 한쪽만 바꾼 칸은 바꾼 쪽, 둘 다 바꾼 칸은 이 기기', () => {
  const base = { a: 1, b: { x: 1, y: 1 }, list: [1, 2] }
  assert.deepEqual(merge3(base, { ...base, a: 2 }, { ...base, b: { x: 1, y: 5 } }), { a: 2, b: { x: 1, y: 5 }, list: [1, 2] })
  assert.deepEqual(merge3(base, { ...base, a: 2 }, { ...base, a: 3 }).a, 2)
  assert.deepEqual(merge3({ m: { k: 'v' } }, { m: {} }, { m: { k: 'v', n: 'w' } }), { m: { n: 'w' } }, '지운 것과 더한 것이 함께 남는다')
})

test('합치기: id가 있는 목록은 항목마다. 더한 것, 지운 것, 순서', () => {
  const item = (id, title = id) => ({ id, title, done: false })
  const base = [item('a'), item('b'), item('c')]
  const local = [item('a'), { ...item('b'), done: true }, item('c'), item('u1')]
  const remote = [item('a'), { ...item('b'), title: '바뀜' }, item('r1')]
  assert.deepEqual(merge3(base, local, remote), [item('a'), { id: 'b', title: '바뀜', done: true }, item('r1'), item('u1')])
  assert.deepEqual(merge3(base, [item('a'), { ...item('b'), done: true }, item('c')], [item('a'), item('c')]).map(entry => entry.id), ['a', 'b', 'c'], '저쪽이 지웠어도 여기서 고친 것은 남는다')
  assert.deepEqual(merge3(base, [item('c'), item('a'), item('b')], [...base, item('r1')]).map(entry => entry.id), ['c', 'r1', 'a', 'b'], '이 기기에서 바꾼 순서를 지키고, 저쪽이 더한 것은 앞 항목 뒤에 둔다')
  assert.ok(deepEqual({ a: 1, b: undefined }, { a: 1 }))
})

test('초대 코드: 만들기, 읽기, 암호화', async () => {
  const code = newCode()
  assert.match(code, /^[A-HJ-NP-Z2-9]{16}$/)
  assert.equal(normalizeCode(prettyCode(code).toLowerCase()), code)
  assert.equal(normalizeCode(`https://example.com/join.html#${code}`), code)
  assert.equal(normalizeCode('1234'), null)
  const keys = await deriveKeys(code)
  assert.match(keys.roomId, /^[a-f0-9]{32}$/)
  assert.match(keys.token, /^[a-f0-9]{64}$/)
  const sealed = await seal(keys.key, { 글: '여행' })
  assert.ok(!sealed.includes('여행'))
  assert.deepEqual(await open(keys.key, sealed), { 글: '여행' })
  await assert.rejects(open((await deriveKeys(newCode())).key, sealed), '다른 코드로는 열 수 없다')
})

// 기기 두 대와 서버
function setup() {
  const env = { DB: memoryD1() }
  const seen = []
  const send = async (method, keys, query = '', body) => {
    const response = await handle(new Request(`https://sync.test/v1/rooms/${keys.roomId}${query}`, { method, headers: { Authorization: `Bearer ${keys.token}` }, body: body && JSON.stringify(body) }), env)
    if (body) seen.push(JSON.stringify(body))
    return { status: response.status, ...(response.status === 200 || response.status === 409 ? await response.json() : {}) }
  }
  const transport = {
    get: (keys, rev) => send('GET', keys, `?rev=${rev}`),
    put: (keys, baseRev, data) => send('PUT', keys, '', { baseRev, data }),
    remove: keys => send('DELETE', keys)
  }
  const doc = validateTrip(validDoc()).doc
  doc.checklist = [
    { id: 'c1', group: '준비물', title: '여권', note: null, due: null, done: false },
    { id: 'c2', group: '출발 전 할 일', title: '환전', note: null, due: null, done: false }
  ]
  const state = () => ({ memos: {}, guideProgress: {}, added: [], edited: [], reviewDone: [], reviewAnswers: {}, chosenOptions: {} })
  return { transport, seen, a: { id: 'a', doc: JSON.parse(JSON.stringify(doc)), state: state() }, state }
}

async function join(setupResult, code) {
  const { payload, share } = await readRoom(code, setupResult.transport)
  return { id: 'b', doc: payload.doc, state: { ...setupResult.state(), memos: payload.state.memos }, share }
}

test('두 기기: 초대받은 기기가 같은 여행을 받고, 서로 고친 것이 양쪽에 들어온다', async () => {
  const world = setup()
  const { a, transport } = world
  await createRoom(a, transport)
  const b = await join(world, a.share.code)
  assert.deepEqual(toPayload(b), toPayload(a))
  assert.ok(world.seen.every(text => !text.includes('파리')), '서버로 가는 글에 여행 내용이 그대로 보이지 않는다')

  a.doc.bookings[1].purchase.status = 'done'
  a.state.chosenOptions['2027-03-28'] = 'a'
  b.doc.bookings[0].confirmation = 'ZZZ999'
  b.state.memos.b1 = '창가 자리'
  assert.equal(await syncOnce(a, transport), 'pushed')
  assert.equal(await syncOnce(b, transport), 'merged')
  assert.equal(await syncOnce(a, transport), 'pulled')
  assert.equal(await syncOnce(a, transport), 'same')
  assert.deepEqual(toPayload(a), toPayload(b))
  assert.equal(a.doc.bookings[0].confirmation, 'ZZZ999')
  assert.equal(a.state.memos.b1, '창가 자리')
  assert.equal(b.doc.bookings[1].purchase.status, 'done')
  assert.equal(b.state.chosenOptions['2027-03-28'], 'a')
})

test('두 기기: 준비물 체크는 각자, 할 일 체크는 같이', async () => {
  const world = setup()
  const { a, transport } = world
  await createRoom(a, transport)
  const b = await join(world, a.share.code)
  a.doc.checklist[0].done = true
  a.doc.checklist[1].done = true
  await syncOnce(a, transport)
  await syncOnce(b, transport)
  assert.deepEqual(b.doc.checklist.map(item => item.done), [false, true])
  b.doc.checklist.push({ id: 'u1', group: '준비물', title: '우산', note: null, due: null, done: true })
  await syncOnce(b, transport)
  await syncOnce(a, transport)
  assert.deepEqual(a.doc.checklist.map(item => [item.id, item.done]), [['c1', true], ['c2', true], ['u1', false]])
})

test('두 기기: 같은 칸을 둘 다 바꾸면 나중에 올린 쪽으로 같아진다', async () => {
  const world = setup()
  const { a, transport } = world
  await createRoom(a, transport)
  const b = await join(world, a.share.code)
  a.doc.trip.title = 'A가 바꾼 제목'
  b.doc.trip.title = 'B가 바꾼 제목'
  await syncOnce(a, transport)
  await syncOnce(b, transport)
  await syncOnce(a, transport)
  assert.equal(a.doc.trip.title, 'B가 바꾼 제목')
  assert.deepEqual(toPayload(a), toPayload(b))
})

test('없는 코드는 받을 수 없고, 방을 지우면 다른 기기의 공유도 끝난다', async () => {
  const world = setup()
  const { a, transport } = world
  await assert.rejects(readRoom(newCode(), transport), error => error instanceof SyncError && error.code === 'no-room')
  await createRoom(a, transport)
  const b = await join(world, a.share.code)
  await deleteRoom(a, transport)
  assert.equal(await syncOnce(b, transport), 'gone')
  assert.equal(b.share.gone, true)
  assert.equal(b.doc.trip.title, '파리 2박 3일', '여행은 기기에 그대로 남는다')
})
