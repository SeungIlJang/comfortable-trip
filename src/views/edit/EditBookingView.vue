<script setup>
// 예약 고치기·넣기. 후보 목록은 여기서 고치지 않고 그대로 둔다(예약 화면에서 고르기).
import { computed, reactive } from 'vue'
import { useRoute } from 'vue-router'
import Icon from '../../components/Icon.vue'
import FieldError from '../../components/FieldError.vue'
import LinksEditor from '../../components/LinksEditor.vue'
import { saveBooking, removeEntry, restoreEntry } from '../../store/trips.js'
import { checkBooking } from '../../trip/edit.js'
import { BOOKING_TYPES } from '../../import/validate.js'
import { BOOKING_TYPE_LABELS } from '../../utils/format.js'
import { buyWords, purchaseLabels, PURCHASE_ORDER, START_LABEL, END_LABEL, zoneName, tripZones } from '../../trip/labels.js'
import { showToast } from '../../store/toast.js'
import { useEditor, copy } from './useEditor.js'

const route = useRoute()
const isNew = route.params.id === 'new'
const { record, doc, errors, back, check, invalid } = useEditor(() => (isNew ? '/buy' : `/buy/${route.params.id}`))
const original = computed(() => doc.value.bookings.find(entry => entry.id === route.params.id) ?? null)
const zones = computed(() => tripZones(doc.value))
const home = doc.value.trip.homeTimezone

const emptyPoint = () => ({ place: '', date: '', time: '', timezone: home })
function initial() {
  if (original.value) {
    const value = copy(original.value)
    value.start ??= emptyPoint()
    value.end ??= emptyPoint()
    value.price ??= { amount: '', amountMax: '', currency: 'KRW', per: null }
    for (const point of [value.start, value.end]) for (const key of ['place', 'date', 'time']) point[key] ??= ''
    for (const key of ['deadline', 'where', 'url']) value.purchase[key] ??= ''
    for (const key of ['provider', 'confirmation', 'notes']) value[key] ??= ''
    value.price.amount ??= ''
    value.price.amountMax ??= ''
    return value
  }
  return {
    id: null, type: route.query.type ?? 'ticket', title: '', provider: '', decided: true, candidates: [],
    start: emptyPoint(), end: emptyPoint(),
    purchase: { status: 'todo', deadline: '', where: '', url: '' },
    price: { amount: '', amountMax: '', currency: 'KRW', per: null },
    confirmation: '', notes: '', guideId: null, links: [], source: null
  }
}
const form = reactive(initial())
const startWord = computed(() => START_LABEL[form.type] ?? '시작')
const endWord = computed(() => END_LABEL[form.type] ?? '끝')

function toNumber(value) {
  if (value === '' || value === null || value === undefined) return null
  const number = Number(String(value).replace(/,/g, ''))
  return Number.isFinite(number) ? number : NaN
}

async function save() {
  const input = copy(form)
  input.price.amount = toNumber(input.price.amount)
  input.price.amountMax = toNumber(input.price.amountMax)
  if (input.price.amount === null) input.price = null
  // 날짜도 시각도 장소도 없으면 그 끝은 비운다
  for (const key of ['start', 'end']) if (!input[key].place && !input[key].date && !input[key].time) input[key] = { place: null, date: null, time: null, timezone: input[key].timezone || null }
  if (!check(checkBooking({ ...input, price: input.price ?? null }))) return
  const saved = await saveBooking(record.value.id, input)
  showToast(isNew ? '예약을 넣었어요' : '고쳤어요', 'check')
  back(isNew ? `/buy/${saved.id}` : null)
}

async function remove() {
  const tripId = record.value.id
  const removed = await removeEntry(tripId, 'booking', form.id)
  showToast(`${removed.entry.title}: 지웠어요`, 'trash', { label: '되돌리기', run: () => restoreEntry(tripId, removed) })
  back('/buy')
}
</script>

<template>
  <main v-if="isNew || original" class="page has-actions">
    <div class="top-bar">
      <button type="button" class="icon-button" aria-label="고치지 않고 뒤로" @click="back()"><Icon name="arrow-left" /></button>
    </div>
    <h1>{{ isNew ? '예약 넣기' : '예약 고치기' }}</h1>

    <form id="edit-form" class="section" novalidate @submit.prevent="save">
      <section class="card">
        <div class="field" data-field="type">
          <label class="label" for="type">종류</label>
          <select id="type" v-model="form.type" class="input">
            <option v-for="type in BOOKING_TYPES" :key="type" :value="type">{{ BOOKING_TYPE_LABELS[type] }}</option>
          </select>
        </div>
        <div class="field" data-field="title">
          <label class="label" for="title">이름</label>
          <input id="title" v-model="form.title" class="input" type="text" maxlength="80" placeholder="예: 김포 → 제주 비행기" :aria-invalid="invalid('title')">
          <FieldError :text="errors.title" />
        </div>
        <div class="field">
          <label class="label" for="provider">업체·정한 곳</label>
          <input id="provider" v-model="form.provider" class="input" type="text" maxlength="80">
          <p v-if="form.candidates.length" class="small muted">후보 {{ form.candidates.length }}개는 그대로 남아요. 고르기는 예약 화면에서 해요.</p>
        </div>
        <label class="check-line"><input v-model="form.decided" type="checkbox">어디로 할지 정했어요</label>
      </section>

      <fieldset v-for="key in ['start', 'end']" :key="key" class="card">
        <legend class="sr-only">{{ key === 'start' ? startWord : endWord }}</legend>
        <h2>{{ key === 'start' ? startWord : endWord }}</h2>
        <div class="field">
          <label class="label" :for="`${key}-place`">장소</label>
          <input :id="`${key}-place`" v-model="form[key].place" class="input" type="text" maxlength="80">
        </div>
        <div class="form-grid">
          <div class="field" :data-field="`${key}.date`">
            <label class="label" :for="`${key}-date`">날짜</label>
            <input :id="`${key}-date`" v-model="form[key].date" class="input" type="date" :aria-invalid="invalid(`${key}.date`)">
            <FieldError :text="errors[`${key}.date`]" />
          </div>
          <div class="field" :data-field="`${key}.time`">
            <label class="label" :for="`${key}-time`">시각</label>
            <input :id="`${key}-time`" v-model="form[key].time" class="input" type="time" :aria-invalid="invalid(`${key}.time`)">
            <FieldError :text="errors[`${key}.time`]" />
          </div>
        </div>
        <div class="field" :data-field="`${key}.timezone`">
          <label class="label" :for="`${key}-tz`">어느 곳의 시각인가요</label>
          <select :id="`${key}-tz`" v-model="form[key].timezone" class="input" :aria-invalid="invalid(`${key}.timezone`)">
            <option v-for="zone in zones" :key="zone" :value="zone">{{ zoneName(zone) }} 시각</option>
            <option v-if="form[key].timezone && !zones.includes(form[key].timezone)" :value="form[key].timezone">{{ zoneName(form[key].timezone) }} 시각</option>
          </select>
          <FieldError :text="errors[`${key}.timezone`]" />
        </div>
      </fieldset>

      <section class="card">
        <h2>예약·구매</h2>
        <div class="field">
          <span id="status-label" class="label">{{ buyWords(form.type).ask }}</span>
          <div class="segmented four" role="group" aria-labelledby="status-label">
            <button v-for="status in PURCHASE_ORDER" :key="status" type="button" :aria-pressed="form.purchase.status === status ? 'true' : 'false'" @click="form.purchase.status = status">
              <Icon v-if="form.purchase.status === status" name="check" :size="20" />{{ purchaseLabels(form.type)[status] }}
            </button>
          </div>
        </div>
        <div class="field" data-field="purchase.deadline">
          <label class="label" for="deadline">{{ buyWords(form.type).when }} (없어도 돼요)</label>
          <input id="deadline" v-model="form.purchase.deadline" class="input" type="date" :aria-invalid="invalid('purchase.deadline')">
          <FieldError :text="errors['purchase.deadline']" />
        </div>
        <div class="field">
          <label class="label" for="where">사는 곳</label>
          <input id="where" v-model="form.purchase.where" class="input" type="text" maxlength="80" placeholder="예: 항공사 앱">
        </div>
        <div class="field" data-field="purchase.url">
          <label class="label" for="buy-url">사는 곳 링크</label>
          <input id="buy-url" v-model="form.purchase.url" class="input" type="url" inputmode="url" maxlength="500" placeholder="https://" :aria-invalid="invalid('purchase.url')">
          <FieldError :text="errors['purchase.url']" />
        </div>
        <div class="form-grid">
          <div class="field" data-field="price.amount">
            <label class="label" for="amount">금액</label>
            <input id="amount" v-model="form.price.amount" class="input" type="text" inputmode="decimal" maxlength="15" :aria-invalid="invalid('price.amount')">
            <FieldError :text="errors['price.amount']" />
          </div>
          <div class="field" data-field="price.amountMax">
            <label class="label" for="amount-max">최대 (범위일 때)</label>
            <input id="amount-max" v-model="form.price.amountMax" class="input" type="text" inputmode="decimal" maxlength="15" :aria-invalid="invalid('price.amountMax')">
            <FieldError :text="errors['price.amountMax']" />
          </div>
          <div class="field" data-field="price.currency">
            <label class="label" for="currency">통화</label>
            <input id="currency" v-model="form.price.currency" class="input" type="text" maxlength="3" autocapitalize="characters" placeholder="KRW" :aria-invalid="invalid('price.currency')">
            <FieldError :text="errors['price.currency']" />
          </div>
          <div class="field">
            <label class="label" for="per">기준</label>
            <select id="per" v-model="form.price.per" class="input">
              <option :value="null">모름</option>
              <option value="person">1인</option>
              <option value="total">전체</option>
            </select>
          </div>
        </div>
      </section>

      <section class="card">
        <h2>더 적어 둘 것</h2>
        <div class="field">
          <label class="label" for="confirmation">예약번호</label>
          <input id="confirmation" v-model="form.confirmation" class="input" type="text" maxlength="60" autocomplete="off">
        </div>
        <div class="field">
          <label class="label" for="notes">알아둘 것</label>
          <textarea id="notes" v-model="form.notes" class="input plain" maxlength="1000" />
        </div>
        <div v-if="doc.guides.length" class="field">
          <label class="label" for="guide">따라 할 가이드</label>
          <select id="guide" v-model="form.guideId" class="input">
            <option :value="null">없음</option>
            <option v-for="guide in doc.guides" :key="guide.id" :value="guide.id">{{ guide.title }}</option>
          </select>
        </div>
        <div data-field="links"><LinksEditor v-model="form.links" :error="errors.links" /></div>
        <p class="small muted">카드번호나 비밀번호는 적지 마세요.</p>
      </section>
    </form>

    <button v-if="!isNew" type="button" class="btn danger block" @click="remove"><Icon name="trash" />이 예약 지우기</button>

    <div class="bottom-actions">
      <div class="inner">
        <button type="submit" form="edit-form" class="btn primary large block"><Icon name="device-floppy" />저장</button>
      </div>
    </div>
  </main>
  <main v-else class="page">
    <section class="card empty"><h1>이 예약을 찾을 수 없어요</h1><RouterLink class="btn" to="/buy">예약·구매로</RouterLink></section>
  </main>
</template>
