<script setup>
// 여행이 있을 때의 홈. 시기(출발 전·여행 중·다녀온 뒤)마다 맨 위에 "지금 가장 먼저 할 것" 하나를 크게 보여 준다.
import { computed } from 'vue'
import Icon from '../components/Icon.vue'
import { currentTrip, tripStore } from '../store/trips.js'
import { notifySettings } from '../store/settings.js'
import NotifyCard from '../components/NotifyCard.vue'
import { now } from '../time/clock.js'
import { homeSummary } from '../trip/home.js'
import { ddayLabel, activeItems, dayTimezone, itemTimezone } from '../trip/timeline.js'
import { isEssential } from '../trip/checklist.js'
import { totals } from '../trip/buy.js'
import { rangeLabel, timeLabel, zoneName } from '../trip/labels.js'
import { dateLabel, periodLabel } from '../utils/format.js'

const record = computed(() => currentTrip.value)
const doc = computed(() => record.value.doc)
const home = computed(() => homeSummary(record.value, now.value, notifySettings))
const top = computed(() => home.value.top)

const TOP_EYEBROW = {
  'buy-overdue': '기한이 지났어요', 'buy-soon': '기한이 다가와요', decide: '먼저 정해야 해요', prep: '출발 준비', buy: '예약·구매',
  packing: '준비물', ready: '준비 끝', 'choose-today': '오늘 계획', 'day-done': '오늘', after: '다녀온 여행'
}
const eyebrow = computed(() => top.value.eyebrow ?? TOP_EYEBROW[top.value.kind] ?? '')

const dayNumber = computed(() => home.value.today ? doc.value.days.indexOf(home.value.today) + 1 : null)
const firstItem = computed(() => {
  for (const day of doc.value.days) {
    const item = activeItems(day, record.value.state?.chosenOptions).find(entry => entry.time) ?? null
    if (item) return { day, item, tz: itemTimezone(doc.value, day, item) }
  }
  return null
})
const todayItems = computed(() => home.value.today ? activeItems(home.value.today, record.value.state?.chosenOptions) : [])
const money = computed(() => totals(doc.value))
const overdue = computed(() => home.value.buy.left.filter(row => row.state.key === 'overdue').length)
const soon = computed(() => home.value.buy.left.filter(row => ['today', 'soon'].includes(row.state.key)).length)
const nextDeadline = computed(() => home.value.buy.left.find(row => row.booking.purchase.deadline)?.booking ?? null)
const percent = computed(() => home.value.checks.total ? Math.round((home.value.checks.done / home.value.checks.total) * 100) : 0)

// 여행 중에는 지난 날의 정할 것은 빼고 오늘부터
const undecidedAhead = computed(() => home.value.today ? home.value.undecided.filter(entry => !entry.date || entry.date >= home.value.today.date) : home.value.undecided)
// 남은 준비는 6개까지 보여 주고 나머지는 수로(없으면 못 떠나는 것은 늘 앞에 있다)
const PREP_SHOWN = 6
const prepShown = computed(() => {
  const packing = home.value.prep.packing.slice(0, PREP_SHOWN)
  const tasks = home.value.prep.tasks.slice(0, Math.max(0, PREP_SHOWN - packing.length))
  const hidden = home.value.prep.packing.length + home.value.prep.tasks.length - packing.length - tasks.length
  return { packing, tasks, hidden }
})

const KIND_ICONS = { booking: 'bed', item: 'map-pin', day: 'arrows-split', question: 'help-circle' }
const kindText = entry => entry.kind === 'day' ? `${entry.count}개 안 중 고르기` : entry.kind === 'question' ? 'AI가 물어본 것' : `후보 ${entry.count}곳`
const whenText = entry => [entry.date ? dateLabel(entry.date) : entry.kind === 'question' ? null : '날짜 미정', kindText(entry)].filter(Boolean).join(' · ')
</script>

<template>
  <main class="page">
    <div class="top-bar">
      <RouterLink v-if="tripStore.trips.length > 1" class="btn compact trip-switch" to="/trips">
        <Icon name="luggage" :size="20" />다른 여행 {{ tripStore.trips.length - 1 }}개<Icon name="chevron-right" :size="18" />
      </RouterLink>
      <RouterLink v-else class="btn compact" to="/trips"><Icon name="luggage" :size="20" />내 여행</RouterLink>
      <div style="display:flex;gap:4px">
        <RouterLink class="icon-button" to="/notifications" aria-label="알림 내용 보기"><Icon name="bell" /></RouterLink>
        <RouterLink class="icon-button" to="/trip" aria-label="여행 고치기·내보내기"><Icon name="file-text" /></RouterLink>
        <RouterLink class="icon-button" to="/settings" aria-label="설정"><Icon name="settings" /></RouterLink>
      </div>
    </div>

    <header class="trip-head">
      <div class="titles">
        <h1>{{ doc.trip.title }}</h1>
        <p class="muted small">{{ periodLabel(doc.trip.startDate, doc.trip.endDate) }}</p>
      </div>
      <span v-if="home.phase === 'before'" class="display" :aria-label="`출발까지 ${home.days}일`">{{ ddayLabel(home.days) }}</span>
      <span v-else-if="home.phase === 'during' && dayNumber" class="display">{{ dayNumber }}일째</span>
    </header>

    <!-- 지금 가장 먼저 할 것 -->
    <section class="card hero" :class="top.tone" aria-labelledby="top-title">
      <span class="hero-eyebrow"><Icon :name="top.icon" :size="20" />{{ eyebrow }}</span>
      <h2 id="top-title">{{ top.title }}</h2>
      <p v-if="top.detail" class="muted">{{ top.detail }}</p>
      <RouterLink class="btn primary large block" :to="top.to">{{ top.label }}<Icon name="chevron-right" /></RouterLink>
    </section>

    <NotifyCard v-if="home.phase !== 'after'" :trip-id="record.id" />

    <!-- 출발 전 -->
    <template v-if="home.phase === 'before'">
      <RouterLink v-if="home.days === 0" class="btn large block" to="/now"><Icon name="clock" />출발 당일 · 첫 일정까지 남은 시간</RouterLink>
      <section v-if="home.prep.packing.length || home.prep.tasks.length" class="card todo">
        <h2 class="section-title"><Icon name="luggage" />남은 준비</h2>
        <ul class="tap-list">
          <li v-for="item in prepShown.packing" :key="item.id">
            <RouterLink class="tap-row" to="/checklist?show=left">
              <Icon class="lead" :name="isEssential(item.title) ? 'id' : 'square'" />
              <span class="main"><b class="title">{{ item.title }}</b><span v-if="isEssential(item.title)" class="small" style="color:var(--danger);font-weight:700">없으면 출발할 수 없어요</span></span>
            </RouterLink>
          </li>
          <li v-for="item in prepShown.tasks" :key="item.id">
            <RouterLink class="tap-row" to="/checklist?show=left">
              <Icon class="lead" name="list-check" />
              <span class="main"><b class="title">{{ item.title }}</b><span class="small muted">{{ item.due ? `${dateLabel(item.due)}까지 할 일` : '출발 전 할 일' }}</span></span>
            </RouterLink>
          </li>
        </ul>
        <p v-if="prepShown.hidden" class="small muted">준비물 {{ home.prep.packing.length }}개, 할 일 {{ home.prep.tasks.length }}개 중 {{ prepShown.hidden }}개는 체크리스트에서 볼 수 있어요.</p>
        <RouterLink class="btn block" to="/checklist?show=left"><Icon name="checklist" />체크리스트에서 챙기기</RouterLink>
      </section>

      <section v-if="home.undecided.length" class="card">
        <h2 class="section-title"><Icon name="help-circle" />정해야 할 것 {{ home.undecided.length }}개</h2>
        <ul class="tap-list">
          <li v-for="entry in home.undecided" :key="`${entry.kind}-${entry.id}`">
            <RouterLink class="tap-row" :to="entry.to">
              <Icon class="lead" :name="KIND_ICONS[entry.kind]" />
              <span class="main"><b>{{ entry.title }}</b><span class="small muted">{{ whenText(entry) }}</span><span v-if="entry.question" class="small">{{ entry.question }}</span></span>
              <Icon class="end" name="chevron-right" />
            </RouterLink>
          </li>
        </ul>
      </section>

      <RouterLink class="card" to="/buy" style="text-decoration:none;color:inherit">
        <div class="row-with-action">
          <h2 class="section-title" style="flex:1"><Icon name="ticket" />예약·구매</h2>
          <Icon name="chevron-right" />
        </div>
        <p v-if="!home.buy.left.length"><span class="status done"><Icon name="circle-check" :size="18" />모두 끝냈어요</span></p>
        <template v-else>
          <p><b>{{ home.buy.left.length }}개</b> 남았어요 <span class="muted">· 끝낸 것 {{ home.buy.bought.length }}개</span></p>
          <p v-if="overdue || soon" class="small">
            <span v-if="overdue" class="status danger"><Icon name="alert-triangle" :size="18" />기한 지남 {{ overdue }}</span>
            <span v-if="soon" class="status todo" style="margin-left:6px"><Icon name="clock" :size="18" />3일 안 {{ soon }}</span>
          </p>
          <p v-else-if="nextDeadline" class="small muted">가장 가까운 기한: {{ nextDeadline.title }} · {{ dateLabel(nextDeadline.purchase.deadline) }}</p>
          <p v-for="sum in money" :key="sum.currency" class="small muted">남은 금액 {{ rangeLabel(sum.left, sum.currency) }}{{ sum.perPersonUnknown ? ' (인원 모름, 1인 기준 포함)' : '' }}</p>
        </template>
      </RouterLink>

      <RouterLink class="card" to="/checklist" style="text-decoration:none;color:inherit">
        <div class="row-with-action">
          <h2 class="section-title" style="flex:1"><Icon name="checklist" />체크리스트</h2>
          <span class="muted">{{ home.checks.done }} / {{ home.checks.total }}</span>
          <Icon name="chevron-right" />
        </div>
        <div class="meter" role="img" :aria-label="`${home.checks.total}개 중 ${home.checks.done}개 완료`"><span :style="{ width: `${percent}%` }" /></div>
      </RouterLink>

      <p v-if="firstItem" class="small muted">
        첫 일정: {{ dateLabel(firstItem.day.date) }} {{ firstItem.item.time }} {{ firstItem.item.title }}
        <template v-if="firstItem.tz !== doc.trip.homeTimezone">({{ zoneName(firstItem.tz) }} 시각)</template>
      </p>
    </template>

    <!-- 여행 중 -->
    <template v-else-if="home.phase === 'during'">
      <RouterLink v-if="top.to !== '/now'" class="btn large block" to="/now"><Icon name="map-pin" />지금 할 일</RouterLink>
      <section v-if="home.today" class="card">
        <div class="row-with-action">
          <h2 class="section-title" style="flex:1"><Icon name="calendar-event" />오늘 {{ dateLabel(home.today.date) }}</h2>
          <span class="small muted">{{ zoneName(dayTimezone(doc, home.today)) }} 시각</span>
        </div>
        <p v-if="home.todayChoice" class="small muted">계획을 고르면 그 안의 일정이 여기에 나와요.</p>
        <ul v-else class="tap-list">
          <li v-for="item in todayItems" :key="item.id">
            <RouterLink class="tap-row" :to="`/days/item/${item.id}`">
              <span class="time" :class="{ unknown: !item.time }">{{ item.time ?? '미정' }}</span>
              <span class="main">
                <b :style="home.moment.current?.item.id === item.id ? 'color:var(--accent)' : ''">{{ item.title }}</b>
                <span v-if="home.moment.current?.item.id === item.id" class="status info" style="align-self:flex-start"><Icon name="map-pin" :size="18" />지금</span>
              </span>
            </RouterLink>
          </li>
        </ul>
        <RouterLink class="btn block" :to="`/days?date=${home.today.date}`">일정 전체 보기</RouterLink>
      </section>
      <section v-if="undecidedAhead.length" class="card">
        <h2 class="section-title"><Icon name="help-circle" />정해야 할 것 {{ undecidedAhead.length }}개</h2>
        <ul class="tap-list">
          <li v-for="entry in undecidedAhead" :key="`${entry.kind}-${entry.id}`">
            <RouterLink class="tap-row" :to="entry.to">
              <Icon class="lead" :name="KIND_ICONS[entry.kind]" />
              <span class="main"><b>{{ entry.title }}</b><span class="small muted">{{ whenText(entry) }}</span><span v-if="entry.question" class="small">{{ entry.question }}</span></span>
              <Icon class="end" name="chevron-right" />
            </RouterLink>
          </li>
        </ul>
      </section>
      <RouterLink v-if="home.buy.left.length" class="card" to="/buy" style="text-decoration:none;color:inherit">
        <p><Icon name="ticket" :size="20" /> 아직 안 한 예약·구매 <b>{{ home.buy.left.length }}개</b></p>
      </RouterLink>
    </template>

    <!-- 다녀온 뒤 -->
    <template v-else>
      <section class="card quiet">
        <p>{{ periodLabel(doc.trip.startDate, doc.trip.endDate) }} 여행 기록은 그대로 남아 있어요. 일정·예약·구매·체크리스트를 언제든 다시 볼 수 있어요.</p>
      </section>
    </template>

    <RouterLink class="btn ghost block" to="/import"><Icon name="upload" />다른 여행 가져오기</RouterLink>
  </main>
</template>
