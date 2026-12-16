// 앱에 들어가는 라이브러리의 라이선스 전문을 public/licenses/로 옮긴다(앱의 라이선스 화면이 글자로 보여 준다).
// 라이브러리를 더하면 src/data/licenses.js에 적고 `npm run licenses`.
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { LICENSES, licenseFile } from '../src/data/licenses.js'

const out = new URL('../public/licenses/', import.meta.url)
mkdirSync(out, { recursive: true })
for (const entry of LICENSES) {
  const target = new URL(licenseFile(entry), out)
  if (entry.file) {
    copyFileSync(new URL(`../licenses/${entry.file}`, import.meta.url), target)
    continue
  }
  const dir = new URL(`../node_modules/${entry.package}/`, import.meta.url)
  const name = existsSync(dir) && readdirSync(dir).find(file => /^licen[sc]e/i.test(file))
  if (!name) throw new Error(`no license file in ${entry.package}`)
  copyFileSync(new URL(name, dir), target)
}
console.log(`${LICENSES.length} licenses`)
