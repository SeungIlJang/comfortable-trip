// 앱 안의 프롬프트와 docs/TRIP_FORMAT.md가 같은지
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readPrompts } from '../scripts/prompt-source.mjs'
import { CONVERSION_PROMPT, REVISION_PROMPT } from '../src/import/prompts.generated.js'

const doc = readFileSync(new URL('../docs/TRIP_FORMAT.md', import.meta.url), 'utf8')

test('the conversion prompt in the app is exactly the one in TRIP_FORMAT.md (run `npm run prompts` after editing the doc)', () => {
  assert.equal(CONVERSION_PROMPT, readPrompts(doc).conversion)
})

test('the plan revision prompt in the app is exactly the one in TRIP_FORMAT.md', () => {
  assert.equal(REVISION_PROMPT, readPrompts(doc).revision)
})

test('the revision prompt keeps ids, app-entered values and appState', () => {
  assert.match(REVISION_PROMPT, /id는 절대 바꾸지 않는다/)
  assert.match(REVISION_PROMPT, /appState/)
  assert.match(REVISION_PROMPT, /purchase\.status/)
})
