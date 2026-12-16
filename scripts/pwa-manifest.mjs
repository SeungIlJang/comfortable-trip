// capacitor-assets가 만든 public/manifest.webmanifest에 이름·표시 방식을 넣고 아이콘 형식(webp)을 바로잡는다.
// `npm run app-assets` 마지막에 돈다.
import { readFileSync, writeFileSync } from 'node:fs'

const path = new URL('../public/manifest.webmanifest', import.meta.url)
const { icons } = JSON.parse(readFileSync(path, 'utf8'))
const manifest = {
  name: '모두의 편안한여행',
  short_name: '편안한여행',
  lang: 'ko',
  start_url: '.',
  scope: '.',
  display: 'standalone',
  theme_color: '#F7F4EC',
  background_color: '#F7F4EC',
  icons: icons.map(icon => ({ ...icon, type: 'image/webp', purpose: 'any' }))
}
writeFileSync(path, JSON.stringify(manifest, null, 2) + '\n')
