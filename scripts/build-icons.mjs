// Tabler Icons(MIT)의 선 아이콘 중 앱이 쓰는 것만 src/components/icons.generated.js로 옮긴다.
// SVG 글을 그대로 넣지 않고(v-html을 쓰지 않으려고) 요소 목록으로 바꿔 Vue가 그리게 한다.
// 아이콘을 더하려면 NAMES에 이름을 넣고 `npm run icons`.
import { readFileSync, writeFileSync } from 'node:fs'

const NAMES = [
  'home', 'ticket', 'calendar', 'checklist', 'check', 'circle', 'circle-check', 'circle-dashed', 'alert-triangle', 'alert-circle',
  'info-circle', 'help-circle', 'clock', 'chevron-right', 'chevron-left', 'chevron-down', 'chevron-up', 'settings', 'plus', 'trash',
  'copy', 'upload', 'file-text', 'clipboard-text', 'external-link', 'bell', 'arrow-right', 'arrow-left', 'x', 'plane', 'bed',
  'train', 'bus', 'car', 'ship', 'map-pin', 'quote', 'pencil', 'refresh', 'list-check', 'route', 'walk', 'tools-kitchen-2',
  'calendar-event', 'sparkles', 'download', 'eye', 'moon', 'sun', 'text-size', 'question-mark', 'luggage', 'flag',
  'arrows-split', 'arrow-back-up', 'square', 'square-check', 'note', 'link', 'cash', 'id', 'world',
  'share', 'git-merge', 'file-import', 'file-export', 'device-floppy', 'arrow-up', 'arrow-down', 'users', 'user-plus', 'key', 'cloud-off', 'lock'
]

const dir = new URL('../node_modules/@tabler/icons/icons/outline/', import.meta.url)
const icons = {}
for (const name of NAMES) {
  const svg = readFileSync(new URL(`${name}.svg`, dir), 'utf8')
  const body = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')
  const elements = []
  for (const match of body.matchAll(/<(path|circle|rect|line|polyline|polygon|ellipse)\b([^>]*?)\/?>/g)) {
    const attrs = {}
    for (const [, key, value] of match[2].matchAll(/([a-zA-Z-]+)="([^"]*)"/g)) attrs[key] = value
    // 모든 아이콘에 들어 있는 투명한 바탕 사각형은 뺀다
    if (attrs.stroke === 'none' && attrs.fill === 'none') continue
    elements.push([match[1], attrs])
  }
  icons[name] = elements
}
const out = `// scripts/build-icons.mjs가 @tabler/icons(MIT)에서 만든다. 직접 고치지 않는다.
export default ${JSON.stringify(icons)}
`
writeFileSync(new URL('../src/components/icons.generated.js', import.meta.url), out)
console.log(`${NAMES.length} icons`)
