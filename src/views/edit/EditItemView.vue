<script setup>
// 일정 고치기·넣기. 날짜를 바꾸면 그 날로 옮긴다.
import { computed, reactive } from 'vue'
import { useRoute } from 'vue-router'
import Icon from '../../components/Icon.vue'
import FieldError from '../../components/FieldError.vue'
import LinksEditor from '../../components/LinksEditor.vue'
import { saveItem, removeEntry, restoreEntry } from '../../store/trips.js'
import { checkItem } from '../../trip/edit.js'
import { dayTimezone } from '../../trip/timeline.js'
import { zoneName, tripZones } from '../../trip/labels.js'
import { dateLabel } from '../../utils/format.js'
import { showToast } from '../../store/toast.js'
import { useEditor, copy } from './useEditor.js'

const route = useRoute()
const isNew = route.params.id === 'new'
const { record, doc, errors, back, check, invalid } = useEditor(() => (isNew ? `/days?date=${route.query.date ?? ''}` : `/days/item/${route.params.id}`))
const found = computed(() => {
  for (const day of doc.value.days) {
    const item = day.items.find(entry => entry.id === route.params.id)
    if (item) return { day, item }
  }
  return null
})
const zones = computed(() => tripZones(doc.value))

function initial() {
  if (found.value) {
    const value = copy(found.value.item)
    for (const key of ['time', 'endTime', 'timezone', 'place', 'address', 'detail']) value[key] ??= ''
    value['@day'] = found.value.day.date
    return value
  }
  const date = doc.value.days.some(day => day.date === route.query.date) ? route.query.date : doc.value.days[0]?.date
  return { id: null, '@day': date, time: '', endTime: '', timezone: '', title: '', place: '', address: '', detail: '', option: route.query.option ?? null, candidates: [], bookingId: null, guideId: null, links: [], source: null }
}
const form = reactive(initial())
const day = computed(() => doc.value.days.find(entry => entry.date === form['@day']))
const dayZone = computed(() => day.value ? zoneName(dayTimezone(doc.value, day.value)) : '')

async function save() {
  if (day.value && form.option && !day.value.options.some(option => option.id === form.option)) form.option = null
  if (!check(checkItem(form, doc.value))) return
  const { '@day': date, ...input } = copy(form)
  const saved = await saveItem(record.value.id, date, input)
  showToast(isNew ? '일정을 넣었어요' : '고쳤어요', 'check')
  back(isNew ? `/days/item/${saved.id}` : null)
}

async function remove() {
  const tripId = record.value.id
  const removed = await removeEntry(tripId, 'item', form.id)
  showToast(`${removed.entry.title}: 지웠어요`, 'trash', { label: '되돌리기', run: () => restoreEntry(tripId, removed) })
  back(`/days?date=${removed.date}`)
}
</script>

<template>
  <main v-if="isNew || found" class="page has-actions">
    <div class="top-bar">
      <button type="button" class="icon-button" aria-label="고치지 않고 뒤로" @click="back()"><Icon name="arrow-left" /></button>
    </div>
    <h1>{{ isNew ? '일정 넣기' : '일정 고치기' }}</h1>

    <form id="edit-form" class="section" novalidate @submit.prevent="save">
      <section class="card">
        <div class="field" data-field="title">
          <label class="label" for="title">할 일</label>
          <input id="title" v-model="form.title" class="input" type="text" maxlength="80" placeholder="예: 성산일출봉 오르기" :aria-invalid="invalid('title')">
          <FieldError :text="errors.title" />
        </div>
        <div class="field" data-field="@day">
          <label class="label" for="day">날짜</label>
          <select id="day" v-model="form['@day']" class="input" :aria-invalid="invalid('@day')">
            <option v-for="(entry, index) in doc.days" :key="entry.date" :value="entry.date">{{ index + 1 }}일차 · {{ dateLabel(entry.date) }}</option>
          </select>
          <FieldError :text="errors['@day']" />
        </div>
        <div class="form-grid">
          <div class="field" data-field="time">
            <label class="label" for="time">시각 (없어도 돼요)</label>
            <input id="time" v-model="form.time" class="input" type="time" :aria-invalid="invalid('time')">
            <FieldError :text="errors.time" />
          </div>
          <div class="field" data-field="endTime">
            <label class="label" for="end-time">끝나는 시각</label>
            <input id="end-time" v-model="form.endTime" class="input" type="time" :disabled="!form.time" :aria-invalid="invalid('endTime')">
            <FieldError :text="errors.endTime" />
          </div>
        </div>
        <div class="field" data-field="timezone">
          <label class="label" for="tz">어느 곳의 시각인가요</label>
          <select id="tz" v-model="form.timezone" class="input">
            <option value="">그날 머무는 곳 ({{ dayZone }}) 시각</option>
            <option v-for="zone in zones" :key="zone" :value="zone">{{ zoneName(zone) }} 시각</option>
          </select>
          <FieldError :text="errors.timezone" />
        </div>
        <div v-if="day?.options.length" class="field">
          <label class="label" for="option">어느 안의 일정인가요</label>
          <select id="option" v-model="form.option" class="input">
            <option :value="null">어느 안이든 해요</option>
            <option v-for="option in day.options" :key="option.id" :value="option.id">{{ option.title }}</option>
          </select>
        </div>
      </section>

      <section class="card">
        <div class="field">
          <label class="label" for="place">장소</label>
          <input id="place" v-model="form.place" class="input" type="text" maxlength="80">
          <p v-if="form.candidates.length" class="small muted">후보 {{ form.candidates.length }}곳은 그대로 남아요. 고르기는 일정 화면에서 해요.</p>
        </div>
        <div class="field">
          <label class="label" for="address">주소</label>
          <input id="address" v-model="form.address" class="input" type="text" maxlength="200">
        </div>
        <div class="field">
          <label class="label" for="detail">설명</label>
          <textarea id="detail" v-model="form.detail" class="input plain" maxlength="1000" />
        </div>
        <div v-if="doc.bookings.length" class="field">
          <label class="label" for="booking">이 일정에서 쓰는 예약</label>
          <select id="booking" v-model="form.bookingId" class="input">
            <option :value="null">없음</option>
            <option v-for="booking in doc.bookings" :key="booking.id" :value="booking.id">{{ booking.title }}</option>
          </select>
        </div>
        <div v-if="doc.guides.length" class="field">
          <label class="label" for="guide">따라 할 가이드</label>
          <select id="guide" v-model="form.guideId" class="input">
            <option :value="null">없음</option>
            <option v-for="guide in doc.guides" :key="guide.id" :value="guide.id">{{ guide.title }}</option>
          </select>
        </div>
        <div data-field="links"><LinksEditor v-model="form.links" :error="errors.links" /></div>
      </section>
    </form>

    <button v-if="!isNew" type="button" class="btn danger block" @click="remove"><Icon name="trash" />이 일정 지우기</button>

    <div class="bottom-actions">
      <div class="inner">
        <button type="submit" form="edit-form" class="btn primary large block"><Icon name="device-floppy" />저장</button>
      </div>
    </div>
  </main>
  <main v-else class="page">
    <section class="card empty"><h1>이 일정을 찾을 수 없어요</h1><RouterLink class="btn" to="/days">일정으로</RouterLink></section>
  </main>
</template>
