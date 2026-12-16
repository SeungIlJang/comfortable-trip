import { reactive } from 'vue'

// 화면 아래 알림 띠. action이 있으면 "되돌리기" 같은 버튼을 함께 보여 주고 조금 더 오래 둔다
export const toast = reactive({ text: '', icon: 'check', action: null })
let timer = null

export function showToast(text, icon = 'check', action = null) {
  toast.text = text
  toast.icon = icon
  toast.action = action
  clearTimeout(timer)
  timer = setTimeout(hideToast, action ? 6000 : 2600)
}

export function hideToast() {
  toast.text = ''
  toast.action = null
}

export async function runToastAction() {
  const action = toast.action
  hideToast()
  await action?.run()
}
