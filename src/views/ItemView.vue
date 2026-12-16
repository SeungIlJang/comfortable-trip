<script setup>
// 일정 하나: 언제·어디서, 정하기(후보), 연결된 예약과 가이드, 링크, 원문
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import CandidatePicker from '../components/CandidatePicker.vue'
import QuestionNote from '../components/QuestionNote.vue'
import LinkList from '../components/LinkList.vue'
import { currentTrip, decideItem } from '../store/trips.js'
import { now } from '../time/clock.js'
import { itemTimezone, dayTimezone, chosenOption, itemSpan } from '../trip/timeline.js'
import { phoneTimezone, guidesFor } from '../trip/now.js'
import { instantToZoned } from '../time/zoned.js'
import { buyState, homeToday } from '../trip/buy.js'
import { buyBadge, timeLabel, zoneName } from '../trip/labels.js'
import { dateLabel, BOOKING_TYPE_ICONS } from '../utils/format.js'
import { showToast } from '../store/toast.js'
import { josa } from '../import/messages.js'

const route = useRoute()
const router = useRouter()
const record = computed(() => currentTrip.value)
const doc = computed(() => record.value.doc)
const found = computed(() => {
  for (const [index, day] of doc.value.days.entries()) {
    const item = day.items.find(entry => entry.id === route.params.id)
    if (item) return { day, item, index }
  }
  return null
})
const item = computed(() => found.value?.item)
const day = computed(() => found.value?.day)
const booking = computed(() => item.value?.bookingId ? doc.value.bookings.find(entry => entry.id === item.value.bookingId) : null)
const bookingBadge = computed(() => booking.value && buyBadge(booking.value, buyState(booking.value, homeToday(doc.value, now.value))))
const option = computed(() => item.value?.option ? day.value.options.find(entry => entry.id === item.value.option) : null)
const optionHidden = computed(() => {
  const pick = chosenOption(day.value, record.value.state?.chosenOptions)
  return option.value && pick && pick !== option.value.id
})
const tz = computed(() => item.value && itemTimezone(doc.value, day.value, item.value))
// 폰의 시간대가 그곳과 다르면(예: 출발 전 한국에서 파리 일정을 볼 때) 폰 시각으로도 보여 준다
const phoneTime = computed(() => {
  const phone = phoneTimezone()
  if (!item.value?.time || !phone) return null
  const start = instantToZoned(itemSpan(doc.value, day.value, item.value).start, phone)
  if (start.date === day.value.date && start.time === item.value.time) return null
  return { zone: zoneName(phone), text: `${start.date === day.value.date ? '' : `${dateLabel(start.date)} `}${start.time}` }
})
const guides = computed(() => item.value ? guidesFor(doc.value, item.value) : [])

function back() {
  if (window.history.state?.back) router.back()
  else router.push(`/days?date=${day.value?.date ?? ''}`)
}

async function decide(name) {
  await decideItem(record.value.id, item.value.id, name)
  showToast(name ? `${josa(name, '으로', '로')} 정했어요` : '아직 안 정함으로 바꿨어요')
}
</script>

<template>
  <main v-if="item" class="page">
    <div class="top-bar">
      <button type="button" class="icon-button" aria-label="뒤로" @click="back"><Icon name="arrow-left" /></button>
      <RouterLink class="btn compact" :to="`/edit/item/${item.id}`"><Icon name="pencil" :size="20" />고치기</RouterLink>
    </div>
    <header class="page-head">
      <span class="eyebrow">{{ found.index + 1 }}일차 · {{ dateLabel(day.date) }}</span>
      <h1>{{ item.title }}</h1>
      <p class="display" style="font-size:var(--font-title)">{{ timeLabel(item) }}</p>
      <p v-if="item.time" class="small">{{ zoneName(tz) }} 시각<template v-if="tz !== dayTimezone(doc, day)"> (그날 머무는 곳과 시간대가 달라요)</template></p>
      <p v-if="phoneTime" class="small muted">휴대폰({{ phoneTime.zone }}) 시각으로 {{ phoneTime.text }}</p>
    </header>

    <div v-if="option" class="notice" :class="optionHidden ? 'warn' : 'info'">
      <Icon name="arrows-split" class="icon" />
      <div class="body small">
        <b>{{ option.title }}의 일정이에요.</b>
        <span v-if="optionHidden">이날은 다른 안으로 정해서 알림과 지금 할 일에는 나오지 않아요.</span>
      </div>
    </div>

    <QuestionNote :ref-id="item.id" />

    <section v-if="item.candidates.length" class="card" :class="{ todo: !item.place }">
      <h2 class="section-title"><Icon name="help-circle" />{{ item.place ? '정한 곳' : '어디로 갈지 정해 주세요' }}</h2>
      <CandidatePicker :candidates="item.candidates" :current="item.place" @choose="decide" />
    </section>

    <section v-if="(item.place && !item.candidates.length) || item.address || item.detail" class="card">
      <dl class="facts">
        <template v-if="item.place && !item.candidates.length"><dt>장소</dt><dd>{{ item.place }}</dd></template>
        <template v-if="item.address"><dt>주소</dt><dd>{{ item.address }}</dd></template>
      </dl>
      <p v-if="item.detail" style="white-space:pre-line">{{ item.detail }}</p>
    </section>

    <RouterLink v-if="booking" class="card" :to="`/buy/${booking.id}`" style="text-decoration:none;color:inherit">
      <div class="row-with-action">
        <Icon :name="BOOKING_TYPE_ICONS[booking.type]" />
        <div style="flex:1;display:flex;flex-direction:column;gap:4px">
          <span class="label">이 일정에서 쓰는 예약</span>
          <b>{{ booking.title }}</b>
          <span class="status" :class="bookingBadge.tone" style="align-self:flex-start"><Icon :name="bookingBadge.icon" :size="18" />{{ bookingBadge.text }}</span>
          <span v-if="booking.confirmation" class="small">예약번호 {{ booking.confirmation }}</span>
        </div>
        <Icon name="chevron-right" />
      </div>
    </RouterLink>

    <RouterLink v-for="entry in guides" :key="entry.id" class="btn block large" :to="`/guide/${entry.id}`"><Icon name="list-check" />{{ entry.title }} 따라 하기</RouterLink>

    <LinkList :links="item.links" />

    <p v-if="item.source" class="source"><Icon name="quote" :size="18" />{{ item.source }}</p>
  </main>
  <main v-else class="page">
    <section class="card empty">
      <h1>이 일정을 찾을 수 없어요</h1>
      <RouterLink class="btn" to="/days">일정으로</RouterLink>
    </section>
  </main>
</template>
