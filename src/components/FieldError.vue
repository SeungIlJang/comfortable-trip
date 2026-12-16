<script setup>
// 입력 칸 아래의 잘못된 점. 색만으로 알리지 않게 아이콘과 글로.
import Icon from './Icon.vue'
defineProps({ text: { type: String, default: '' }, id: { type: String, default: undefined } })
</script>

<template>
  <p v-if="text" :id="id" class="field-error" role="alert"><Icon name="alert-circle" :size="18" />{{ text }}</p>
</template>
