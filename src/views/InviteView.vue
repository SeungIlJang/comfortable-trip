<script setup>
// 초대하기: 여행 하나를 같이 쓰기 시작하고, 초대 링크와 코드를 보낸다.
// 초대하기 전까지 여행은 기기 밖으로 나가지 않는다. 시작하면 암호화한 글만 서버에 올라간다(src/sync).
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import { tripStore } from '../store/trips.js'
import { syncAvailable, isShared, startSharing, stopSharing, endSharing, shareInvite, syncTrip, syncErrorText } from '../sync/index.js'
import { prettyCode } from '../sync/code.js'
import { whenLabel } from '../notify/labels.js'
import { copyText } from '../utils/clipboard.js'
import { periodLabel } from '../utils/format.js'
import { showToast } from '../store/toast.js'

const route = useRoute()
const router = useRouter()
const record = computed(() => tripStore.trips.find(trip => trip.id === route.params.id) ?? null)
const shared = computed(() => isShared(record.value))
const code = computed(() => (shared.value ? prettyCode(record.value.share.code) : ''))
const busy = ref(false)
const failure = ref('')
const confirm = ref(null) // 'stop' | 'end'

function back() {
  if (window.history.state?.back) router.back()
  else router.push('/trips')
}

async function run(task) {
  busy.value = true
  failure.value = ''
  try {
    await task()
  } catch (error) {
    failure.value = syncErrorText(error)
  } finally {
    busy.value = false
  }
}

const start = () => run(async () => {
  await startSharing(record.value)
  showToast('같이 쓰기를 시작했어요. 초대를 보내 보세요')
})

async function send() {
  const result = await shareInvite(record.value)
  if (result === 'copied') showToast('초대 문구를 복사했어요. 메신저에 붙여 넣어 보내세요')
  else if (result === 'failed') failure.value = '보내지 못했어요. 아래 코드를 직접 알려 주세요.'
}

async function copyCode() {
  const copied = await copyText(code.value)
  showToast(copied ? '초대 코드를 복사했어요' : '복사하지 못했어요', copied ? 'check' : 'alert-triangle')
}

const stop = () => run(async () => {
  await stopSharing(record.value)
  confirm.value = null
  showToast('이 기기에서 같이 쓰기를 그만뒀어요', 'info-circle')
})

const end = () => run(async () => {
  await endSharing(record.value)
  confirm.value = null
  showToast('같이 쓰기를 모두 끝냈어요', 'info-circle')
})

const syncNow = () => run(async () => {
  const outcome = await syncTrip(record.value)
  if (outcome === 'error') failure.value = syncErrorText(record.value.share?.error)
  else showToast('지금 맞췄어요')
})
</script>

<template>
  <main class="page no-tabs">
    <div class="top-bar">
      <button type="button" class="icon-button" aria-label="뒤로" @click="back"><Icon name="arrow-left" /></button>
    </div>

    <div v-if="!record" class="notice warn"><Icon name="alert-triangle" class="icon" /><div class="body">여행을 찾지 못했어요.</div></div>

    <template v-else>
      <header class="page-head">
        <span class="eyebrow">초대하기</span>
        <h1>{{ record.doc.trip.title }}</h1>
        <p>{{ periodLabel(record.doc.trip.startDate, record.doc.trip.endDate) }}</p>
      </header>

      <div v-if="!syncAvailable" class="notice warn">
        <Icon name="cloud-off" class="icon" />
        <div class="body">같이 쓰기 서버가 아직 준비되지 않았어요. 준비되면 여기서 초대할 수 있어요.</div>
      </div>

      <!-- 아직 같이 쓰지 않는 여행 -->
      <template v-else-if="!shared">
        <section class="card">
          <h2 class="section-title"><Icon name="users" />일행과 같은 일정을 봐요</h2>
          <p>초대받은 사람은 이 여행을 그대로 받아요. 누가 일정을 고치거나 "샀어요"·"예약했어요"를 누르면 모두의 휴대폰에 반영돼요.</p>
          <ul class="plain-list small">
            <li><b>같이 보는 것</b>: 일정, 예약·구매와 끝냈다는 표시, 예약번호, 메모, 고른 A안·B안, 할 일 체크</li>
            <li><b>각자 보는 것</b>: 준비물 체크, 알림 설정</li>
          </ul>
        </section>
        <div class="notice info">
          <Icon name="lock" class="icon" />
          <div class="body small">
            <span>초대하면 이 여행이 <b>암호화되어</b> 서버에 올라가요. 초대 코드를 가진 사람만 읽을 수 있고, 서버와 운영자는 내용을 볼 수 없어요.</span>
            <span>초대하지 않은 여행은 지금처럼 이 휴대폰에만 있어요.</span>
          </div>
        </div>
        <button type="button" class="btn primary large block" :disabled="busy" @click="start"><Icon name="user-plus" />같이 쓰기 시작하고 초대하기</button>
      </template>

      <!-- 같이 쓰는 여행 -->
      <template v-else>
        <section class="card">
          <h2 class="section-title"><Icon name="user-plus" />초대 보내기</h2>
          <p class="small muted">받은 사람은 링크에서 앱을 설치한 뒤 "일정 같이 보기"를 누르면 들어와요.</p>
          <button type="button" class="btn primary large block" @click="send"><Icon name="share" />초대 링크 보내기</button>
          <div class="code-box">
            <div class="grow">
              <span class="label">초대 코드</span>
              <strong class="code" aria-label="초대 코드">{{ code }}</strong>
            </div>
            <button type="button" class="btn" @click="copyCode"><Icon name="copy" />복사</button>
          </div>
          <p class="small muted">이 코드를 아는 사람은 누구나 이 여행을 보고 고칠 수 있어요. 일행에게만 보내세요.</p>
        </section>

        <section class="card quiet">
          <h2 class="section-title"><Icon name="refresh" />맞춘 상태</h2>
          <p v-if="record.share.error" class="small">{{ syncErrorText(record.share.error) }}</p>
          <p v-else class="small">마지막으로 맞춘 때: {{ whenLabel(record.share.syncedAt) }}</p>
          <p class="small muted">앱을 보는 동안 15초마다 맞춰요. 인터넷이 없을 때 고친 것은 연결되면 올라가요.</p>
          <button type="button" class="btn block" :disabled="busy" @click="syncNow"><Icon name="refresh" />지금 맞추기</button>
        </section>

        <section class="card quiet">
          <h2 class="section-title"><Icon name="cloud-off" />같이 쓰기 그만두기</h2>
          <template v-if="!confirm">
            <button type="button" class="btn block" @click="confirm = 'stop'">이 휴대폰에서만 그만두기</button>
            <button type="button" class="btn block" @click="confirm = 'end'">모두의 같이 쓰기 끝내기</button>
          </template>
          <template v-else>
            <p v-if="confirm === 'stop'" class="small">이 휴대폰만 빠져요. 여행은 이 휴대폰에 남고, 일행은 계속 같이 써요. 다시 들어오려면 초대 코드가 필요해요.</p>
            <p v-else class="small">서버에 올린 여행을 지워요. 모든 일행의 같이 쓰기가 끝나고, 여행은 각자의 휴대폰에 남아요. 되돌릴 수 없어요.</p>
            <div class="btn-row">
              <button type="button" class="btn" @click="confirm = null">취소</button>
              <button type="button" class="btn danger" :disabled="busy" @click="confirm === 'stop' ? stop() : end()">{{ confirm === 'stop' ? '그만두기' : '모두 끝내기' }}</button>
            </div>
          </template>
        </section>
      </template>

      <p v-if="failure" class="notice danger small" role="alert">{{ failure }}</p>
    </template>
  </main>
</template>

<style scoped>
.plain-list { margin: 0; padding-left: 1.1em; display: flex; flex-direction: column; gap: var(--space-1); }
.code-box { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); padding: var(--space-3); border: var(--border) dashed var(--line, currentColor); border-radius: var(--radius-small); }
.code-box .grow { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.code-box .grow { flex: 1 1 100%; }
.code-box .btn { flex: 1; }
.code { font-size: 1.15em; letter-spacing: 0.04em; font-variant-numeric: tabular-nums; white-space: nowrap; }
</style>
