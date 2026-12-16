<script setup>
// 선 아이콘 (Tabler Icons, MIT). 꾸밈용이면 aria-hidden, 뜻이 있으면 label을 준다.
import { h } from 'vue'
import icons from './icons.generated.js'

const props = defineProps({
  name: { type: String, required: true },
  size: { type: [Number, String], default: 22 },
  label: { type: String, default: '' },
  stroke: { type: [Number, String], default: 2 }
})

const Paths = () => (icons[props.name] ?? []).map(([tag, attrs]) => h(tag, attrs))
</script>

<template>
  <svg
    class="icon"
    xmlns="http://www.w3.org/2000/svg"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    :stroke-width="stroke"
    stroke-linecap="round"
    stroke-linejoin="round"
    :role="label ? 'img' : undefined"
    :aria-label="label || undefined"
    :aria-hidden="label ? undefined : 'true'"
    focusable="false"
  >
    <Paths />
  </svg>
</template>
