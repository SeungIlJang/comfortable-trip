// docs/TRIP_FORMAT.md의 프롬프트를 앱 안으로 그대로 옮긴다. 형식 문서를 고치면 `npm run prompts`를 실행한다.
// `npm test`(tests/prompts.test.js)가 문서와 앱 안의 프롬프트가 같은지 확인한다.
import { readFileSync, writeFileSync } from 'node:fs'
import { readPrompts } from './prompt-source.mjs'

const doc = readFileSync(new URL('../docs/TRIP_FORMAT.md', import.meta.url), 'utf8')
const { conversion, revision } = readPrompts(doc)
const out = `// 이 파일은 scripts/sync-prompts.mjs가 docs/TRIP_FORMAT.md에서 만든다. 직접 고치지 않는다.
export const CONVERSION_PROMPT = ${JSON.stringify(conversion)}

export const REVISION_PROMPT = ${JSON.stringify(revision)}
`
writeFileSync(new URL('../src/import/prompts.generated.js', import.meta.url), out)
console.log(`변환 프롬프트 ${conversion.length}자, 계획 수정용 프롬프트 ${revision.length}자`)
