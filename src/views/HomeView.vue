<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import TripHome from './TripHome.vue'
import { currentTrip } from '../store/trips.js'
import { readDraft } from '../store/draft.js'
import { CONVERSION_PROMPT } from '../import/index.js'
import { exampleTripText } from '../data/example.js'
import { instantToZoned } from '../time/zoned.js'
import { copyText } from '../utils/clipboard.js'
import { showToast } from '../store/toast.js'

const BASE = import.meta.env.BASE_URL
const router = useRouter()
const trip = computed(() => currentTrip.value)

async function copyPrompt() {
  const copied = await copyText(CONVERSION_PROMPT)
  showToast(copied ? '변환 프롬프트를 복사했어요' : '복사하지 못했어요. 설정에서 다시 해 보세요', copied ? 'check' : 'alert-triangle')
}

function loadExample() {
  const today = instantToZoned(Date.now(), 'Asia/Seoul').date
  readDraft(exampleTripText(today), 'example', '예시 여행')
  router.push('/import/check')
}
</script>

<template>
  <!-- 여행이 없을 때: 처음 쓰는 사람을 위한 안내 -->
  <main v-if="!trip" class="page has-actions">
    <div class="top-bar">
      <span class="eyebrow">모두의 편안한여행</span>
      <RouterLink class="icon-button" to="/settings" aria-label="설정"><Icon name="settings" /></RouterLink>
    </div>
    <section class="card empty">
      <img :src="`${BASE}assets/empty-trip.svg`" alt="" width="132" height="132">
      <h1>여행 계획을 한곳에서 확인해요</h1>
      <p class="muted">AI와 짠 여행 계획을 가져오면 언제 떠나는지, 무엇을 사고 예약해야 하는지, 도착하면 뭘 할지 정리해서 보여 드려요.</p>
    </section>
    <section class="card">
      <h2>이렇게 써요</h2>
      <ol class="steps-guide">
        <li>
          <div class="main">
            <b>AI와 여행 계획을 다 짜요</b>
            <p class="small muted">평소처럼 대화하며 계획을 만들어요.</p>
          </div>
        </li>
        <li>
          <div class="main" style="display:flex;flex-direction:column;gap:8px">
            <b>변환 프롬프트를 그 AI에 붙여 넣어요</b>
            <p class="small muted">AI가 계획을 이 앱이 읽는 형식(modu-trip)으로 바꿔 줘요.</p>
            <button type="button" class="btn" @click="copyPrompt"><Icon name="copy" />변환 프롬프트 복사</button>
          </div>
        </li>
        <li>
          <div class="main">
            <b>AI가 준 파일이나 글을 가져와요</b>
            <p class="small muted">파일로 열거나 글을 통째로 붙여 넣으면 돼요. 설명이 붙어 있어도 괜찮아요.</p>
          </div>
        </li>
      </ol>
    </section>
    <p class="small muted">여행 정보는 이 기기에 저장돼요. 일행을 초대한 여행만 암호화해서 같이 봐요. 가져온 뒤에는 인터넷 없이 쓸 수 있어요.</p>
    <div class="bottom-actions">
      <div class="inner">
        <RouterLink class="btn primary large block" to="/import"><Icon name="upload" />여행 가져오기</RouterLink>
        <button type="button" class="btn ghost block" @click="loadExample">예시 여행으로 먼저 보기</button>
      </div>
    </div>
  </main>

  <!-- 여행이 있을 때: 시기별 홈 -->
  <TripHome v-else />
</template>
