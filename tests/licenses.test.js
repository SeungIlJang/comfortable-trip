// 앱에 들어가는 라이브러리는 모두 라이선스 목록·문서·전문 파일에 있어야 한다
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { LICENSES, licenseFile } from '../src/data/licenses.js'

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const doc = readFileSync(new URL('../docs/LICENSES.md', import.meta.url), 'utf8')
const COMMERCIAL = ['MIT', 'MPL-2.0', 'Apache-2.0', 'SIL Open Font License 1.1']

test('every runtime dependency is listed with a commercial-use license', () => {
  const listed = new Set(LICENSES.map(entry => entry.package))
  for (const name of Object.keys(pkg.dependencies)) {
    assert.ok(listed.has(name), `${name} is missing from src/data/licenses.js`)
    assert.ok(doc.includes(name), `${name} is missing from docs/LICENSES.md`)
    const installed = JSON.parse(readFileSync(new URL(`../node_modules/${name}/package.json`, import.meta.url), 'utf8'))
    assert.equal(installed.license, LICENSES.find(entry => entry.package === name).license, name)
  }
  for (const entry of LICENSES) assert.ok(COMMERCIAL.includes(entry.license), entry.name)
})

test('every license text ships with the app', () => {
  for (const entry of LICENSES) assert.ok(existsSync(new URL(`../public/licenses/${licenseFile(entry)}`, import.meta.url)), entry.name)
})
