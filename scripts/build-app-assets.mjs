// 앱 아이콘과 시작 화면 원본(resources/*.png)을 그린다. 이 프로젝트에서 직접 만든 그림이다.
// 노란 공항 표지판 위의 비행기(Tabler Icons plane 선 모양, MIT)를 앱의 남색 바탕에 둔다.
// 그다음 `npx capacitor-assets generate`가 이 원본으로 Android·iOS의 모든 크기를 만든다.
import sharp from 'sharp'
import { mkdirSync, writeFileSync } from 'node:fs'

const NAVY = '#1D3B6E'
const SIGN = '#FFD400'
const INK = '#111111'
const PLANE = 'M16 10h4a2 2 0 0 1 0 4h-4l-4 7h-3l2 -7h-4l-2 2h-3l2 -4l-2 -4h3l2 2h4l-2 -7h3l4 7'

// size 크기 정사각형 안, 가운데에 scale(0~1) 비율로 표지판을 그린다
function mark(size, scale) {
  const box = size * scale
  const x = (size - box) / 2
  const radius = box * 0.2
  const planeScale = (box * 0.7) / 24
  const px = size / 2 - 12 * planeScale
  return `
    <rect x="${x}" y="${x}" width="${box}" height="${box}" rx="${radius}" fill="${SIGN}"/>
    <g transform="translate(${px} ${px}) scale(${planeScale})">
      <path d="${PLANE}" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
    </g>`
}

const svg = (size, background, body) => Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${background ? `<rect width="${size}" height="${size}" fill="${background}"/>` : ''}${body}</svg>`
)

mkdirSync(new URL('../resources/', import.meta.url), { recursive: true })
const out = name => new URL(`../resources/${name}`, import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')
// 아이콘(iOS, 예전 Android): 바탕까지 한 장
await sharp(svg(1024, NAVY, mark(1024, 0.62))).png().toFile(out('icon-only.png'))
// Android 적응형 아이콘: 바깥 1/3은 잘릴 수 있어 그림은 가운데 46% 안에
await sharp(svg(1024, null, mark(1024, 0.46))).png().toFile(out('icon-foreground.png'))
await sharp(svg(1024, NAVY, '')).png().toFile(out('icon-background.png'))
// 시작 화면: 앱 바탕색 가운데에 작은 아이콘(밝게·어둡게)
const splash = background => svg(2732, background, `<rect x="1116" y="1116" width="500" height="500" rx="110" fill="${NAVY}"/>${mark(2732, 0.12)}`)
await sharp(splash('#F7F4EC')).png().toFile(out('splash.png'))
await sharp(splash('#12161C')).png().toFile(out('splash-dark.png'))
writeFileSync(out('README.md'), '`npm run app-assets`가 만든 원본. 직접 고치지 말고 scripts/build-app-assets.mjs를 고친다.\n')
console.log('resources/ ok')
