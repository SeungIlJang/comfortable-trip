// 원칙 4: 가져온 내용은 글자로만 다룬다. HTML로 그리거나 실행하는 코드가 src에 없어야 한다.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../src/', import.meta.url))
const files = readdirSync(root, { recursive: true }).filter(name => /\.(js|vue)$/.test(name))

test('no v-html, innerHTML, eval or new Function anywhere in the app', () => {
  const banned = [/v-html/, /\.innerHTML\s*=/, /\.outerHTML\s*=/, /insertAdjacentHTML/, /\beval\(/, /new Function\(/, /document\.write/]
  for (const name of files) {
    const source = readFileSync(join(root, name), 'utf8')
    for (const pattern of banned) assert.doesNotMatch(source, pattern, `${name} uses ${pattern}`)
  }
})

test('no fonts, scripts or styles are loaded from the internet', () => {
  const sources = [...files.map(name => readFileSync(join(root, name), 'utf8')), readFileSync(new URL('../index.html', import.meta.url), 'utf8')]
  for (const source of sources) assert.doesNotMatch(source, /(src|href)=["']https?:\/\/|@import\s+url\(["']?https?:|fonts\.googleapis/)
})
