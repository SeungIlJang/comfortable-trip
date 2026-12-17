// 여행을 기기에 저장한다. 여기서 기기 밖으로 보내는 것은 없다(같이 쓰는 여행을 맞추는 것은 src/sync).
//   앱(iOS·Android): @capacitor/filesystem의 Directory.LibraryNoCloud/trips/ 에 여행마다 JSON 파일 하나 + 목록 파일.
//     iOS는 Library/NoCloud(iCloud 백업에서 빠짐. Documents인 Directory.Data는 백업된다), Android는 앱 파일 폴더(백업은 매니페스트에서 끔).
//     iOS 웹뷰의 localStorage는 저장 공간이 부족하면 OS가 지울 수 있어 여행 자료에는 쓰지 않는다.
//     임시 파일에 다 쓴 뒤 이름을 바꿔, 쓰는 도중 앱이 꺼져도 앞의 파일이 깨지지 않게 한다.
//   웹(개발·미리보기): localStorage.
// 설정(테마·글자 크기·알림 시점): 앱은 @capacitor/preferences, 웹은 localStorage.
//   화면이 바로 읽을 수 있게 시작할 때 한 번 모두 읽어 두고(loadSettings), 쓸 때는 메모리와 저장소에 같이 쓴다.
import { Capacitor } from '@capacitor/core'
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem'
import { Preferences } from '@capacitor/preferences'

const PREFIX = 'modu-trip.v1.'
const INDEX = `${PREFIX}trips`
const DIR = 'trips'
const native = () => Capacitor.isNativePlatform()

function read(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key))
    return value ?? fallback
  } catch {
    return fallback
  }
}

function write(key, value) {
  localStorage.setItem(key, JSON.stringify(value))
}

// ---- 앱: 파일 ----

const file = name => ({ path: `${DIR}/${name}`, directory: Directory.LibraryNoCloud })

async function readFile(name) {
  try {
    const { data } = await Filesystem.readFile({ ...file(name), encoding: Encoding.UTF8 })
    return JSON.parse(data)
  } catch {
    return null
  }
}

// 임시 파일 → 원래 파일 지우기 → 이름 바꾸기. 중간에 꺼지면 다음에 읽을 때 임시 파일을 쓴다
async function writeFileSafely(name, value) {
  const tmp = `${name}.tmp`
  await Filesystem.writeFile({ ...file(tmp), data: JSON.stringify(value), encoding: Encoding.UTF8, recursive: true })
  await Filesystem.deleteFile(file(name)).catch(() => {})
  await Filesystem.rename({ from: `${DIR}/${tmp}`, to: `${DIR}/${name}`, directory: Directory.LibraryNoCloud, toDirectory: Directory.LibraryNoCloud })
}

async function readFileSafely(name) {
  return (await readFile(name)) ?? (await readFile(`${name}.tmp`))
}

// 같은 파일에 동시에 쓰지 않도록 차례로
let queue = Promise.resolve()
const inOrder = task => (queue = queue.then(task, task))

// 1단계 때 앱에서도 localStorage에 저장했던 여행을 파일로 옮긴다(한 번만)
async function migrateFromLocalStorage() {
  const ids = read(INDEX, [])
  if (!ids.length) return []
  const records = ids.map(id => read(`${PREFIX}trip.${id}`, null)).filter(Boolean)
  for (const record of records) await writeFileSafely(`${record.id}.json`, record)
  await writeFileSafely('index.json', records.map(record => record.id))
  for (const id of ids) localStorage.removeItem(`${PREFIX}trip.${id}`)
  localStorage.removeItem(INDEX)
  return records
}

// ---- 공통 ----

export async function loadAll() {
  if (!native()) {
    const ids = read(INDEX, [])
    return ids.map(id => read(`${PREFIX}trip.${id}`, null)).filter(Boolean)
  }
  const ids = await readFileSafely('index.json')
  if (!Array.isArray(ids)) return inOrder(migrateFromLocalStorage)
  const records = []
  for (const id of ids) {
    const record = await readFileSafely(`${id}.json`)
    if (record) records.push(record)
  }
  return records
}

export function saveTrip(record) {
  const plain = JSON.parse(JSON.stringify(record))
  if (!native()) {
    write(`${PREFIX}trip.${plain.id}`, plain)
    const ids = read(INDEX, [])
    if (!ids.includes(plain.id)) write(INDEX, [...ids, plain.id])
    return Promise.resolve()
  }
  return inOrder(async () => {
    await writeFileSafely(`${plain.id}.json`, plain)
    const ids = (await readFileSafely('index.json')) ?? []
    if (!ids.includes(plain.id)) await writeFileSafely('index.json', [...ids, plain.id])
  })
}

export function removeTrip(id) {
  if (!native()) {
    localStorage.removeItem(`${PREFIX}trip.${id}`)
    write(INDEX, read(INDEX, []).filter(other => other !== id))
    return Promise.resolve()
  }
  return inOrder(async () => {
    const ids = (await readFileSafely('index.json')) ?? []
    await writeFileSafely('index.json', ids.filter(other => other !== id))
    await Filesystem.deleteFile(file(`${id}.json`)).catch(() => {})
    await Filesystem.deleteFile(file(`${id}.json.tmp`)).catch(() => {})
  })
}

const SETTING = `${PREFIX}setting.`
const settingCache = new Map()

// 앱을 띄우기 전에 부른다. 앱에서는 Preferences를 읽고, 1~3단계 때 localStorage에 있던 설정은 옮긴다
export async function loadSettings() {
  if (!native()) return
  try {
    const { keys } = await Preferences.keys()
    for (const key of keys.filter(entry => entry.startsWith(SETTING))) {
      const { value } = await Preferences.get({ key })
      try { settingCache.set(key, JSON.parse(value)) } catch { /* 깨진 값은 버린다 */ }
    }
    for (const key of Object.keys(localStorage).filter(entry => entry.startsWith(SETTING))) {
      if (!settingCache.has(key)) {
        const value = read(key, null)
        settingCache.set(key, value)
        await Preferences.set({ key, value: JSON.stringify(value) })
      }
      localStorage.removeItem(key)
    }
  } catch { /* 설정을 못 읽어도 기본값으로 쓴다 */ }
}

export function readSetting(name, fallback) {
  const key = SETTING + name
  if (native()) return settingCache.has(key) ? settingCache.get(key) ?? fallback : fallback
  return read(key, fallback)
}

export function writeSetting(name, value) {
  const key = SETTING + name
  if (native()) {
    settingCache.set(key, value)
    Preferences.set({ key, value: JSON.stringify(value) }).catch(() => {})
    return
  }
  try { write(key, value) } catch { /* 저장이 막혀도 화면은 계속 쓴다 */ }
}
