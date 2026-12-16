// TRIP_FORMAT.md에서 "## 변환 프롬프트"와 "## 계획 수정용 프롬프트" 아래의 ````text 블록을 꺼낸다.
export function readPrompts(markdown) {
  const text = markdown.replace(/\r\n/g, '\n')
  const block = heading => {
    const start = text.indexOf(`\n## ${heading}\n`)
    if (start < 0) throw new Error(`TRIP_FORMAT.md에 "## ${heading}"이 없습니다`)
    const open = text.indexOf('````text\n', start)
    const close = text.indexOf('\n````', open + 9)
    if (open < 0 || close < 0) throw new Error(`"## ${heading}" 아래에 \`\`\`\`text 블록이 없습니다`)
    return text.slice(open + '````text\n'.length, close)
  }
  return { conversion: block('변환 프롬프트'), revision: block('계획 수정용 프롬프트') }
}
