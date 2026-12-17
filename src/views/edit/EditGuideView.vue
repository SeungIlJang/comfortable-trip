<script setup>
// 가이드 고치기·넣기: 이름, 언제 보는지, 단계(순서 바꾸기·넣기·빼기)
import { computed, reactive } from 'vue'
import { useRoute } from 'vue-router'
import Icon from '../../components/Icon.vue'
import FieldError from '../../components/FieldError.vue'
import LinksEditor from '../../components/LinksEditor.vue'
import { saveGuide, removeEntry, restoreEntry } from '../../store/trips.js'
import { checkGuide } from '../../trip/edit.js'
import { showToast } from '../../store/toast.js'
import { useEditor, copy } from './useEditor.js'

const route = useRoute()
const isNew = route.params.id === 'new'
const { record, doc, errors, back, check, invalid } = useEditor(() => (isNew ? '/days' : `/guide/${route.params.id}`))
const original = computed(() => doc.value.guides.find(entry => entry.id === route.params.id) ?? null)

const blankStep = () => ({ id: null, title: '', detail: '', sign: '', links: [] })
function initial() {
  if (!original.value) return { id: null, title: '', when: '', date: '', links: [], steps: [blankStep()] }
  const value = copy(original.value)
  for (const key of ['when', 'date']) value[key] ??= ''
  for (const step of value.steps) for (const key of ['detail', 'sign']) step[key] ??= ''
  return value
}
const form = reactive(initial())

function move(index, by) {
  const [step] = form.steps.splice(index, 1)
  form.steps.splice(index + by, 0, step)
}
const addStep = () => form.steps.push(blankStep())
const removeStep = index => form.steps.splice(index, 1)

async function save() {
  if (!check(checkGuide(form))) return
  const saved = await saveGuide(record.value.id, copy(form))
  showToast(isNew ? '가이드를 넣었어요' : '고쳤어요', 'check')
  back(isNew ? `/guide/${saved.id}` : null)
}

async function remove() {
  const tripId = record.value.id
  const removed = await removeEntry(tripId, 'guide', form.id)
  showToast(`${removed.entry.title}: 지웠어요`, 'trash', { label: '되돌리기', run: () => restoreEntry(tripId, removed) })
  back('/days')
}
</script>

<template>
  <main v-if="isNew || original" class="page has-actions">
    <div class="top-bar">
      <button type="button" class="icon-button" aria-label="고치지 않고 뒤로" @click="back()"><Icon name="arrow-left" /></button>
    </div>
    <h1>{{ isNew ? '가이드 넣기' : '가이드 고치기' }}</h1>

    <form id="edit-form" class="section" novalidate @submit.prevent="save">
      <section class="card">
        <div class="field" data-field="title">
          <label class="label" for="title">이름</label>
          <input id="title" v-model="form.title" class="input" type="text" maxlength="80" placeholder="예: 공항에서 렌터카 찾기" :aria-invalid="invalid('title')">
          <FieldError :text="errors.title" />
        </div>
        <div class="field">
          <label class="label" for="when">언제 보나요 (없어도 돼요)</label>
          <input id="when" v-model="form.when" class="input" type="text" maxlength="80" placeholder="예: 제주공항 도착 후">
        </div>
        <div class="field" data-field="date">
          <label class="label" for="date">날짜 (없어도 돼요)</label>
          <input id="date" v-model="form.date" class="input" type="date" :aria-invalid="invalid('date')">
          <FieldError :text="errors.date" />
        </div>
      </section>

      <section class="card" data-field="steps">
        <h2>단계</h2>
        <FieldError :text="errors.steps" />
        <div v-for="(step, index) in form.steps" :key="index" class="step-edit">
          <div class="row-with-action">
            <b style="flex:1">{{ index + 1 }}단계</b>
            <div class="tools">
              <button type="button" class="icon-button" :disabled="index === 0" :aria-label="`${index + 1}단계를 위로`" @click="move(index, -1)"><Icon name="arrow-up" /></button>
              <button type="button" class="icon-button" :disabled="index === form.steps.length - 1" :aria-label="`${index + 1}단계를 아래로`" @click="move(index, 1)"><Icon name="arrow-down" /></button>
              <button type="button" class="icon-button" :aria-label="`${index + 1}단계 지우기`" @click="removeStep(index)"><Icon name="trash" /></button>
            </div>
          </div>
          <div class="field">
            <label class="label" :for="`step-title-${index}`">할 일</label>
            <input :id="`step-title-${index}`" v-model="step.title" class="input" type="text" maxlength="120">
          </div>
          <div class="field">
            <label class="label" :for="`step-sign-${index}`">찾을 표지판 글자 (없어도 돼요)</label>
            <input :id="`step-sign-${index}`" v-model="step.sign" class="input" type="text" maxlength="60" placeholder="예: 렌터카 셔틀 Rent-a-car">
          </div>
          <div class="field">
            <label class="label" :for="`step-detail-${index}`">설명 (없어도 돼요)</label>
            <textarea :id="`step-detail-${index}`" v-model="step.detail" class="input plain" maxlength="1000" />
          </div>
        </div>
        <button type="button" class="btn block" @click="addStep"><Icon name="plus" />단계 넣기</button>
      </section>

      <section class="card">
        <div data-field="links"><LinksEditor v-model="form.links" :error="errors.links" /></div>
      </section>
    </form>

    <button v-if="!isNew" type="button" class="btn danger block" @click="remove"><Icon name="trash" />이 가이드 지우기</button>

    <div class="bottom-actions">
      <div class="inner">
        <button type="submit" form="edit-form" class="btn primary large block"><Icon name="device-floppy" />저장</button>
      </div>
    </div>
  </main>
  <main v-else class="page">
    <section class="card empty"><h1>이 가이드를 찾을 수 없어요</h1><RouterLink class="btn" to="/days">일정으로</RouterLink></section>
  </main>
</template>
