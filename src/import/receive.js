// 앱(스토어 설치본)에서만: 다른 앱의 "열기"·"공유"로 받은 여행 파일이나 글을 가져오기 확인 화면으로 보낸다.
// Android는 앱 안의 TripInbox 플러그인(MainActivity에 등록)이, iOS는 문서 유형 등록과 App 플러그인의 appUrlOpen이 받는다.
// 받은 내용은 글자로만 읽고(readTripText), 기기 밖으로 보내지 않는다.
import { Capacitor, registerPlugin } from '@capacitor/core'
import { receivedDraft, isReceivedFileUrl, isInboxCopy, fileNameFromUrl } from './inbox.js'
import { MAX_FILE_BYTES } from './index.js'
import { readDraft } from '../store/draft.js'
import { showToast } from '../store/toast.js'

async function open(router, payload) {
  const received = receivedDraft(payload)
  if (!received) return
  if (received.error) {
    showToast(received.error, 'alert-triangle')
    return
  }
  // 확인·합치기 화면을 보고 있었으면 그 화면은 새로 받은 것으로 다시 그려지지 않으니 가져오기 화면을 거친다
  if (router.currentRoute.value.path.startsWith('/import/')) await router.replace('/import')
  readDraft(received.text, received.origin, received.name, null)
  router.push('/import/check')
}

async function startAndroid(router) {
  const inbox = registerPlugin('TripInbox')
  const takeAndOpen = async () => open(router, await inbox.take())
  await inbox.addListener('received', () => takeAndOpen().catch(() => {}))
  await takeAndOpen()
}

async function startIos(router) {
  const [{ App }, { Filesystem, Encoding }] = await Promise.all([import('@capacitor/app'), import('@capacitor/filesystem')])
  const seen = new Set()
  async function readUrl(url) {
    if (!isReceivedFileUrl(url) || seen.has(url)) return
    seen.add(url)
    let payload
    try {
      const { size } = await Filesystem.stat({ path: url })
      if (size > MAX_FILE_BYTES) payload = { error: 'too-large' }
      else {
        const { data } = await Filesystem.readFile({ path: url, encoding: Encoding.UTF8 })
        payload = { text: data, name: fileNameFromUrl(url) }
      }
    } catch {
      payload = { error: 'unreadable' }
    }
    // 받은 복사본은 백업되는 Documents에 생기므로 읽은 뒤 지운다(여행 자료는 앱 저장소에만 둔다)
    if (isInboxCopy(url)) await Filesystem.deleteFile({ path: url }).catch(() => {})
    open(router, payload)
  }
  // 앱이 꺼져 있을 때 받은 것도 이 이벤트로 온다(플러그인이 듣는 쪽이 생길 때까지 붙잡아 둔다)
  await App.addListener('appUrlOpen', ({ url }) => { readUrl(url) })
}

export function startReceiving(router) {
  const platform = Capacitor.getPlatform()
  if (platform === 'android') return startAndroid(router)
  if (platform === 'ios') return startIos(router)
  return Promise.resolve()
}
