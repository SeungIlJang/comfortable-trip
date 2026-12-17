<script setup>
// 예약·구매: 정해야 할 것 → 아직 안 한 것(기한 가까운 순) → 끝낸 것. "샀어요"·"예약했어요"는 한 번 누르면 되고 되돌릴 수 있다.
import { computed } from 'vue'
import Icon from '../components/Icon.vue'
import BackButton from '../components/BackButton.vue'
import { currentTrip, setPurchaseStatus } from '../store/trips.js'
import { now } from '../time/clock.js'
import { buyList, totals } from '../trip/buy.js'
import { bookingUndecided } from '../trip/decide.js'
import { buyBadge, buyWords, rangeLabel } from '../trip/labels.js'
import { BOOKING_TYPE_ICONS, BOOKING_TYPE_LABELS, dateLabel, priceLabel } from '../utils/format.js'
import { showToast } from '../store/toast.js'

const record = computed(() => currentTrip.value)
const doc = computed(() => record.value.doc)
const list = computed(() => buyList(doc.value, now.value))
const undecided = computed(() => doc.value.bookings.filter(bookingUndecided))
const sums = computed(() => totals(doc.value))

async function markBought(booking) {
  const before = booking.purchase.status
  const tripId = record.value.id
  await setPurchaseStatus(tripId, booking.id, 'done')
  showToast(`${booking.title}: ${buyWords(booking.type).done}`, 'circle-check', {
    label: '되돌리기',
    run: async () => {
      await setPurchaseStatus(tripId, booking.id, before)
      showToast('되돌렸어요', 'arrow-back-up')
    }
  })
}

const when = booking => booking.start?.date ? `${dateLabel(booking.start.date)}${booking.start.time ? ` ${booking.start.time}` : ''}` : '날짜 미정'
</script>

<template>
  <main class="page">
    <div class="top-bar"><BackButton /></div>
    <header class="page-head">
      <h1>예약·구매</h1>
      <p>아직 안 한 것이 위에, 기한이 가까운 순서로 있어요.</p>
    </header>

    <section v-if="sums.length" class="card quiet" aria-label="통화별 합계">
      <div v-for="sum in sums" :key="sum.currency" class="stats">
        <div class="stat"><span class="label">남은 것 ({{ sum.currency }})</span><b>{{ rangeLabel(sum.left, sum.currency) }}</b></div>
        <div class="stat"><span class="label">끝낸 것 ({{ sum.currency }})</span><b>{{ rangeLabel(sum.bought, sum.currency) }}</b></div>
      </div>
      <p v-if="sums.some(sum => sum.perPersonUnknown)" class="small muted">인원을 몰라서 1인 금액은 한 명 기준으로 더했어요.</p>
      <p v-else-if="doc.trip.travelers" class="small muted">1인 금액은 {{ doc.trip.travelers }}명 기준으로 더했어요. 금액이 없는 것은 빠져 있어요.</p>
    </section>

    <section v-if="undecided.length" class="card todo">
      <h2 class="section-title"><Icon name="help-circle" />정해야 할 것 {{ undecided.length }}개</h2>
      <ul class="tap-list">
        <li v-for="booking in undecided" :key="booking.id">
          <RouterLink class="tap-row" :to="`/buy/${booking.id}`">
            <Icon class="lead" :name="BOOKING_TYPE_ICONS[booking.type]" />
            <span class="main">
              <b>{{ booking.title }}</b>
              <span class="small muted">{{ when(booking) }} · 후보 {{ booking.candidates.length }}곳</span>
            </span>
            <span class="end"><span class="status todo"><Icon name="help-circle" :size="18" />정하기</span><Icon name="chevron-right" /></span>
          </RouterLink>
        </li>
      </ul>
    </section>

    <section class="card">
      <h2 class="section-title"><Icon name="ticket" />아직 안 한 것 {{ list.left.length }}개</h2>
      <p v-if="!list.left.length" class="muted">모두 끝냈어요. 예약번호는 각 항목에 적어 둘 수 있어요.</p>
      <ul class="tap-list">
        <li v-for="row in list.left" :key="row.booking.id" class="row-with-action">
          <RouterLink class="tap-row" :to="`/buy/${row.booking.id}`">
            <Icon class="lead" :name="BOOKING_TYPE_ICONS[row.booking.type]" />
            <span class="main">
              <b class="title">{{ row.booking.title }}</b>
              <span class="small muted">{{ BOOKING_TYPE_LABELS[row.booking.type] }} · {{ when(row.booking) }}</span>
              <span v-if="row.booking.price" class="small muted">{{ priceLabel(row.booking.price) }}</span>
              <span class="status" :class="buyBadge(row.booking, row.state).tone" style="align-self:flex-start">
                <Icon :name="buyBadge(row.booking, row.state).icon" :size="18" />{{ buyBadge(row.booking, row.state).text }}
              </span>
            </span>
          </RouterLink>
          <button type="button" class="btn compact" :aria-label="`${row.booking.title} ${buyWords(row.booking.type).done}`" @click="markBought(row.booking)">
            <Icon name="check" :size="20" />{{ buyWords(row.booking.type).done }}
          </button>
        </li>
      </ul>
    </section>

    <section v-if="list.bought.length" class="card quiet">
      <h2 class="section-title"><Icon name="circle-check" />끝낸 것 {{ list.bought.length }}개</h2>
      <ul class="tap-list">
        <li v-for="row in list.bought" :key="row.booking.id" class="buy-done">
          <RouterLink class="tap-row" :to="`/buy/${row.booking.id}`">
            <Icon class="lead" :name="row.state.key === 'onsite' ? 'walk' : 'circle-check'" style="color:var(--done)" />
            <span class="main">
              <b class="title">{{ row.booking.title }}</b>
              <span class="small muted">{{ when(row.booking) }}{{ row.state.key === 'onsite' ? ` · ${buyWords(row.booking.type).onsite}` : row.booking.confirmation ? ` · 예약번호 ${row.booking.confirmation}` : '' }}</span>
            </span>
            <Icon class="end" name="chevron-right" />
          </RouterLink>
        </li>
      </ul>
    </section>
    <RouterLink class="btn block" to="/edit/booking/new"><Icon name="plus" />예약·구매 넣기</RouterLink>
  </main>
</template>
