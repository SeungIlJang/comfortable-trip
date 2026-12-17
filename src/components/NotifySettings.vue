<script setup>
// 설정의 알림 부분: 켜기·끄기, 권한 상태 안내, 종류·시점별 끄기와 시각 바꾸기, 다음에 올 알림 미리 보기
import { computed, onMounted, ref } from 'vue'
import Icon from './Icon.vue'
import { notifySettings } from '../store/settings.js'
import { upcoming, notifyStatus, turnOnNotifications, turnOffNotifications, refreshPermission } from '../notify/index.js'
import { whenLabel } from '../notify/labels.js'
import { showToast } from '../store/toast.js'

onMounted(refreshPermission)
const busy = ref(false)
const showAll = ref(false)
const shown = computed(() => showAll.value ? upcoming.value : upcoming.value.slice(0, 5))

const status = computed(() => {
  if (notifyStatus.permission === 'unsupported') return { tone: 'info', icon: 'info-circle', text: '브라우저에서는 알림이 울리지 않아요. 앱에서 켜면 아래 목록대로 울려요.' }
  if (!notifySettings.enabled) return { tone: 'warn', icon: 'bell', text: '알림이 꺼져 있어요.' }
  if (notifyStatus.permission === 'denied') return { tone: 'danger', icon: 'alert-triangle', text: '휴대폰 설정에서 이 앱의 알림이 꺼져 있어요. 설정 > 앱 > 모두의 편안한여행 > 알림에서 켜 주세요.' }
  return { tone: 'done', icon: 'circle-check', text: `알림이 켜져 있어요. 다음 알림 ${upcoming.value.length}개가 예약돼요.` }
})

async function turnOn() {
  busy.value = true
  const state = await turnOnNotifications()
  busy.value = false
  if (state === 'unsupported') showToast('브라우저에서는 알림이 울리지 않아요', 'info-circle')
  else if (state !== 'granted') showToast('알림을 허용하지 않았어요', 'info-circle')
}

function turnOff() {
  turnOffNotifications()
  showToast('알림을 껐어요')
}

const clampDays = value => Math.min(30, Math.max(0, Number.parseInt(value, 10) || 0))
const clampLead = value => Math.min(240, Math.max(0, Number.parseInt(value, 10) || 0))
const clampLong = value => Math.min(480, Math.max(0, Number.parseInt(value, 10) || 0))
</script>

<template>
  <section class="card">
    <h2 class="section-title"><Icon name="bell" />알림</h2>
    <div class="notice" :class="status.tone">
      <Icon :name="status.icon" class="icon" />
      <div class="body small">{{ status.text }}</div>
    </div>
    <button v-if="!notifySettings.enabled" type="button" class="btn primary block" :disabled="busy" @click="turnOn"><Icon name="bell" />알림 받기</button>
    <button v-else type="button" class="btn block" @click="turnOff">알림 끄기</button>
    <p class="small muted">알림은 이 기기 안에서만 만들고, 몇 분 늦게 울릴 수 있어요. 내용이 바뀌면(샀어요·예약했어요, 체크, 안 고르기 등) 알림도 바로 다시 맞춰요.</p>
  </section>

  <section class="card">
    <h2 class="section-title"><Icon name="clock" />알림 시점</h2>

    <fieldset class="notify-group">
      <legend><label class="check-line"><input v-model="notifySettings.buy.on" type="checkbox">예약·구매 기한</label></legend>
      <div v-for="(slot, index) in notifySettings.buy.slots" :key="`buy-${index}`" class="slot" :class="{ off: !notifySettings.buy.on }">
        <label class="check-line"><input v-model="slot.on" type="checkbox" :disabled="!notifySettings.buy.on"><span class="sr-only">이 시점 켜기</span></label>
        <span>기한</span>
        <input class="input mini" type="number" min="0" max="30" :value="slot.daysBefore" :aria-label="`기한 며칠 전 (${index + 1}번째)`" @change="slot.daysBefore = clampDays($event.target.value)">
        <span>일 전</span>
        <input v-model="slot.time" class="input mini" type="time" required :aria-label="`시각 (${index + 1}번째)`">
      </div>
    </fieldset>

    <fieldset class="notify-group">
      <legend><label class="check-line"><input v-model="notifySettings.packing.on" type="checkbox">준비물 (남은 것의 수와 이름)</label></legend>
      <div v-for="(slot, index) in notifySettings.packing.slots" :key="`packing-${index}`" class="slot">
        <label class="check-line"><input v-model="slot.on" type="checkbox"><span class="sr-only">이 시점 켜기</span></label>
        <span>출발</span>
        <input class="input mini" type="number" min="0" max="30" :value="slot.daysBefore" :aria-label="`출발 며칠 전 (${index + 1}번째)`" @change="slot.daysBefore = clampDays($event.target.value)">
        <span>일 전</span>
        <input v-model="slot.time" class="input mini" type="time" required :aria-label="`시각 (${index + 1}번째)`">
      </div>
      <p class="small muted">다 챙겼으면 오지 않아요. 날짜 없는 "출발 전 할 일"도 이때 함께 알려요.</p>
    </fieldset>

    <fieldset class="notify-group">
      <legend><label class="check-line"><input v-model="notifySettings.tasks.on" type="checkbox">출발 전 할 일</label></legend>
      <div class="slot" :class="{ off: !notifySettings.tasks.on }">
        <span>날짜 있는 할 일은 그</span>
        <input class="input mini" type="number" min="0" max="30" :value="notifySettings.tasks.daysBefore" aria-label="며칠 전" @change="notifySettings.tasks.daysBefore = clampDays($event.target.value)">
        <span>일 전</span>
        <input v-model="notifySettings.tasks.time" class="input mini" type="time" required aria-label="시각">
      </div>
    </fieldset>

    <fieldset class="notify-group">
      <legend><label class="check-line"><input v-model="notifySettings.departure.on" type="checkbox">출발일 아침</label></legend>
      <div class="slot" :class="{ off: !notifySettings.departure.on }">
        <input v-model="notifySettings.departure.time" class="input mini" type="time" required aria-label="출발일 알림 시각">
        <span>, 첫 일정이 이르면</span>
        <input class="input mini" type="number" min="0" max="240" step="10" :value="notifySettings.departure.leadMinutes" aria-label="첫 일정 몇 분 전" @change="notifySettings.departure.leadMinutes = clampLead($event.target.value)">
        <span>분 전</span>
      </div>
      <p class="small muted">안 챙긴 준비물을 다시 알려 드려요. 신분증·여권처럼 없으면 못 떠나는 것이 맨 앞이에요.</p>
    </fieldset>

    <fieldset class="notify-group">
      <legend><label class="check-line"><input v-model="notifySettings.daily.on" type="checkbox">여행 중 매일 아침</label></legend>
      <div class="slot" :class="{ off: !notifySettings.daily.on }">
        <input v-model="notifySettings.daily.time" class="input mini" type="time" required aria-label="매일 아침 알림 시각">
        <span>, 첫 일정이 이르면</span>
        <input class="input mini" type="number" min="0" max="240" step="10" :value="notifySettings.daily.leadMinutes" aria-label="첫 일정 몇 분 전" @change="notifySettings.daily.leadMinutes = clampLead($event.target.value)">
        <span>분 전</span>
      </div>
      <p class="small muted">그날 첫 일정을 알려요. A안·B안을 아직 안 골랐으면 고르라고 알려요. 시각은 그곳의 현지 시각이에요.</p>
    </fieldset>
  </section>

  <section class="card">
    <h2 class="section-title"><Icon name="route" />여행 중 알림</h2>
    <p class="small muted">계획대로 움직일 수 있게 놓치면 안 되는 것만 알려요. 시각은 그곳의 현지 시각 기준이에요.</p>

    <fieldset class="notify-group">
      <legend><label class="check-line"><input v-model="notifySettings.bookings.on" type="checkbox">예약 시각 (항공·열차·식당 등)</label></legend>
      <div class="slot" :class="{ off: !notifySettings.bookings.on }">
        <span>항공</span>
        <input class="input mini" type="number" min="0" max="480" step="10" :value="notifySettings.bookings.flightMinutes" aria-label="항공 몇 분 전" @change="notifySettings.bookings.flightMinutes = clampLong($event.target.value)">
        <span>분 전</span>
      </div>
      <div class="slot" :class="{ off: !notifySettings.bookings.on }">
        <span>열차·버스·배</span>
        <input class="input mini" type="number" min="0" max="480" step="10" :value="notifySettings.bookings.moveMinutes" aria-label="열차·버스·배 몇 분 전" @change="notifySettings.bookings.moveMinutes = clampLong($event.target.value)">
        <span>분 전</span>
      </div>
      <div class="slot" :class="{ off: !notifySettings.bookings.on }">
        <span>식당·체험·입장권</span>
        <input class="input mini" type="number" min="0" max="480" step="10" :value="notifySettings.bookings.otherMinutes" aria-label="식당·체험·입장권 몇 분 전" @change="notifySettings.bookings.otherMinutes = clampLong($event.target.value)">
        <span>분 전</span>
      </div>
      <p class="small muted">타는 곳과 예약번호를 함께 알려요. 아직 안 샀거나 예약하지 않았으면 맨 앞에 적어요. 고르지 않은 안의 예약은 알리지 않아요.</p>
    </fieldset>

    <fieldset class="notify-group">
      <legend><label class="check-line"><input v-model="notifySettings.checkout.on" type="checkbox">숙소 체크아웃·렌터카 반납</label></legend>
      <div class="slot" :class="{ off: !notifySettings.checkout.on }">
        <span>체크아웃·반납</span>
        <input class="input mini" type="number" min="0" max="240" step="10" :value="notifySettings.checkout.leadMinutes" aria-label="체크아웃·반납 몇 분 전" @change="notifySettings.checkout.leadMinutes = clampLead($event.target.value)">
        <span>분 전</span>
      </div>
    </fieldset>

    <fieldset class="notify-group">
      <legend><label class="check-line"><input v-model="notifySettings.undecided.on" type="checkbox">아직 안 정한 식당·일정</label></legend>
      <div class="slot" :class="{ off: !notifySettings.undecided.on }">
        <span>그 일정</span>
        <input class="input mini" type="number" min="0" max="240" step="10" :value="notifySettings.undecided.leadMinutes" aria-label="몇 분 전" @change="notifySettings.undecided.leadMinutes = clampLead($event.target.value)">
        <span>분 전</span>
      </div>
      <p class="small muted">후보 중에서 아직 고르지 않았으면 알려요. 정하면 오지 않아요.</p>
    </fieldset>

    <fieldset class="notify-group">
      <legend><label class="check-line"><input v-model="notifySettings.items.on" type="checkbox">모든 일정 (예약 없는 일정도)</label></legend>
      <div class="slot" :class="{ off: !notifySettings.items.on }">
        <span>일정</span>
        <input class="input mini" type="number" min="0" max="240" step="5" :value="notifySettings.items.leadMinutes" aria-label="일정 몇 분 전" @change="notifySettings.items.leadMinutes = clampLead($event.target.value)">
        <span>분 전</span>
      </div>
      <p class="small muted">일정이 많으면 알림도 많아져요. 처음에는 꺼져 있어요.</p>
    </fieldset>

    <fieldset class="notify-group">
      <legend><label class="check-line"><input v-model="notifySettings.evening.on" type="checkbox">전날 저녁 미리보기</label></legend>
      <div class="slot" :class="{ off: !notifySettings.evening.on }">
        <span>여행 중 매일</span>
        <input v-model="notifySettings.evening.time" class="input mini" type="time" required aria-label="전날 저녁 알림 시각">
      </div>
      <p class="small muted">내일 첫 일정과, 내일 A안·B안을 아직 안 골랐으면 알려요. 처음에는 꺼져 있어요.</p>
    </fieldset>
  </section>

  <section class="card">
    <h2 class="section-title"><Icon name="calendar-event" />다음에 올 알림</h2>
    <p v-if="!upcoming.length" class="muted">앞으로 올 알림이 없어요.</p>
    <ul v-else class="tap-list">
      <li v-for="entry in shown" :key="entry.id" style="padding:10px 0">
        <span class="label">{{ whenLabel(entry.at) }}</span>
        <b style="display:block">{{ entry.title }}</b>
        <span class="small muted" style="white-space:pre-line">{{ entry.body }}</span>
      </li>
    </ul>
    <button v-if="upcoming.length > 5" type="button" class="btn ghost" @click="showAll = !showAll">{{ showAll ? '줄여 보기' : `모두 보기 (${upcoming.length}개)` }}</button>
    <p class="small muted">시각은 이 휴대폰의 시각이에요.</p>
  </section>
</template>
