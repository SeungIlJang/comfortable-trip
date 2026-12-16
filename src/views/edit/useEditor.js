// 고치기 화면들이 같이 쓰는 것: 지금 여행, 되돌아가기, 입력 검사 결과
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { currentTrip } from '../../store/trips.js'

export const copy = value => JSON.parse(JSON.stringify(value))

export function useEditor(fallback) {
  const router = useRouter()
  const record = computed(() => currentTrip.value)
  const doc = computed(() => record.value.doc)
  const errors = ref({})
  const saving = ref(false)

  function back(to = null) {
    if (to) router.replace(to)
    else if (window.history.state?.back) router.back()
    else router.replace(typeof fallback === 'function' ? fallback() : fallback)
  }

  // 검사해서 틀린 곳이 있으면 첫 칸으로 옮겨 가고 false
  function check(result) {
    errors.value = result
    const first = Object.keys(result)[0]
    if (!first) return true
    requestAnimationFrame(() => {
      const el = document.querySelector(`[data-field="${first}"]`)
      el?.scrollIntoView({ block: 'center' })
      el?.querySelector?.('input,select,textarea')?.focus()
    })
    return false
  }

  const invalid = key => (errors.value[key] ? 'true' : undefined)

  return { router, record, doc, errors, saving, back, check, invalid }
}
