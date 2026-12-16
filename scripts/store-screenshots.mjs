// Captures Play Store phone screenshots (1080x1920) from the running dev server with headless Edge.
// 모두의 팔자의 scripts/store-screenshots.mjs를 고쳐 썼다. 화면의 여행은 앱 안의 "예시 여행"이다.
// Usage: node scripts/store-screenshots.mjs <dev server url> <output dir>
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [site, out] = process.argv.slice(2)
const browser = process.env.BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const port = 9336
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
const profile = mkdtempSync(join(tmpdir(), 'trip-shots-'))
const child = spawn(browser, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  '--hide-scrollbars', '--no-first-run', 'about:blank'], { stdio: 'ignore' })
try {
  let target
  for (let attempt = 0; attempt < 40 && !target; attempt++) {
    await sleep(250)
    target = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' }).then(r => r.json()).catch(() => null)
  }
  if (!target) throw new Error('The browser did not start.')
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
  let id = 0
  const pending = new Map()
  socket.onmessage = event => {
    const message = JSON.parse(event.data)
    if (message.method === 'Runtime.exceptionThrown') console.error('page error:', message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text)
    if (!pending.has(message.id)) return
    const { resolve, reject } = pending.get(message.id)
    pending.delete(message.id)
    message.error ? reject(new Error(message.error.message)) : resolve(message.result)
  }
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++id, { resolve, reject })
    socket.send(JSON.stringify({ id, method, params }))
  })
  const run = async expression => {
    const result = await send('Runtime.evaluate', { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true })
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? 'page script failed')
    return result.result.value
  }
  const shot = async name => {
    await sleep(500)
    const { data } = await send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(join(out, name), Buffer.from(data, 'base64'))
    console.log('saved', name)
  }
  const go = async (hash, selector, offset = 12) => {
    await run(`location.hash = '${hash}'`)
    await sleep(3000)
    await run(selector
      ? `const el = ${selector}; if (!el) throw new Error('missing: ' + ${JSON.stringify(selector)}); window.scrollTo(0, el.getBoundingClientRect().top + scrollY - ${offset})`
      : 'window.scrollTo(0, 0)')
  }

  await send('Runtime.enable')
  await send('Network.enable')
  await send('Network.setCacheDisabled', { cacheDisabled: true })
  await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 3, mobile: true })
  await send('Page.navigate', { url: site })
  await sleep(2000)
  // 예시 여행을 가져온다(오늘부터 2주 뒤 출발). 알림 안내 카드는 "나중에"로 접어 둔다.
  await run(`localStorage.clear()`)
  await send('Page.reload')
  await sleep(2000)
  const click = text => run(`const el = [...document.querySelectorAll('button, a')].find(e => e.textContent.includes(${JSON.stringify(text)})); if (!el) throw new Error('missing button: ' + ${JSON.stringify(text)}); el.click()`)
  // 처음 여는 브라우저라 화면이 늦게 뜰 수 있다
  for (let attempt = 0; attempt < 30; attempt++) {
    if (await run(`return [...document.querySelectorAll('button')].some(e => e.textContent.includes('예시 여행'))`)) break
    await sleep(500)
  }
  await click('예시 여행으로 먼저 보기')
  await sleep(1200)
  await click('이대로 가져오기')
  await sleep(1200)
  await run(`const later = [...document.querySelectorAll('button')].find(e => e.textContent.trim() === '나중에'); later?.click()`)
  // 안내 토스트가 사라질 때까지
  for (let attempt = 0; attempt < 30; attempt++) {
    if (!(await run(`return Boolean(document.querySelector('.toast'))`))) break
    await sleep(500)
  }

  await go('#/')
  await shot('phone-1-home.png')
  await go('#/buy')
  await shot('phone-2-buy.png')
  await go('#/days')
  await shot('phone-3-days.png')
  await go('#/checklist')
  await shot('phone-4-checklist.png')
  // 여행 둘째 날 낮으로 시각을 옮겨 "지금 할 일"과 가이드
  const start = await run(`const id = JSON.parse(localStorage.getItem('modu-trip.v1.trips'))[0]; return JSON.parse(localStorage.getItem('modu-trip.v1.trip.' + id)).doc.trip.startDate`)
  const [y, m, d] = start.split('-').map(Number)
  const second = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)
  await run(`localStorage.setItem('modu-trip.debug.now', '${second}T10:30:00+09:00')`)
  await send('Page.reload')
  // 다시 불러온 화면이 그려질 때까지
  for (let attempt = 0; attempt < 30; attempt++) {
    await sleep(500)
    if (await run(`return Boolean(document.querySelector('#app main'))`).catch(() => false)) break
  }
  await go('#/now')
  await shot('phone-5-now.png')
  const guide = await run(`const id = JSON.parse(localStorage.getItem('modu-trip.v1.trips'))[0]; return JSON.parse(localStorage.getItem('modu-trip.v1.trip.' + id)).doc.guides[0]?.id ?? null`)
  if (guide) {
    await go('#/guide/' + guide)
    await shot('phone-6-guide.png')
  }
  await run(`localStorage.clear()`)
  socket.close()
} finally {
  child.kill()
  await sleep(500)
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }) } catch {}
}
