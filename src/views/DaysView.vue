<script setup>
// 일정: 날짜별로 접어 둔다. 여행 중에는 오늘이 열려 있다.
// A안·B안이 있는 날은 고르기 전엔 나란히 비교하고, 고르면 그 안만 보인다(언제든 바꿀 수 있다).
import { computed, onMounted, nextTick, ref } from 'vue'
import { useRoute } from 'vue-router'
import Icon from '../components/Icon.vue'
import BackButton from '../components/BackButton.vue'
import { currentTrip, chooseOption } from '../store/trips.js'
import { now } from '../time/clock.js'
import { phaseOf, todayOf, chosenOption, optionLanes, activeItems, dayTimezone, itemTimezone, destinationOf } from '../trip/timeline.js'
import { itemUndecided } from '../trip/decide.js'
import { zoneName } from '../trip/labels.js'
import { dateLabel, BOOKING_TYPE_ICONS } from '../utils/format.js'
import { showToast } from '../store/toast.js'
import { guideProgress } from '../trip/guide.js'
import { josa } from '../import/messages.js'

const route = useRoute()
const record = computed(() => currentTrip.value)
const doc = computed(() => record.value.doc)
const chosen = computed(() => record.value.state?.chosenOptions ?? {})
const phase = computed(() => phaseOf(doc.value, now.value))
const today = computed(() => phase.value === 'during' ? todayOf(doc.value, now.value) : null)
// 처음 열어 둘 날: 주소의 ?date=, 여행 중이면 오늘, 아니면 첫날
const openDate = ref(route.query.date ?? null)
const initiallyOpen = day => openDate.value ? day.date === openDate.value : today.value ? day === today.value : phase.value === 'before' && day === doc.value.days[0]

const bookingOf = id => doc.value.bookings.find(booking => booking.id === id)
const shownItems = day => chosenOption(day, chosen.value) ? activeItems(day, chosen.value) : day.items.filter(item => item.option === null)
const sharedOnly = day => day.options.length && !chosenOption(day, chosen.value)
const zoneNote = (day, item) => {
  const tz = itemTimezone(doc.value, day, item)
  return tz !== dayTimezone(doc.value, day) ? `${zoneName(tz)} 시각` : ''
}

async function choose(day, option) {
  const tripId = record.value.id
  const before = chosen.value[day.date] ?? null
  await chooseOption(tripId, day.date, option?.id ?? null)
  if (option) showToast(`${josa(option.title, '으로', '로')} 정했어요`, 'check', { label: '되돌리기', run: () => chooseOption(tripId, day.date, before) })
  else showToast('다시 비교할 수 있어요', 'arrows-split')
}

onMounted(async () => {
  if (!openDate.value) return
  await nextTick()
  // 골라야 하는 날이면 고르는 자리로 바로 간다. 위쪽의 같은 일정에 가려 고를 것이 없어 보이지 않게
  const target = document.getElementById(`choose-${openDate.value}`) ?? document.getElementById(`day-${openDate.value}`)
  target?.scrollIntoView({ block: 'start' })
})
</script>

<template>
  <main class="page">
    <div class="top-bar"><BackButton /></div>
    <header class="page-head">
      <h1>일정</h1>
      <p>시각은 그곳의 현지 시각이에요.</p>
    </header>

    <details
      v-for="(day, index) in doc.days"
      :id="`day-${day.date}`"
      :key="day.date"
      class="fold day-fold"
      :class="{ 'is-today': day === today }"
      :open="initiallyOpen(day)"
    >
      <summary>
        <span class="day-title">
          <span class="label">{{ index + 1 }}일차 · {{ dateLabel(day.date) }}<template v-if="destinationOf(doc, day)"> · {{ destinationOf(doc, day).name }}</template></span>
          <span>{{ day.title || '일정' }}</span>
          <span v-if="day === today" class="status info" style="align-self:flex-start"><Icon name="calendar-event" :size="18" />오늘</span>
          <span v-if="sharedOnly(day)" class="status todo" style="align-self:flex-start"><Icon name="arrows-split" :size="18" />계획 고르기</span>
        </span>
        <Icon class="chev" name="chevron-down" />
      </summary>
      <div class="fold-body">
        <!-- 안을 고른 날: 고른 안 표시와 바꾸기 -->
        <div v-if="chosenOption(day, chosen)" class="notice info">
          <Icon name="arrows-split" class="icon" />
          <div class="body">
            <b>{{ josa(day.options.find(option => option.id === chosenOption(day, chosen)).title, '으로', '로') }} 정했어요</b>
            <span class="small">다른 안의 일정은 숨겨 두었어요. 알림과 지금 할 일도 이 안으로 해요.</span>
            <button type="button" class="btn compact" style="align-self:flex-start" @click="choose(day, null)">다른 안과 다시 비교</button>
          </div>
        </div>

        <ul v-if="shownItems(day).length" class="tap-list">
          <li v-for="item in shownItems(day)" :key="item.id">
            <RouterLink class="tap-row" :to="`/days/item/${item.id}`">
              <span class="time" :class="{ unknown: !item.time }">{{ item.time ?? '시각 미정' }}</span>
              <span class="main">
                <b>{{ item.title }}</b>
                <span v-if="item.place || zoneNote(day, item)" class="small muted">{{ [item.place, zoneNote(day, item)].filter(Boolean).join(' · ') }}</span>
                <span v-if="item.endTime" class="small muted">~{{ item.endTime }}{{ item.endTime < item.time ? ' (다음 날)' : '' }}</span>
                <span v-if="itemUndecided(item)" class="status todo" style="align-self:flex-start"><Icon name="help-circle" :size="18" />정해야 함 · 후보 {{ item.candidates.length }}곳</span>
              </span>
              <span class="end">
                <Icon v-if="item.bookingId && bookingOf(item.bookingId)" :name="BOOKING_TYPE_ICONS[bookingOf(item.bookingId).type]" :size="20" :label="bookingOf(item.bookingId).title" />
                <Icon name="chevron-right" />
              </span>
            </RouterLink>
          </li>
        </ul>

        <!-- 아직 안 고른 날: 나란히 비교 -->
        <template v-if="sharedOnly(day)">
          <div :id="`choose-${day.date}`" class="notice warn choose-here">
            <Icon name="arrows-split" class="icon" />
            <div class="body">
              <b>계획을 골라 주세요</b>
              <span class="small">{{ shownItems(day).length ? '위 일정은 어느 안이든 같아요. ' : '' }}이날은 계획이 {{ day.options.length }}가지예요. 비교해 보고 하나를 골라 주세요.</span>
            </div>
          </div>
          <div class="compare" role="group" :aria-label="`${dateLabel(day.date)} 계획 비교`">
            <section v-for="lane in optionLanes(day)" :key="lane.option.id" class="lane">
              <h3>{{ lane.option.title }}</h3>
              <p v-if="lane.option.condition" class="small muted">{{ lane.option.condition }}</p>
              <ol>
                <li v-for="item in lane.items.filter(entry => entry.option !== null)" :key="item.id">
                  <b>{{ item.time ?? '미정' }}</b>
                  <span>{{ item.title }}</span>
                </li>
              </ol>
              <button type="button" class="btn primary" @click="choose(day, lane.option)">이 안으로</button>
            </section>
          </div>
        </template>

        <p v-if="!day.items.length" class="muted">이날은 정해진 일정이 없어요.</p>
        <RouterLink class="btn compact" style="align-self:flex-start" :to="{ path: '/edit/item/new', query: { date: day.date } }"><Icon name="plus" :size="20" />이날 일정 넣기</RouterLink>
      </div>
    </details>

    <section v-if="doc.guides.length" class="card">
      <h2 class="section-title"><Icon name="list-check" />따라 하기 안내 {{ doc.guides.length }}개</h2>
      <ul class="tap-list">
        <li v-for="guide in doc.guides" :key="guide.id">
          <RouterLink class="tap-row" :to="`/guide/${guide.id}`">
            <Icon class="lead" :name="guideProgress(guide, record.state?.guideProgress?.[guide.id]).complete ? 'circle-check' : 'list-check'" />
            <span class="main">
              <b>{{ guide.title }}</b>
              <span class="small muted">{{ [guide.date ? dateLabel(guide.date) : null, guide.when].filter(Boolean).join(' · ') }}</span>
              <span class="small">{{ guideProgress(guide, record.state?.guideProgress?.[guide.id]).count }} / {{ guide.steps.length }}단계 했어요</span>
            </span>
            <Icon class="end" name="chevron-right" />
          </RouterLink>
        </li>
      </ul>
    </section>
    <RouterLink class="btn block" to="/edit/guide/new"><Icon name="plus" />따라 하기 안내 넣기</RouterLink>
  </main>
</template>
