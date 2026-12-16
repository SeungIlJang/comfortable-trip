// 내보낸 여행 파일을 사용자에게 건넨다. 앱이 스스로 어디로 보내지는 않는다.
//   앱: 앱 캐시 폴더에 파일을 쓰고 기기의 공유 창을 연다. 어디에 둘지(파일 앱, 메신저, 드라이브 등)는 사용자가 고른다.
//   웹: 브라우저의 다운로드로 저장한다.
import { Capacitor } from '@capacitor/core'
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

// 반환: 'shared' | 'downloaded' | 'cancelled'
export async function saveTextFile(name, text) {
  if (Capacitor.isNativePlatform()) {
    const { uri } = await Filesystem.writeFile({ path: `export/${name}`, data: text, directory: Directory.Cache, encoding: Encoding.UTF8, recursive: true })
    try {
      await Share.share({ title: name, files: [uri], dialogTitle: '여행 파일 저장·보내기' })
      return 'shared'
    } catch (error) {
      // 공유 창을 그냥 닫으면 오류로 온다
      if (/cancel/i.test(String(error?.message ?? error))) return 'cancelled'
      throw error
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'downloaded'
}
