<script setup>
// 예약 하나: 정하기(후보), 샀는지·예약했는지(종류에 따라 말이 다르다), 어디서·얼마, 예약번호·메모, 사는 방법 가이드, 이 예약을 쓰는 일정
// "샀어요"로 바꾸면 같은 카드가 다음 할 일로 바뀐다: 예약번호 적기 → 다음 살 것(없으면 체크리스트)
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import CandidatePicker from '../components/CandidatePicker.vue'
import QuestionNote from '../components/QuestionNote.vue'
import LinkList from '../components/LinkList.vue'
import { currentTrip, setPurchaseStatus, setConfirmation, setMemo, decideBooking } from '../store/trips.js'
import { now } from '../time/clock.js'
import { buyState, homeToday, nextToBuy } from '../trip/buy.js'
import { buyBadge, buyWords, purchaseLabels, PURCHASE_ORDER, zoneName, START_LABEL, END_LABEL } from '../trip/labels.js'
import { BOOKING_TYPE_ICONS, BOOKING_TYPE_LABELS, dateLabel, priceLabel } from '../utils/format.js'
import { showToast } from '../store/toast.js'
import { josa } from '../import/messages.js'

const route = useRoute()
const router = useRouter()
const record = computed(() => currentTrip.value)
const doc = computed(() => record.value.doc)
const booking = computed(() => doc.value.bookings.find(entry => entry.id === route.params.id) ?? null)
const state = computed(() => booking.value && buyState(booking.value, homeToday(doc.value, now.value)))
const badge = computed(() => booking.value && buyBadge(booking.value, state.value))
const words = computed(() => buyWords(booking.value?.type))
const statusLabels = computed(() => purchaseLabels(booking.value?.type))
const guide = computed(() => booking.value?.guideId ? doc.value.guides.find(entry => entry.id === booking.value.guideId) : null)
const usedBy = computed(() => doc.value.days.flatMap(day => day.items.filter(item => item.bookingId === booking.value?.id).map(item => ({ day, item }))))
const bought = computed(() => booking.value?.purchase.status === 'done')
const onsite = computed(() => booking.value?.purchase.status === 'onsite')
const after = computed(() => (bought.value ? nextToBuy(doc.value, now.value, booking.value.id) : null))
const hasBuyInfo = computed(() => Boolean(booking.value && (booking.value.purchase.deadline || booking.value.purchase.where || booking.value.purchase.url)))
const showPicker = computed(() => booking.value && (booking.value.decided === false || booking.value.candidates.length > 0))

const confirmation = ref('')
const memo = ref('')
watch(booking, value => {
  confirmation.value = value?.confirmation ?? ''
  memo.value = record.value?.state?.memos?.[value?.id] ?? ''
}, { immediate: true })

function back() {
  if (window.history.state?.back) router.back()
  else router.push('/buy')
}

async function setStatus(status) {
  if (booking.value.purchase.status === status) return
  const before = booking.value.purchase.status
  const tripId = record.value.id
  const id = booking.value.id
  await setPurchaseStatus(tripId, id, status)
  showToast(`${josa(`'${statusLabels.value[status]}'`, '으로', '로')} 바꿨어요`, 'check', { label: '되돌리기', run: () => setPurchaseStatus(tripId, id, before) })
}

async function saveConfirmation() {
  if ((booking.value.confirmation ?? '') === confirmation.value.trim()) return
  await setConfirmation(record.value.id, booking.value.id, confirmation.value)
  showToast('예약번호를 저장했어요')
}

async function saveMemo() {
  if ((record.value.state?.memos?.[booking.value.id] ?? '') === memo.value.trim()) return
  await setMemo(record.value.id, booking.value.id, memo.value)
  showToast('메모를 저장했어요')
}

async function decide(name) {
  await decideBooking(record.value.id, booking.value.id, name)
  showToast(name ? `${josa(name, '으로', '로')} 정했어요` : '아직 안 정함으로 바꿨어요')
}

const endLabel = point => point ? [point.place, point.date ? dateLabel(point.date) : null, point.time, point.timezone && point.timezone !== doc.value.trip.homeTimezone ? `${zoneName(point.timezone)} 시각` : null].filter(Boolean).join(' · ') : ''
</script>

<template>
  <main v-if="booking" class="page">
    <div class="top-bar">
      <button type="button" class="icon-button" aria-label="뒤로" @click="back"><Icon name="arrow-left" /></button>
      <RouterLink class="btn compact" :to="`/edit/booking/${booking.id}`"><Icon name="pencil" :size="20" />고치기</RouterLink>
    </div>
    <header class="page-head">
      <span class="eyebrow"><Icon :name="BOOKING_TYPE_ICONS[booking.type]" :size="18" /> {{ BOOKING_TYPE_LABELS[booking.type] }}</span>
      <h1>{{ booking.title }}</h1>
      <p v-if="booking.provider">{{ booking.provider }}</p>
    </header>

    <QuestionNote :ref-id="booking.id" />

    <section v-if="showPicker" class="card" :class="{ todo: booking.decided === false }">
      <h2 class="section-title"><Icon name="help-circle" />{{ booking.decided === false ? '어디로 할지 정해 주세요' : '정한 곳' }}</h2>
      <CandidatePicker :candidates="booking.candidates" :current="booking.decided ? booking.provider : null" @choose="decide" />
    </section>

    <section class="card">
      <div class="row-with-action">
        <h2 class="section-title" style="flex:1"><Icon name="ticket" />{{ words.ask }}</h2>
        <span class="status" :class="badge.tone"><Icon :name="badge.icon" :size="18" />{{ badge.text }}</span>
      </div>
      <div class="segmented four" role="group" aria-label="진행 상태">
        <button v-for="status in PURCHASE_ORDER" :key="status" type="button" :aria-pressed="booking.purchase.status === status ? 'true' : 'false'" @click="setStatus(status)">
          <Icon v-if="booking.purchase.status === status" name="check" :size="20" />{{ statusLabels[status] }}
        </button>
      </div>
      <p v-if="onsite" class="notice info small" role="status">
        <Icon name="walk" />
        <span>{{ words.onsiteNote }}</span>
      </p>
      <template v-if="bought">
        <p class="notice done small" role="status">
          <Icon name="circle-check" />
          <span>{{ booking.confirmation ? `${words.done} 예약번호도 적어 뒀어요.` : `${words.done} 예약번호를 받았으면 적어 두세요. 현장에서 바로 보여 줄 수 있어요.` }}</span>
        </p>
        <div class="field">
          <label class="label" for="confirmation">예약번호</label>
          <input id="confirmation" v-model="confirmation" class="input" type="text" maxlength="60" autocomplete="off" placeholder="없으면 비워 두세요" @change="saveConfirmation" @blur="saveConfirmation">
        </div>
        <div v-if="after.next" class="next-step">
          <h3 class="small muted">다음 예약·구매 · {{ after.leftCount }}개 남았어요</h3>
          <RouterLink class="tap-row next-row" replace :to="`/buy/${after.next.booking.id}`">
            <Icon class="lead" :name="BOOKING_TYPE_ICONS[after.next.booking.type]" />
            <span class="main">
              <b>{{ after.next.booking.title }}</b>
              <span class="status" :class="buyBadge(after.next.booking, after.next.state).tone" style="align-self:flex-start">
                <Icon :name="buyBadge(after.next.booking, after.next.state).icon" :size="18" />{{ buyBadge(after.next.booking, after.next.state).text }}
              </span>
            </span>
            <Icon class="end" name="chevron-right" />
          </RouterLink>
        </div>
        <div v-else class="next-step">
          <h3 class="small muted">예약·구매를 모두 끝냈어요</h3>
          <RouterLink class="btn block" to="/checklist"><Icon name="checklist" />체크리스트 보기</RouterLink>
        </div>
        <dl v-if="booking.price" class="facts">
          <dt>금액</dt><dd>{{ priceLabel(booking.price) }}</dd>
        </dl>
        <RouterLink v-if="guide" class="btn block" :to="`/guide/${guide.id}`"><Icon name="list-check" />{{ guide.title }} 따라 하기</RouterLink>
        <details v-if="hasBuyInfo" class="fold">
          <summary>살 때 정보 다시 보기<Icon name="chevron-down" class="chev" /></summary>
          <div class="fold-body">
            <dl class="facts">
              <template v-if="booking.purchase.deadline"><dt>기한</dt><dd>{{ dateLabel(booking.purchase.deadline) }}까지</dd></template>
              <template v-if="booking.purchase.where"><dt>사는 곳</dt><dd>{{ booking.purchase.where }}</dd></template>
            </dl>
            <LinkList v-if="booking.purchase.url" :links="[{ title: '사는 곳 열기', url: booking.purchase.url }]" />
          </div>
        </details>
      </template>
      <template v-else>
        <dl class="facts">
          <template v-if="booking.purchase.deadline"><dt>기한</dt><dd>{{ dateLabel(booking.purchase.deadline) }}까지</dd></template>
          <template v-if="booking.purchase.where"><dt>사는 곳</dt><dd>{{ booking.purchase.where }}</dd></template>
          <template v-if="booking.price"><dt>금액</dt><dd>{{ priceLabel(booking.price) }}</dd></template>
        </dl>
        <LinkList v-if="booking.purchase.url" :links="[{ title: '사는 곳 열기', url: booking.purchase.url }]" />
        <RouterLink v-if="guide" class="btn block" :to="`/guide/${guide.id}`"><Icon name="list-check" />{{ guide.title }} 따라 하기</RouterLink>
      </template>
    </section>

    <section class="card">
      <h2 class="section-title"><Icon name="calendar" />언제</h2>
      <dl class="facts">
        <template v-if="booking.start"><dt>{{ START_LABEL[booking.type] ?? '시작' }}</dt><dd>{{ endLabel(booking.start) || '미정' }}</dd></template>
        <template v-if="booking.end"><dt>{{ END_LABEL[booking.type] ?? '끝' }}</dt><dd>{{ endLabel(booking.end) || '미정' }}</dd></template>
      </dl>
      <ul v-if="usedBy.length" class="tap-list">
        <li v-for="{ day, item } in usedBy" :key="item.id">
          <RouterLink class="tap-row" :to="`/days/item/${item.id}`">
            <span class="time" :class="{ unknown: !item.time }">{{ item.time ?? '미정' }}</span>
            <span class="main"><b>{{ item.title }}</b><span class="small muted">{{ dateLabel(day.date) }}</span></span>
            <Icon class="end" name="chevron-right" />
          </RouterLink>
        </li>
      </ul>
    </section>

    <section class="card">
      <h2 class="section-title"><Icon name="note" />{{ bought ? '메모' : '예약번호와 메모' }}</h2>
      <!-- 샀으면 예약번호 칸은 위 "샀나요?" 카드로 올라간다 -->
      <div v-if="!bought" class="field">
        <label class="label" for="confirmation">예약번호</label>
        <input id="confirmation" v-model="confirmation" class="input" type="text" maxlength="60" autocomplete="off" @change="saveConfirmation" @blur="saveConfirmation">
      </div>
      <div class="field">
        <label class="label" for="memo">메모</label>
        <textarea id="memo" v-model="memo" class="input" style="min-height:96px;font-family:var(--font-family);font-size:var(--font-body)" maxlength="1000" @blur="saveMemo" />
      </div>
      <p class="small muted">이 기기에만 저장돼요. 카드번호나 비밀번호는 적지 마세요.</p>
    </section>

    <section v-if="booking.notes || booking.links.length" class="card">
      <h2 class="section-title"><Icon name="info-circle" />더 알아둘 것</h2>
      <p v-if="booking.notes" style="white-space:pre-line">{{ booking.notes }}</p>
      <LinkList :links="booking.links" />
    </section>

    <p v-if="booking.source" class="source"><Icon name="quote" :size="18" />{{ booking.source }}</p>
  </main>
  <main v-else class="page">
    <section class="card empty">
      <h1>이 항목을 찾을 수 없어요</h1>
      <p class="muted">지워졌거나 다른 여행의 항목이에요.</p>
      <RouterLink class="btn" to="/buy">예약·구매로</RouterLink>
    </section>
  </main>
</template>
