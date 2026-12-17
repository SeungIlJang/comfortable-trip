// 앱에서만: 초대 페이지의 "일정 같이 보기"가 여는 주소(com.moduseries.comfortabletrip://join?code=…)를 받아 참여 화면으로 보낸다.
// 이 주소를 받으려면 AndroidManifest의 intent-filter가 있는 앱 버전이어야 한다. 그 전 버전은 코드를 직접 넣는다.
import { normalizeCode } from './code.js'

const JOIN = /^com\.moduseries\.comfortabletrip:\/\/join\b.*[?&]code=([^&#]+)/i

export function inviteCodeFromUrl(url) {
  const match = JOIN.exec(String(url ?? ''))
  if (!match) return null
  try { return normalizeCode(decodeURIComponent(match[1])) } catch { return null }
}

export async function startInviteLinks(router) {
  const { App } = await import('@capacitor/app')
  const open = url => {
    const code = inviteCodeFromUrl(url)
    if (code) router.push(`/join/${code}`)
  }
  await App.addListener('appUrlOpen', ({ url }) => open(url))
  const launch = await App.getLaunchUrl().catch(() => null)
  if (launch?.url) open(launch.url)
}
