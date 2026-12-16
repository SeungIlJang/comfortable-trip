<script setup>
import { useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import NotifySettings from '../components/NotifySettings.vue'
import LinkList from '../components/LinkList.vue'
import { settings } from '../store/settings.js'
import { CONVERSION_PROMPT, REVISION_PROMPT } from '../import/index.js'
import { copyText } from '../utils/clipboard.js'
import { showToast } from '../store/toast.js'
import { update } from '../update/index.js'
import { updateNote, versionLabel } from '../update/decision.js'

const router = useRouter()
// 게시된 사이트의 방침 페이지(public/privacy.html). 기기의 브라우저로 연다
const PRIVACY_URL = `${__SITE_URL__}privacy.html`
const THEMES = [{ value: 'system', label: '기기 설정' }, { value: 'light', label: '밝게', icon: 'sun' }, { value: 'dark', label: '어둡게', icon: 'moon' }]
const SIZES = [{ value: 'normal', label: '보통' }, { value: 'large', label: '크게' }, { value: 'xlarge', label: '아주 크게' }]

async function copy(text, done) {
  const copied = await copyText(text)
  showToast(copied ? done : '복사하지 못했어요', copied ? 'check' : 'alert-triangle')
}
</script>

<template>
  <main class="page no-tabs">
    <div class="top-bar">
      <button type="button" class="icon-button" aria-label="뒤로" @click="router.back()"><Icon name="arrow-left" /></button>
    </div>
    <div class="page-head"><h1>설정</h1></div>

    <NotifySettings />

    <section class="card">
      <h2 class="section-title"><Icon name="sun" />화면 밝기</h2>
      <div class="segmented" role="group" aria-label="화면 밝기">
        <button v-for="theme in THEMES" :key="theme.value" type="button" :aria-pressed="settings.theme === theme.value" @click="settings.theme = theme.value">{{ theme.label }}</button>
      </div>
    </section>

    <section class="card">
      <h2 class="section-title"><Icon name="text-size" />글자 크기</h2>
      <div class="segmented" role="group" aria-label="글자 크기">
        <button v-for="size in SIZES" :key="size.value" type="button" :aria-pressed="settings.size === size.value" @click="settings.size = size.value">{{ size.label }}</button>
      </div>
      <p class="muted">공항이나 역에서 걸으며 볼 때는 "크게"를 권해요.</p>
    </section>

    <section class="card">
      <h2 class="section-title"><Icon name="copy" />AI에 붙여 넣을 프롬프트</h2>
      <p class="small muted">처음 가져올 때는 변환 프롬프트를, 가져온 계획을 AI와 고칠 때는 계획 수정용 프롬프트를 써요.</p>
      <button type="button" class="btn block" @click="copy(CONVERSION_PROMPT, '변환 프롬프트를 복사했어요')"><Icon name="copy" />변환 프롬프트 복사</button>
      <button type="button" class="btn block" @click="copy(REVISION_PROMPT, '계획 수정용 프롬프트를 복사했어요')"><Icon name="copy" />계획 수정용 프롬프트 복사</button>
    </section>

    <section class="card quiet">
      <h2 class="section-title"><Icon name="info-circle" />이 앱</h2>
      <p class="small">여행 자료는 이 기기에만 있어요. 앱은 새 버전이 있는지 확인하고 받기만 하고, 여행이나 기기 정보를 보내지 않아요.</p>
      <p v-if="versionLabel(update)" class="small muted">{{ versionLabel(update) }}</p>
      <p v-if="updateNote(update)" class="small muted" aria-live="polite">{{ updateNote(update) }}</p>
      <RouterLink class="btn block" to="/licenses"><Icon name="file-text" />사용한 자료와 라이선스</RouterLink>
      <LinkList :links="[{ title: '개인정보처리방침', url: PRIVACY_URL }]" />
    </section>
  </main>
</template>
