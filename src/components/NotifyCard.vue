<script setup>
// 홈의 알림 안내 카드. 권한은 처음부터 묻지 않고, 무엇이 언제 오는지 보여 준 뒤 "알림 받기"를 누르면 묻는다.
import { computed, ref } from 'vue'
import Icon from './Icon.vue'
import { notifySettings } from '../store/settings.js'
import { upcoming, turnOnNotifications, notifyStatus } from '../notify/index.js'
import { whenLabel } from '../notify/labels.js'
import { showToast } from '../store/toast.js'

const props = defineProps({ tripId: { type: String, required: true } })
const examples = computed(() => upcoming.value.filter(entry => entry.tripId === props.tripId).slice(0, 3))
const busy = ref(false)

async function turnOn() {
  busy.value = true
  const state = await turnOnNotifications()
  busy.value = false
  if (state === 'granted') showToast('알림을 켰어요')
  else if (state === 'unsupported') showToast('브라우저에서는 알림이 울리지 않아요. 앱에서 켤 수 있어요', 'info-circle')
  else showToast('알림이 꺼져 있어요. 설정에서 다시 켤 수 있어요', 'info-circle')
}

function later() {
  notifySettings.asked = true
  showToast('설정에서 언제든 켤 수 있어요', 'info-circle')
}
</script>

<template>
  <section v-if="!notifySettings.asked && !notifySettings.enabled && examples.length" class="card" aria-labelledby="notify-card-title">
    <h2 id="notify-card-title" class="section-title"><Icon name="bell" />잊지 않게 알려 드릴까요?</h2>
    <p class="small">예약·구매 기한, 안 챙긴 준비물, 출발일과 여행 중 아침 첫 일정을 알려 드려요. 이 여행이라면 이렇게 와요.</p>
    <ul class="tap-list">
      <li v-for="entry in examples" :key="entry.id" style="padding:8px 0">
        <span class="label">{{ whenLabel(entry.at) }}</span>
        <b style="display:block">{{ entry.title }}</b>
        <span class="small muted" style="white-space:pre-line">{{ entry.body }}</span>
      </li>
    </ul>
    <p class="small muted">알림은 이 기기 안에서만 만들어요. 서버로 보내는 것은 없어요. 알림을 받지 않아도 앱은 그대로 쓸 수 있어요.</p>
    <button type="button" class="btn primary block" :disabled="busy" @click="turnOn"><Icon name="bell" />알림 받기</button>
    <button type="button" class="btn ghost block" @click="later">나중에</button>
    <p v-if="notifyStatus.permission === 'denied'" class="small muted">알림이 막혀 있으면 휴대폰 설정에서 이 앱의 알림을 켜 주세요.</p>
  </section>
</template>
