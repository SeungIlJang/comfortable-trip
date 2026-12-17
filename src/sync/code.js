// 초대 코드와 암호화.
// 코드 16자(헷갈리는 0·1·I·O를 뺀 32글자, 80비트)에서 한 방향으로 세 가지를 만든다.
//   방 id    서버에서 이 여행을 찾는 이름
//   토큰     서버가 읽기·쓰기를 허락할지 보는 값
//   키       여행 내용을 암호화하는 키. 서버로 보내지 않는다
// 서버에 있는 방 id와 토큰으로는 코드나 키를 되찾을 수 없어서, 서버는 여행 내용을 읽을 수 없다.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const CODE = /^[A-HJ-NP-Z2-9]{16}$/
const NAMESPACE = 'modu-trip/share/v1/'

export function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return [...bytes].map(byte => ALPHABET[byte & 31]).join('')
}

// 사람이 친 코드(소문자, 하이픈, 공백 섞임)나 초대 링크에서 코드만 꺼낸다. 아니면 null
export function normalizeCode(text) {
  const raw = String(text ?? '')
  const fromLink = /[#/]([A-Za-z2-9-]{16,19})\s*$/.exec(raw)
  const code = (fromLink ? fromLink[1] : raw).toUpperCase().replace(/[^A-Z0-9]/g, '')
  return CODE.test(code) ? code : null
}

export const prettyCode = code => code.match(/.{1,4}/g).join('-')

const digest = async text => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(NAMESPACE + text)))
const hex = bytes => [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('')

const cache = new Map()
export function deriveKeys(code) {
  if (!cache.has(code)) {
    cache.set(code, (async () => ({
      roomId: hex(await digest(`room:${code}`)).slice(0, 32),
      token: hex(await digest(`auth:${code}`)),
      key: await crypto.subtle.importKey('raw', await digest(`key:${code}`), 'AES-GCM', false, ['encrypt', 'decrypt'])
    }))())
  }
  return cache.get(code)
}

function toBase64(bytes) {
  let text = ''
  for (let index = 0; index < bytes.length; index += 0x8000) text += String.fromCharCode(...bytes.subarray(index, index + 0x8000))
  return btoa(text)
}
const fromBase64 = text => Uint8Array.from(atob(text), char => char.charCodeAt(0))

// 값(JSON) → 암호화한 글(base64). 앞 12바이트는 매번 새로 뽑는 값(IV)
export async function seal(key, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(value))))
  const out = new Uint8Array(iv.length + sealed.length)
  out.set(iv)
  out.set(sealed, iv.length)
  return toBase64(out)
}

// 키가 다르거나 글이 바뀌었으면 던진다
export async function open(key, text) {
  const bytes = fromBase64(text)
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, key, bytes.subarray(12))
  return JSON.parse(new TextDecoder().decode(plain))
}
