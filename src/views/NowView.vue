<script setup>
// 지금 할 일: 그곳의 현지 시각, 지금 할 일정, 이어서 할 시각 미정 일정, 다음 일정까지 남은 시간.
// 현장에서 한 손으로 쓰도록 주요 버튼은 모두 아래쪽.
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import { currentTrip } from '../store/trips.js'
import { now } from '../time/clock.js'
import { nowView, guidesFor, durationLabel, clockLabels, phoneTimezone } from '../trip/now.js'
import { guideProgress } from '../trip/guide.js'
import { zoneName, timeLabel } from '../trip/labels.js'
import { dateLabel, BOOKING_TYPE_ICONS } from '../utils/format.js'

const router = useRouter()
const record = computed(() => currentTrip.value)
const doc = computed(() => record.value.doc)
const chosen = computed(() => record.value.state?.chosenOptions ?? {})
const view = computed(() => nowView(doc.value, chosen.value, now.value))
const clock = computed(() => clockLabels(now.value, view.value.here, phoneTimezone()))
const phoneZone = phoneTimezone()

const bookingOf = item => item.bookingId ? doc.value.bookings.find(booking => booking.id === item.bookingId) : null
const progressOf = guide => guideProgress(guide, record.value.state?.guideProgress?.[guide.id])

// 아래 큰 버튼: 지금 → 이어서 → 다음 순서로 처음 만나는 가이드
const mainGuide = computed(() => {
  const rows = [view.value.current, ...view.value.between, view.value.next].filter(Boolean)
  for (const row of rows) {
    const guide = guidesFor(doc.value, row.item).find(entry => !progressOf(entry).complete) ?? guidesFor(doc.value, row.item)[0]
    if (guide) return guide
  }
  return null
})

const isOtherDay = row => row && view.value.today && row.day !== view.value.today
const zoneNote = row => row.tz !== view.value.here ? ` (${zoneName(row.tz)} 시각)` : ''

function back() {
  if (window.history.state?.back) router.back()
  else router.push('/')
}
</script>

<template>
  <main class="page no-tabs has-actions">
    <div class="top-bar">
      <button type="button" class="icon-button" aria-label="뒤로" @click="back"><Icon name="arrow-left" /></button>
      <RouterLink class="btn compact" :to="view.today ? `/days?date=${view.today.date}` : '/days'"><Icon name="calendar" :size="20" />일정</RouterLink>
    </div>

    <header class="clock" aria-live="off">
      <span class="eyebrow">지금 {{ zoneName(view.here) }} 시각 · {{ dateLabel(clock.place.date) }}</span>
      <span class="place-time">{{ clock.place.time }}</span>
      <span v-if="clock.phone" class="small muted">휴대폰({{ zoneName(phoneZone) }}) {{ clock.phone.date !== clock.place.date ? `${dateLabel(clock.phone.date)} ` : '' }}{{ clock.phone.time }}</span>
    </header>

    <div v-if="view.todayChoice" class="notice warn">
      <Icon name="arrows-split" class="icon" />
      <div class="body">
        <b>오늘 계획을 아직 고르지 않았어요</b>
        <span class="small">고르면 그 안의 일정이 여기에 나와요. 지금은 어느 안이든 같은 일정만 보여요.</span>
        <RouterLink class="btn compact" style="align-self:flex-start" :to="`/days?date=${view.today.date}`">두 안 비교하기</RouterLink>
      </div>
    </div>

    <section v-if="view.phase === 'after'" class="card quiet">
      <h2>여행이 끝났어요</h2>
      <p class="muted">일정은 일정 화면에서 다시 볼 수 있어요.</p>
    </section>

    <!-- 지금 -->
    <section v-if="view.current" class="sign-card" aria-labelledby="now-title">
      <div class="band">
        <Icon name="map-pin" /><span class="grow">지금</span>
        <span v-if="view.current.item.endTime">{{ view.current.item.endTime }}까지 · {{ durationLabel(view.leftInCurrent) }} 남음</span>
        <span v-else>{{ view.current.item.time }}부터</span>
      </div>
      <div class="body">
        <span v-if="view.current.item.endTime || zoneNote(view.current)" class="small muted">{{ timeLabel(view.current.item) }}{{ zoneNote(view.current) }}</span>
        <h2 id="now-title"><RouterLink :to="`/days/item/${view.current.item.id}`">{{ view.current.item.title }}</RouterLink></h2>
        <p v-if="view.current.item.place">{{ view.current.item.place }}</p>
        <p v-if="view.current.item.detail" class="small" style="white-space:pre-line">{{ view.current.item.detail }}</p>
        <p v-if="bookingOf(view.current.item)" class="small">
          <Icon :name="BOOKING_TYPE_ICONS[bookingOf(view.current.item).type]" :size="18" />
          {{ bookingOf(view.current.item).title }}<template v-if="bookingOf(view.current.item).confirmation"> · 예약번호 <b>{{ bookingOf(view.current.item).confirmation }}</b></template>
        </p>
        <RouterLink v-for="guide in guidesFor(doc, view.current.item)" :key="guide.id" class="btn block" :to="`/guide/${guide.id}`">
          <Icon name="list-check" />{{ guide.title }}<span class="small muted">{{ progressOf(guide).count }}/{{ progressOf(guide).total }}</span>
        </RouterLink>
      </div>
    </section>
    <p v-else-if="view.finished" class="muted"><Icon name="check" :size="18" /> 방금 끝남: {{ view.finished.item.title }}</p>
    <p v-else-if="view.phase === 'during' && view.next" class="muted">지금은 정해진 일정이 없어요.</p>

    <!-- 이어서 (시각 미정) -->
    <section v-if="view.between.length" class="card">
      <h2 class="section-title"><Icon name="list-check" />{{ view.next ? `${view.next.item.time} 전에 할 일` : '이어서 할 일' }}</h2>
      <p class="small muted">시각이 정해지지 않은 일정이에요. 순서대로 하세요.</p>
      <ol class="numbered">
        <li v-for="row in view.between" :key="row.item.id">
          <div class="main">
            <RouterLink :to="`/days/item/${row.item.id}`" style="color:inherit"><b>{{ row.item.title }}</b></RouterLink>
            <span v-if="row.item.place" class="small muted">{{ row.item.place }}</span>
            <RouterLink v-for="guide in guidesFor(doc, row.item)" :key="guide.id" class="btn compact" style="align-self:flex-start" :to="`/guide/${guide.id}`">
              <Icon name="list-check" :size="20" />{{ guide.title }} {{ progressOf(guide).count }}/{{ progressOf(guide).total }}
            </RouterLink>
          </div>
        </li>
      </ol>
    </section>

    <!-- 다음 -->
    <section v-if="view.next" class="sign-card" aria-labelledby="next-title">
      <div class="band" :class="{ quiet: view.current }">
        <Icon name="clock" /><span class="grow">다음{{ isOtherDay(view.next) || view.phase === 'before' ? ` · ${dateLabel(view.next.day.date)}` : '' }} {{ view.next.item.time }}</span>
        <span>{{ durationLabel(view.toNext) }} 뒤</span>
      </div>
      <div class="body">
        <span v-if="zoneNote(view.next)" class="small muted">{{ view.next.item.time }}{{ zoneNote(view.next) }}</span>
        <h2 id="next-title"><RouterLink :to="`/days/item/${view.next.item.id}`">{{ view.next.item.title }}</RouterLink></h2>
        <p v-if="view.next.item.place">{{ view.next.item.place }}</p>
        <p v-if="bookingOf(view.next.item)?.confirmation" class="small">예약번호 <b>{{ bookingOf(view.next.item).confirmation }}</b></p>
      </div>
    </section>
    <section v-else-if="view.phase !== 'after'" class="card quiet">
      <p>오늘 남은 일정이 없어요.</p>
    </section>

    <details v-if="view.after.length" class="fold">
      <summary>그 뒤 일정 {{ view.after.length }}개<Icon class="chev" name="chevron-down" /></summary>
      <div class="fold-body">
        <ul class="tap-list">
          <li v-for="row in view.after" :key="row.item.id">
            <RouterLink class="tap-row" :to="`/days/item/${row.item.id}`">
              <span class="time" :class="{ unknown: !row.item.time }">{{ row.item.time ?? '미정' }}</span>
              <span class="main"><b>{{ row.item.title }}</b></span>
            </RouterLink>
          </li>
        </ul>
      </div>
    </details>

    <div class="bottom-actions">
      <div class="inner">
        <RouterLink v-if="mainGuide" class="btn primary large block" :to="`/guide/${mainGuide.id}`">
          <Icon name="list-check" />{{ mainGuide.title }} 따라 하기
        </RouterLink>
        <RouterLink v-else-if="view.current" class="btn primary large block" :to="`/days/item/${view.current.item.id}`">지금 일정 자세히</RouterLink>
        <RouterLink v-else-if="view.next" class="btn primary large block" :to="`/days/item/${view.next.item.id}`">다음 일정 자세히</RouterLink>
        <RouterLink v-else class="btn primary large block" to="/">홈으로</RouterLink>
      </div>
    </div>
  </main>
</template>
