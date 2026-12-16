// AI에게 다시 붙여 넣을 "수정 요청 문구". 틀린 곳마다 사람이 읽을 문장과 JSON 위치를 함께 적어
// AI가 정확히 그 칸만 고치게 한다.
import { fatalMessage, issueMessage, jsonPath } from './messages.js'

const MAX_LINES = 40

export function buildRepairPrompt({ fatal = null, issues = [] }, raw) {
  if (fatal) return fatalPrompt(fatal)
  const lines = issues.filter(issue => issue.level === 'error' || issue.level === 'warning')
  if (!lines.length) return ''
  const shown = lines.slice(0, MAX_LINES)
  return [
    '앞에서 만든 modu-trip JSON을 여행 앱으로 가져오다가 고칠 곳을 찾았어.',
    '아래 문제만 고쳐서 JSON 전체를 다시 줘. 고칠 곳이 아닌 내용과 id는 바꾸지 마.',
    '형식 규칙은 처음 변환할 때 준 것과 같아. 확실하지 않은 값은 null로 두고 review에 질문으로 적어.',
    '',
    '[고칠 곳]',
    ...shown.map((issue, index) => `${index + 1}. ${issueMessage(issue, raw)} (위치: ${jsonPath(issue.path)})`),
    ...(lines.length > shown.length ? [`… 이 밖에 ${lines.length - shown.length}곳이 더 있어. 같은 규칙으로 함께 고쳐줘.`] : []),
    '',
    '[출력 방법]',
    '- JSON 코드 블록 하나로 준다. 앞뒤에 설명을 쓰지 않는다',
    '- 중간에 끊기지 않게 한 번에 끝까지 출력한다. 주석(//)과 마지막 쉼표를 쓰지 않는다'
  ].join('\n')
}

function fatalPrompt(fatal) {
  const { detail } = fatalMessage(fatal)
  if (fatal.code === 'truncated') {
    return [
      '앞에서 만든 modu-trip JSON이 중간에 끊겨서 여행 앱으로 가져올 수 없었어.',
      `끊긴 곳: ${fatal.tail ?? '(알 수 없음)'}`,
      '같은 내용을 처음부터 끝까지 JSON 코드 블록 하나로 다시 출력해줘. 앞뒤에 설명은 쓰지 마.',
      '한 번에 다 나오지 않을 만큼 길면 detail, notes, source를 짧게 줄여서라도 끝까지 출력해줘.'
    ].join('\n')
  }
  if (fatal.code === 'syntax' || fatal.code === 'not-object') {
    return [
      '앞에서 만든 modu-trip JSON의 문법이 틀려서 여행 앱으로 가져올 수 없었어.',
      detail,
      '내용은 바꾸지 말고 JSON 문법만 맞게 고쳐서 JSON 코드 블록 하나로 다시 줘.',
      '따옴표, 쉼표, 괄호 짝을 확인하고 주석(//)과 마지막 쉼표는 쓰지 마. 앞뒤에 설명은 쓰지 마.'
    ].join('\n')
  }
  if (fatal.code === 'unknown-version' || fatal.code === 'newer-version') {
    return [
      `앞에서 만든 JSON의 version이 ${fatal.value}이라서 여행 앱이 읽을 수 없었어. 이 앱은 modu-trip 버전 1을 읽어.`,
      '"format": "modu-trip", "version": 1로 하고, 처음 변환할 때 준 형식 규칙대로 JSON 전체를 다시 줘. 앞뒤에 설명은 쓰지 마.'
    ].join('\n')
  }
  return ''
}
