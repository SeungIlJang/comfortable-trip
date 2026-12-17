<script setup>
// 여행 정보 고치기: 이름, 인원, 메모. 날짜·도시를 바꾸면 모든 날이 바뀌어서 여기서는 고치지 않고 "AI로 고치기"를 안내한다.
import { reactive } from 'vue'
import Icon from '../../components/Icon.vue'
import FieldError from '../../components/FieldError.vue'
import { saveTripInfo, saveNotes } from '../../store/trips.js'
import { checkTrip } from '../../trip/edit.js'
import { periodLabel } from '../../utils/format.js'
import { showToast } from '../../store/toast.js'
import { useEditor, copy } from './useEditor.js'

const { record, doc, errors, back, check, invalid } = useEditor('/trip')
const form = reactive({
  title: doc.value.trip.title ?? '',
  travelers: doc.value.trip.travelers ?? '',
  notes: copy(doc.value.notes).map(note => ({ title: note.title ?? '', text: note.text ?? '' }))
})

async function save() {
  const travelers = form.travelers === '' || form.travelers === null ? null : Number(form.travelers)
  if (!check(checkTrip({ title: form.title, travelers }))) return
  await saveTripInfo(record.value.id, { title: form.title, travelers })
  if (JSON.stringify(form.notes.filter(note => note.title.trim() || note.text.trim())) !== JSON.stringify(doc.value.notes.map(note => ({ title: note.title ?? '', text: note.text ?? '' })))) {
    await saveNotes(record.value.id, form.notes)
  }
  showToast('고쳤어요', 'check')
  back()
}
</script>

<template>
  <main class="page has-actions">
    <div class="top-bar">
      <button type="button" class="icon-button" aria-label="고치지 않고 뒤로" @click="back()"><Icon name="arrow-left" /></button>
    </div>
    <h1>여행 정보 고치기</h1>

    <form id="edit-form" class="section" novalidate @submit.prevent="save">
      <section class="card">
        <div class="field" data-field="title">
          <label class="label" for="title">여행 이름</label>
          <input id="title" v-model="form.title" class="input" type="text" maxlength="80" :aria-invalid="invalid('title')">
          <FieldError :text="errors.title" />
        </div>
        <div class="field" data-field="travelers">
          <label class="label" for="travelers">인원 (모르면 비워 두세요)</label>
          <input id="travelers" v-model="form.travelers" class="input" type="number" inputmode="numeric" min="1" max="99" style="max-width:8em" :aria-invalid="invalid('travelers')">
          <FieldError :text="errors.travelers" />
        </div>
        <div class="notice info">
          <Icon name="info-circle" class="icon" />
          <div class="body small">
            <span><b>{{ periodLabel(doc.trip.startDate, doc.trip.endDate) }}</b></span>
            <span>날짜나 도시를 바꾸려면 여행 화면의 'AI로 고치기'를 쓰세요. 모든 날의 일정이 함께 바뀌어야 해서요.</span>
          </div>
        </div>
      </section>

      <section class="card">
        <h2>메모</h2>
        <div v-for="(note, index) in form.notes" :key="index" class="step-edit">
          <div class="row-with-action">
            <label class="label" style="flex:1" :for="`note-title-${index}`">제목</label>
            <button type="button" class="icon-button" :aria-label="`메모 ${index + 1} 지우기`" @click="form.notes.splice(index, 1)"><Icon name="trash" /></button>
          </div>
          <input :id="`note-title-${index}`" v-model="note.title" class="input" type="text" maxlength="80">
          <label class="label" :for="`note-text-${index}`">내용</label>
          <textarea :id="`note-text-${index}`" v-model="note.text" class="input plain" maxlength="2000" />
        </div>
        <button type="button" class="btn block" @click="form.notes.push({ title: '', text: '' })"><Icon name="plus" />메모 넣기</button>
      </section>
    </form>

    <div class="bottom-actions">
      <div class="inner">
        <button type="submit" form="edit-form" class="btn primary large block"><Icon name="device-floppy" />저장</button>
      </div>
    </div>
  </main>
</template>
