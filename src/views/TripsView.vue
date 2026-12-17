<script setup>
// 여행 목록: 지금·다가오는 여행과 다녀온 여행을 따로. 누르면 그 여행으로 바꾼다.
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import { tripStore, currentTrip, selectTrip } from '../store/trips.js'
import { tripGroups } from '../trip/trips.js'
import { ddayLabel } from '../trip/timeline.js'
import { periodLabel } from '../utils/format.js'
import { now } from '../time/clock.js'
import { isShared } from '../sync/index.js'

const router = useRouter()
const groups = computed(() => tripGroups(tripStore.trips, now.value))
const statusOf = row => row.phase === 'during'
  ? { text: '여행 중', tone: 'info', icon: 'plane' }
  : row.phase === 'before'
    ? { text: ddayLabel(row.days), tone: 'neutral', icon: 'calendar' }
    : { text: '다녀옴', tone: 'done', icon: 'circle-check' }

function open(row) {
  selectTrip(row.record.id)
  router.push('/')
}
</script>

<template>
  <main class="page no-tabs">
    <div class="top-bar">
      <button type="button" class="icon-button" aria-label="뒤로" @click="router.back()"><Icon name="arrow-left" /></button>
    </div>
    <header class="page-head">
      <h1>내 여행</h1>
      <p>보고 싶은 여행을 누르세요. 알림은 다녀오지 않은 여행 모두에 와요.</p>
    </header>

    <section v-for="group in [{ key: 'active', title: '다가오는 여행', rows: groups.active }, { key: 'past', title: '다녀온 여행', rows: groups.past }]" v-show="group.rows.length" :key="group.key" class="card" :class="{ quiet: group.key === 'past' }">
      <h2>{{ group.title }} {{ group.rows.length }}</h2>
      <ul class="tap-list">
        <li v-for="row in group.rows" :key="row.record.id">
          <button type="button" class="tap-row" :aria-current="row.record.id === currentTrip?.id ? 'true' : undefined" @click="open(row)">
            <Icon class="lead" :name="row.record.id === currentTrip?.id ? 'circle-check' : 'circle'" :label="row.record.id === currentTrip?.id ? '지금 보는 여행' : undefined" />
            <span class="main">
              <b>{{ row.record.doc.trip.title }}</b>
              <span class="small muted">{{ periodLabel(row.record.doc.trip.startDate, row.record.doc.trip.endDate) }}</span>
              <span class="status" :class="statusOf(row).tone" style="align-self:flex-start"><Icon :name="statusOf(row).icon" :size="18" />{{ statusOf(row).text }}</span>
            </span>
            <Icon class="end" name="chevron-right" />
          </button>
          <RouterLink class="btn compact invite" :to="`/invite/${row.record.id}`"><Icon :name="isShared(row.record) ? 'users' : 'user-plus'" :size="20" />{{ isShared(row.record) ? '같이 쓰는 중 · 초대하기' : '초대하기' }}</RouterLink>
        </li>
      </ul>
    </section>

    <RouterLink class="btn primary large block" to="/import"><Icon name="plus" />여행 더 가져오기</RouterLink>
    <RouterLink class="btn large block" to="/join"><Icon name="key" />초대 코드로 참여</RouterLink>
    <p class="small muted">여행을 지우려면 그 여행을 연 뒤 여행 화면(홈 오른쪽 위 문서 아이콘)에서 지워요.</p>
  </main>
</template>

<style scoped>
.invite { margin: 0 0 var(--space-3) calc(24px + var(--space-3)); }
</style>
