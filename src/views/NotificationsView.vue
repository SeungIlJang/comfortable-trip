<script setup>
// 홈의 종 아이콘으로 여는 화면. 이 기기에 예약될 알림을 언제·무엇이 오는지 그대로 보여 준다.
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import { notifySettings } from '../store/settings.js'
import { currentTrip } from '../store/trips.js'
import { upcoming, notifyStatus, turnOnNotifications, refreshPermission } from '../notify/index.js'
import { whenLabel, KIND_LABELS } from '../notify/labels.js'
import { showToast } from '../store/toast.js'

const router = useRouter()
onMounted(refreshPermission)

function back() {
  if (window.history.state?.back) router.back()
  else router.push('/')
}

const status = computed(() => {
  if (notifyStatus.permission === 'unsupported') return { tone: 'info', icon: 'info-circle', text: '브라우저에서는 알림이 울리지 않아요. 앱에서는 아래 목록대로 울려요.' }
  if (!notifySettings.enabled) return { tone: 'warn', icon: 'bell', text: '알림이 꺼져 있어요. 켜면 아래 목록대로 알려 드려요.' }
  if (notifyStatus.permission === 'denied') return { tone: 'danger', icon: 'alert-triangle', text: '휴대폰 설정에서 이 앱의 알림이 꺼져 있어요. 설정 > 앱 > 모두의 편안한여행 > 알림에서 켜 주세요.' }
  return { tone: 'done', icon: 'circle-check', text: `알림이 켜져 있어요. 아래 ${upcoming.value.length}개가 이 휴대폰에서 울려요.` }
})

// 지금 보고 있는 여행의 알림만 눌러서 해당 화면으로 간다
const linkOf = entry => (entry.route && entry.tripId === currentTrip.value?.id ? entry.route : null)

async function turnOn() {
  const state = await turnOnNotifications()
  if (state === 'granted') showToast('알림을 켰어요')
  else if (state === 'unsupported') showToast('브라우저에서는 알림이 울리지 않아요', 'info-circle')
  else showToast('알림을 허용하지 않았어요', 'info-circle')
}
</script>

<template>
  <main class="page">
    <div class="top-bar">
      <button type="button" class="icon-button" aria-label="뒤로" @click="back"><Icon name="arrow-left" /></button>
      <RouterLink class="icon-button" to="/settings" aria-label="알림 설정"><Icon name="settings" /></RouterLink>
    </div>
    <header class="page-head">
      <h1>알림</h1>
      <p>앞으로 올 알림이에요. 시각은 이 휴대폰의 시각이에요.</p>
    </header>

    <div class="notice" :class="status.tone">
      <Icon :name="status.icon" class="icon" />
      <div class="body">{{ status.text }}</div>
    </div>
    <button v-if="!notifySettings.enabled && notifyStatus.permission !== 'unsupported'" type="button" class="btn primary block" @click="turnOn"><Icon name="bell" />알림 켜기</button>

    <section class="card">
      <p v-if="!upcoming.length" class="muted">앞으로 올 알림이 없어요.</p>
      <ul v-else class="tap-list">
        <li v-for="entry in upcoming" :key="entry.id">
          <component :is="linkOf(entry) ? 'RouterLink' : 'div'" :to="linkOf(entry) ?? undefined" class="notify-row">
            <span class="label">{{ whenLabel(entry.at) }} · {{ KIND_LABELS[entry.kind] ?? '알림' }}</span>
            <b style="display:block">{{ entry.title }}</b>
            <span class="small muted" style="white-space:pre-line">{{ entry.body }}</span>
          </component>
        </li>
      </ul>
    </section>

    <RouterLink class="btn block" to="/settings"><Icon name="settings" />어떤 알림을 받을지 바꾸기</RouterLink>
  </main>
</template>

<style scoped>
.notify-row { display: block; padding: 10px 0; color: inherit; text-decoration: none; }
</style>
