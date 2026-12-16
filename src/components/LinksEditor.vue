<script setup>
// 링크 목록 고치기: 이름과 주소. 주소는 http/https만(저장할 때 검사).
import { useId } from 'vue'
import Icon from './Icon.vue'

const links = defineModel({ type: Array, required: true })
const props = defineProps({ error: { type: String, default: '' } })
const id = useId()

const add = () => links.value.push({ title: '', url: '' })
const remove = index => links.value.splice(index, 1)
</script>

<template>
  <fieldset class="field links-editor">
    <legend class="label">링크</legend>
    <div v-for="(link, index) in links" :key="index" class="link-edit">
      <input :id="`${id}-t${index}`" v-model="link.title" class="input" type="text" maxlength="60" placeholder="이름 (예: 예약 페이지)" :aria-label="`링크 ${index + 1} 이름`">
      <div class="inline-form">
        <input v-model="link.url" class="input" type="url" inputmode="url" maxlength="500" placeholder="https://" :aria-label="`링크 ${index + 1} 주소`" autocomplete="off">
        <button type="button" class="icon-button" :aria-label="`링크 ${index + 1} 지우기`" @click="remove(index)"><Icon name="trash" /></button>
      </div>
    </div>
    <p v-if="props.error" class="field-error"><Icon name="alert-circle" :size="18" />{{ props.error }}</p>
    <button type="button" class="btn compact" style="align-self:flex-start" @click="add"><Icon name="plus" :size="20" />링크 넣기</button>
  </fieldset>
</template>
