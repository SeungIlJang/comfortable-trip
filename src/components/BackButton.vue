<script setup>
// 이전 화면으로. 앱을 이 화면에서 바로 열어 돌아갈 곳이 없으면 to로 간다
import { useRouter } from 'vue-router'
import Icon from './Icon.vue'

const props = defineProps({ to: { type: String, default: '/' } })
const router = useRouter()

function back() {
  if (window.history.state?.back) router.back()
  else router.push(props.to)
}
</script>

<template>
  <button type="button" class="icon-button" aria-label="뒤로" @click="back"><Icon name="arrow-left" /></button>
</template>
