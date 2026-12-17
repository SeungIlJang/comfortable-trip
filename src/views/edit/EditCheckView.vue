<script setup>
// 체크리스트 항목 고치기·넣기
import { computed, reactive } from 'vue'
import { useRoute } from 'vue-router'
import Icon from '../../components/Icon.vue'
import FieldError from '../../components/FieldError.vue'
import { saveCheck, removeCheck, restoreCheck } from '../../store/trips.js'
import { checkCheck } from '../../trip/edit.js'
import { CHECK_GROUPS } from '../../import/validate.js'
import { showToast } from '../../store/toast.js'
import { useEditor, copy } from './useEditor.js'

const route = useRoute()
const { record, doc, errors, back, check, invalid } = useEditor('/checklist')
const original = computed(() => doc.value.checklist.find(entry => entry.id === route.params.id) ?? null)
const isNew = route.params.id === 'new'
const form = reactive(original.value ? copy(original.value) : { id: null, group: route.query.group ?? CHECK_GROUPS[0], title: '', note: '', due: '', done: false })
for (const key of ['note', 'due']) form[key] ??= ''

async function save() {
  if (!check(checkCheck(form))) return
  await saveCheck(record.value.id, form)
  showToast(isNew ? `${form.group}에 넣었어요` : '고쳤어요', 'check')
  back()
}

async function remove() {
  const tripId = record.value.id
  const removed = await removeCheck(tripId, form.id)
  showToast(`${removed.item.title}: 지웠어요`, 'trash', { label: '되돌리기', run: () => restoreCheck(tripId, removed) })
  back('/checklist')
}
</script>

<template>
  <main v-if="isNew || original" class="page has-actions">
    <div class="top-bar">
      <button type="button" class="icon-button" aria-label="고치지 않고 뒤로" @click="back()"><Icon name="arrow-left" /></button>
    </div>
    <h1>{{ isNew ? '체크리스트 항목 넣기' : '체크리스트 항목 고치기' }}</h1>

    <form id="edit-form" class="card" novalidate @submit.prevent="save">
      <div class="field" data-field="group">
        <label class="label" for="group">묶음</label>
        <select id="group" v-model="form.group" class="input">
          <option v-for="group in CHECK_GROUPS" :key="group" :value="group">{{ group }}</option>
        </select>
      </div>
      <div class="field" data-field="title">
        <label class="label" for="title">내용</label>
        <input id="title" v-model="form.title" class="input" type="text" maxlength="80" :aria-invalid="invalid('title')">
        <FieldError :text="errors.title" />
      </div>
      <div class="field">
        <label class="label" for="note">메모 (없어도 돼요)</label>
        <input id="note" v-model="form.note" class="input" type="text" maxlength="200">
      </div>
      <div class="field" data-field="due">
        <label class="label" for="due">언제까지 (없어도 돼요)</label>
        <input id="due" v-model="form.due" class="input" type="date" :aria-invalid="invalid('due')">
        <FieldError :text="errors.due" />
      </div>
    </form>

    <button v-if="!isNew" type="button" class="btn danger block" @click="remove"><Icon name="trash" />이 항목 지우기</button>

    <div class="bottom-actions">
      <div class="inner">
        <button type="submit" form="edit-form" class="btn primary large block"><Icon name="device-floppy" />저장</button>
      </div>
    </div>
  </main>
  <main v-else class="page">
    <section class="card empty"><h1>이 항목을 찾을 수 없어요</h1><RouterLink class="btn" to="/checklist">체크리스트로</RouterLink></section>
  </main>
</template>
