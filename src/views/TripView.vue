<script setup>
// 여행 화면: 여행 정보 고치기, 파일로 내보내기, AI로 고치기(3단계), 고친 계획 다시 가져오기, 여행 지우기
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import { currentTrip, removeTrip, tripStore } from '../store/trips.js'
import { exportText, exportFileName } from '../import/export.js'
import { REVISION_PROMPT } from '../import/index.js'
import { saveTextFile } from '../utils/saveFile.js'
import { copyText } from '../utils/clipboard.js'
import { periodLabel } from '../utils/format.js'
import { showToast } from '../store/toast.js'

const router = useRouter()
const record = computed(() => currentTrip.value)
const doc = computed(() => record.value.doc)
const counts = computed(() => ({
  bookings: doc.value.bookings.length,
  items: doc.value.days.reduce((sum, day) => sum + day.items.length, 0),
  guides: doc.value.guides.length,
  checks: doc.value.checklist.length
}))
const editedCount = computed(() => (record.value.state?.edited?.length ?? 0) + (record.value.state?.added?.length ?? 0))
const confirmDelete = ref(false)

async function saveFile() {
  try {
    const result = await saveTextFile(exportFileName(record.value), exportText(record.value))
    if (result === 'downloaded') showToast('파일을 내려받았어요', 'check')
    else if (result === 'shared') showToast('파일을 건넸어요', 'check')
  } catch {
    showToast('파일을 만들지 못했어요. 대신 "글로 복사"를 써 보세요', 'alert-triangle')
  }
}

async function copyJson() {
  const copied = await copyText(exportText(record.value))
  showToast(copied ? '여행 글을 복사했어요' : '복사하지 못했어요', copied ? 'check' : 'alert-triangle')
}

async function copyPrompt() {
  const copied = await copyText(REVISION_PROMPT)
  showToast(copied ? '계획 수정용 프롬프트를 복사했어요' : '복사하지 못했어요', copied ? 'check' : 'alert-triangle')
}

async function remove() {
  const title = doc.value.trip.title
  await removeTrip(record.value.id)
  showToast(`${title}: 지웠어요`, 'trash')
  router.replace('/')
}
</script>

<template>
  <main class="page no-tabs">
    <div class="top-bar">
      <button type="button" class="icon-button" aria-label="뒤로" @click="router.back()"><Icon name="arrow-left" /></button>
    </div>
    <header class="page-head">
      <span class="eyebrow">여행</span>
      <h1>{{ doc.trip.title }}</h1>
      <p>{{ periodLabel(doc.trip.startDate, doc.trip.endDate) }}<template v-if="doc.trip.travelers"> · {{ doc.trip.travelers }}명</template></p>
    </header>

    <section class="card">
      <dl class="facts">
        <dt>예약</dt><dd>{{ counts.bookings }}개</dd>
        <dt>일정</dt><dd>{{ counts.items }}개</dd>
        <dt>가이드</dt><dd>{{ counts.guides }}개</dd>
        <dt>체크리스트</dt><dd>{{ counts.checks }}개</dd>
      </dl>
      <RouterLink class="btn block" to="/edit/trip"><Icon name="pencil" />여행 이름·인원·메모 고치기</RouterLink>
      <p class="small muted">예약·일정·가이드·체크리스트는 각 화면에서 바로 고치거나 넣을 수 있어요.</p>
    </section>

    <section class="card">
      <h2 class="section-title"><Icon name="sparkles" />AI로 계획 고치기</h2>
      <p class="small">일정을 크게 바꾸거나 날짜를 옮길 때는 AI에게 맡기는 게 편해요. 앱에서 적은 것(샀어요·예약했어요 표시, 체크·메모)은 그대로 남아요.</p>
      <ol class="steps-guide">
        <li>
          <div class="section">
            <span><b>지금 여행을 내보내요.</b> 파일로 저장하거나 글로 복사해요.</span>
            <div class="row-with-action" style="flex-wrap:wrap">
              <button type="button" class="btn compact" @click="saveFile"><Icon name="file-export" :size="20" />파일로 저장</button>
              <button type="button" class="btn compact" @click="copyJson"><Icon name="copy" :size="20" />글로 복사</button>
            </div>
          </div>
        </li>
        <li>
          <div class="section">
            <span><b>AI 대화에 프롬프트와 여행을 넣어요.</b> 프롬프트의 [고칠 내용]에 바꿀 것을 적고, 내보낸 파일을 첨부하거나 글을 붙여 넣어요.</span>
            <button type="button" class="btn compact" style="align-self:flex-start" @click="copyPrompt"><Icon name="copy" :size="20" />계획 수정용 프롬프트 복사</button>
          </div>
        </li>
        <li>
          <div class="section">
            <span><b>AI가 준 답을 다시 가져와요.</b> 바뀐 것을 먼저 보여 드리고, 앱과 AI가 둘 다 고친 곳은 어느 쪽으로 할지 물어요.</span>
            <RouterLink class="btn compact primary" style="align-self:flex-start" :to="{ path: '/import', query: { into: record.id } }"><Icon name="file-import" :size="20" />고친 계획 가져오기</RouterLink>
          </div>
        </li>
      </ol>
    </section>

    <section class="card">
      <h2 class="section-title"><Icon name="download" />다른 기기로 옮기거나 보관하기</h2>
      <p class="small">파일로 저장해 두면 새 휴대폰에서 '여행 가져오기'로 그대로 다시 열 수 있어요. 앱에서 적은 것{{ editedCount ? `(${editedCount}곳)` : '' }}도 함께 들어가요.</p>
      <p class="small muted">파일을 어디에 둘지는 직접 골라요. 앱이 스스로 어디로 보내지 않아요. 예약번호가 들어 있으니 아무 데나 올리지 마세요.</p>
      <button type="button" class="btn block" @click="saveFile"><Icon name="file-export" />파일로 저장</button>
    </section>

    <section class="card">
      <h2 class="section-title"><Icon name="trash" />여행 지우기</h2>
      <template v-if="!confirmDelete">
        <p class="small muted">이 기기에서 여행과 앱에서 적은 것을 모두 지워요.{{ tripStore.trips.length > 1 ? ' 다른 여행은 그대로예요.' : '' }}</p>
        <button type="button" class="btn danger block" @click="confirmDelete = true"><Icon name="trash" />이 여행 지우기</button>
      </template>
      <div v-else class="notice danger" role="alert">
        <Icon name="alert-triangle" class="icon" />
        <div class="body">
          <b>정말 지울까요? 되돌릴 수 없어요.</b>
          <span class="small">나중에 다시 보려면 먼저 '파일로 저장'을 해 두세요.</span>
          <div class="row-with-action" style="flex-wrap:wrap">
            <button type="button" class="btn danger" @click="remove">지우기</button>
            <button type="button" class="btn" @click="confirmDelete = false">그만두기</button>
          </div>
        </div>
      </div>
    </section>
  </main>
</template>
