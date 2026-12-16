// 붙여 넣은 글이나 파일 내용에서 JSON을 꺼낸다. 너그럽게 읽는다.
// AI가 흔히 덧붙이는 것(코드 블록 표시, JSON 앞뒤의 설명 문장, 주석, 마지막 쉼표, 문자열 안의 줄바꿈)은 걸러내고,
// 무엇을 걸러냈는지 cleaned에 남긴다. 걸러낼 수 없는 것(JSON이 아님, 중간에 끊김)은 fatal로 돌려준다.
//
// 결과: { ok: true, value, cleaned: [...] } 또는 { ok: false, fatal: { code, ... } }
// fatal.code: 'empty' | 'html' | 'no-json' | 'truncated' | 'syntax' | 'not-object'

const INVISIBLE = /[\uFEFF\u200B-\u200D\u2060]/g

export function extractJson(input) {
  const text = String(input ?? '').replace(INVISIBLE, '').replace(/\r\n?/g, '\n')
  if (!text.trim()) return fail('empty')

  const cleaned = new Set()
  let body = text
  const blocks = codeBlocks(text)
  if (blocks.length) {
    body = blocks.find(block => block.includes('"format"')) ?? blocks.find(block => block.includes('{')) ?? blocks[0]
    cleaned.add('code-block')
  }

  const starts = []
  for (let i = body.indexOf('{'); i >= 0 && starts.length < 20; i = body.indexOf('{', i + 1)) starts.push(i)
  if (!starts.length) return fail(looksLikeHtml(text) ? 'html' : 'no-json')

  let firstFailure = null
  for (const start of starts) {
    const scanned = scan(body, start)
    let result
    if (scanned.truncated) {
      result = fail('truncated', { tail: tailOf(body) })
    } else {
      try {
        const value = JSON.parse(scanned.json)
        if (!value || typeof value !== 'object' || Array.isArray(value)) result = fail('not-object')
        else {
          const notes = new Set([...cleaned, ...scanned.cleaned])
          if (body.slice(0, start).trim()) notes.add('text-before')
          if (body.slice(scanned.end).trim()) notes.add('text-after')
          return { ok: true, value, cleaned: [...notes] }
        }
      } catch (error) {
        result = fail('syntax', syntaxPlace(scanned.json, error))
      }
    }
    firstFailure ??= result
    // A '{' in an explanation sentence before the JSON is tried and skipped; the trip object itself
    // (the one that holds "format") keeps its own error, which says more than "no JSON".
    if (body.slice(start, scanned.truncated ? undefined : scanned.end).includes('"format"')) return result
  }
  if (firstFailure.fatal.code === 'syntax' && looksLikeHtml(text)) return fail('html')
  return firstFailure
}

function fail(code, extra = {}) {
  return { ok: false, fatal: { code, ...extra } }
}

// ```json … ``` 블록들. 닫는 표시가 없으면(출력이 끊김) 끝까지를 블록으로 본다.
function codeBlocks(text) {
  const blocks = []
  const fence = /(`{3,}|~{3,})[^\n]*\n([\s\S]*?)(?:\n\1[ \t]*(?:\n|$)|$)/g
  for (const match of text.matchAll(fence)) blocks.push(match[2])
  return blocks
}

function looksLikeHtml(text) {
  return /^\s*<(!doctype|html|head|body)\b/i.test(text) || /<html[\s>]/i.test(text)
}

function tailOf(text) {
  const trimmed = text.trimEnd()
  return trimmed.length > 40 ? '…' + trimmed.slice(-40) : trimmed
}

// start의 '{'부터 짝이 맞는 '}'까지 읽으며 주석과 마지막 쉼표를 빼고, 문자열 안의 날것 줄바꿈을 \n으로 바꾼다.
function scan(text, start) {
  let out = ''
  let depth = 0
  let inString = false
  let escaped = false
  const cleaned = new Set()
  for (let i = start; i < text.length; i++) {
    const c = text[i]
    if (inString) {
      if (escaped) { out += c; escaped = false }
      else if (c === '\\') { out += c; escaped = true }
      else if (c === '"') { out += c; inString = false }
      else if (c === '\n') { out += '\\n'; cleaned.add('raw-newline') }
      else if (c === '\t') { out += '\\t'; cleaned.add('raw-newline') }
      else out += c
      continue
    }
    if (c === '"') { inString = true; out += c; continue }
    if (c === '/' && text[i + 1] === '/') {
      const end = text.indexOf('\n', i)
      i = end < 0 ? text.length : end - 1
      cleaned.add('comment')
      continue
    }
    if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2)
      if (end < 0) return { truncated: true }
      i = end + 1
      cleaned.add('comment')
      continue
    }
    if (c === '{' || c === '[') { depth++; out += c; continue }
    if (c === '}' || c === ']') {
      const trimmed = out.replace(/\s+$/, '')
      if (trimmed.endsWith(',')) { out = trimmed.slice(0, -1); cleaned.add('trailing-comma') }
      depth--
      out += c
      if (depth === 0) return { json: out, end: i + 1, cleaned }
      continue
    }
    out += c
  }
  return { truncated: true }
}

// JSON.parse 오류에서 몇째 줄 몇째 칸인지와 그 근처 글을 뽑는다. 엔진마다 문구가 달라 둘 다 읽는다.
function syntaxPlace(json, error) {
  const message = String(error?.message ?? '')
  let position = Number(message.match(/position (\d+)/)?.[1])
  const lineCol = message.match(/line (\d+) column (\d+)/)
  if (!Number.isFinite(position) && lineCol) {
    const lines = json.split('\n')
    position = lines.slice(0, Number(lineCol[1]) - 1).reduce((sum, line) => sum + line.length + 1, 0) + Number(lineCol[2]) - 1
  }
  if (!Number.isFinite(position)) return { line: null, column: null, near: '' }
  const before = json.slice(0, position)
  const line = before.split('\n').length
  const column = position - before.lastIndexOf('\n')
  const near = json.slice(Math.max(0, position - 20), position + 20).replace(/\s+/g, ' ').trim()
  return { line, column, near }
}
