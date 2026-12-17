<script setup>
import { ref, computed } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import Icon from '../components/Icon.vue'
import { ACCEPTED_FILES, MAX_FILE_BYTES, CONVERSION_PROMPT } from '../import/index.js'
import { readDraft } from '../store/draft.js'
import { tripStore } from '../store/trips.js'
import { copyText } from '../utils/clipboard.js'
import { showToast } from '../store/toast.js'

const router = useRouter()
const route = useRoute()
// 여행 화면의 "다시 가져오기"로 오면 ?into=여행id. 그 여행과 비교해 바뀐 것만 반영한다
const into = computed(() => tripStore.trips.find(trip => trip.id === route.query.into) ?? null)
const fileInput = ref(null)
const pasted = ref('')
const fileError = ref('')
const pasteError = ref('')

async function onFile(event) {
  fileError.value = ''
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  if (file.size > MAX_FILE_BYTES) {
    fileError.value = `파일이 너무 커요(${Math.round(file.size / 1024 / 1024)}MB). 여행 파일은 보통 1MB보다 작아요. 맞는 파일인지 확인하세요.`
    return
  }
  try {
    readDraft(await file.text(), 'file', file.name, into.value?.id ?? null)
    router.push('/import/check')
  } catch {
    fileError.value = '파일을 읽지 못했어요. 다른 앱에서 내려받기가 끝났는지 확인하고 다시 골라 보세요.'
  }
}

function readPasted() {
  pasteError.value = ''
  if (!pasted.value.trim()) {
    pasteError.value = 'AI가 준 답을 위 칸에 붙여 넣어 주세요.'
    return
  }
  readDraft(pasted.value, 'paste', null, into.value?.id ?? null)
  router.push('/import/check')
}

async function pasteFromClipboard() {
  pasteError.value = ''
  try {
    const text = await navigator.clipboard.readText()
    if (text.trim()) pasted.value = text
    else pasteError.value = '클립보드가 비어 있어요. AI의 답을 먼저 복사하세요.'
  } catch {
    pasteError.value = '클립보드를 읽지 못했어요. 칸을 길게 눌러 붙여 넣어 주세요.'
  }
}

async function copyPrompt() {
  const copied = await copyText(CONVERSION_PROMPT)
  showToast(copied ? '변환 프롬프트를 복사했어요' : '복사하지 못했어요', copied ? 'check' : 'alert-triangle')
}
</script>

<template>
  <main class="page no-tabs">
    <div class="top-bar">
      <button type="button" class="icon-button" aria-label="뒤로" @click="router.back()"><Icon name="arrow-left" /></button>
    </div>
    <div v-if="into" class="page-head">
      <span class="eyebrow">{{ into.doc.trip.title }}</span>
      <h1>고친 계획 다시 가져오기</h1>
      <p>AI가 고쳐 준 파일이나 글을 가져오면, 지금 여행과 비교해서 바뀐 것을 먼저 보여 드려요. 샀어요·예약했어요 표시, 체크·메모는 그대로 둬요.</p>
    </div>
    <div v-else class="page-head">
      <h1>여행 가져오기</h1>
      <p>여행 계획을 그대로 넣는 것이 아니에요. AI에게 변환 프롬프트를 보내 이 앱이 읽는 형식으로 바꾼 다음 가져와요.</p>
    </div>

    <section v-if="!into" class="card">
      <h2 class="section-title"><Icon name="list-check" />이 순서로 해요</h2>
      <ol class="steps-guide">
        <li>
          <div class="main">
            <b>여행 계획이 있는 AI 대화를 열어요</b>
            <p class="small muted">챗GPT, 제미나이, 클로드처럼 계획을 같이 짠 AI예요. 계획이 메모나 문서에만 있으면 새 대화에 그 내용을 먼저 붙여 넣어요.</p>
          </div>
        </li>
        <li>
          <div class="main" style="display:flex;flex-direction:column;gap:8px">
            <b>변환 프롬프트를 복사해 그 대화에 보내요</b>
            <p class="small muted">아래 버튼으로 복사한 뒤 AI 대화창에 붙여 넣고 보내면, AI가 계획을 이 앱이 읽는 형식(modu-trip)으로 바꿔 줘요.</p>
            <button type="button" class="btn primary large block" @click="copyPrompt"><Icon name="copy" />변환 프롬프트 복사</button>
          </div>
        </li>
        <li>
          <div class="main">
            <b>AI가 준 답을 여기로 가져와요</b>
            <p class="small muted">답을 통째로 복사해 아래 ‘글로 붙여 넣기’에 넣거나, AI가 파일로 줬으면 ‘파일로 가져오기’에서 골라요.</p>
          </div>
        </li>
      </ol>
    </section>

    <section class="card">
      <h2 class="section-title"><Icon name="clipboard-text" />글로 붙여 넣기</h2>
      <p class="small muted">AI의 답을 통째로 붙여 넣어도 돼요. 코드 블록 표시나 앞뒤 설명은 앱이 걸러내요.</p>
      <label class="field">
        <span class="sr-only">AI의 답</span>
        <textarea v-model="pasted" class="input" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder='{ "format": "modu-trip", ... }' />
      </label>
      <div class="btn-row">
        <button type="button" class="btn large" @click="pasteFromClipboard"><Icon name="clipboard-text" />클립보드에서</button>
        <button type="button" class="btn primary large" @click="readPasted"><Icon name="check" />읽기</button>
      </div>
      <p v-if="pasteError" class="notice danger small" role="alert">{{ pasteError }}</p>
    </section>

    <section class="card">
      <h2 class="section-title"><Icon name="file-text" />파일로 가져오기</h2>
      <p class="small muted">trip.json처럼 AI가 만들어 준 파일(.json, .txt, .md)을 골라요.</p>
      <input ref="fileInput" class="sr-only" type="file" :accept="ACCEPTED_FILES" @change="onFile">
      <button type="button" class="btn large block" @click="fileInput.click()"><Icon name="upload" />파일 고르기</button>
      <p v-if="fileError" class="notice danger small" role="alert">{{ fileError }}</p>
    </section>

    <section v-if="into" class="card quiet">
      <h2 class="section-title"><Icon name="help-circle" />아직 변환하지 않았나요?</h2>
      <p class="small">여행 계획을 만든 AI에게 변환 프롬프트를 붙여 넣으면 이 앱이 읽는 형식으로 바꿔 줘요.</p>
      <button type="button" class="btn block" @click="copyPrompt"><Icon name="copy" />변환 프롬프트 복사</button>
    </section>
  </main>
</template>
