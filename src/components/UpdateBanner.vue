<script setup>
// 앱(스토어 설치본)이 새 화면 번들을 받는 중·바꾸는 중이라고 알린다. 웹에서는 상태가 바뀌지 않아 나오지 않는다.
// 받는 중: 위쪽 작은 띠(화면은 그대로 쓴다). 적용 중: 곧 앱이 다시 열리므로 화면을 덮는다.
import { computed } from 'vue'
import Icon from './Icon.vue'
import { update } from '../update/index.js'
import { updateMessage, updateVersions } from '../update/decision.js'

const message = computed(() => updateMessage(update))
const versions = computed(() => updateVersions(update))
const applying = computed(() => update.status === 'applying')
const percent = computed(() => (update.status === 'downloading' && Number.isFinite(update.percent) ? Math.max(0, Math.min(100, update.percent)) : null))
</script>

<template>
  <div v-if="applying" class="update-cover" role="alertdialog" aria-modal="true" aria-labelledby="update-cover-title">
    <div class="update-cover-box">
      <Icon name="refresh" :size="40" class="update-spin" />
      <h2 id="update-cover-title">{{ message }}</h2>
      <p>새 버전으로 바꾸고 있어요.<br>곧 앱이 다시 열려요.</p>
      <p class="small muted">여행 자료는 그대로 있어요.</p>
      <p v-if="versions" class="small muted update-version">{{ versions }}</p>
      <div class="update-track unknown"><span /></div>
    </div>
  </div>
  <div v-else-if="message" class="update-strip" role="status" aria-live="polite">
    <Icon name="download" :size="20" />
    <span>{{ message }}</span>
    <span v-if="versions" class="update-version muted">{{ versions }}</span>
    <div class="update-track" :class="{ unknown: percent === null }"><span :style="percent === null ? undefined : { width: percent + '%' }" /></div>
  </div>
</template>

<style scoped>
.update-strip {
  position: fixed;
  top: calc(var(--space-2) + env(safe-area-inset-top));
  left: var(--space-4);
  right: var(--space-4);
  z-index: 60;
  max-width: calc(var(--page-max) - var(--space-4) * 2);
  margin: 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-small);
  border: var(--border-strong) solid var(--accent);
  background: var(--surface);
  color: var(--ink);
  font-size: var(--font-small);
  font-weight: 700;
  box-shadow: var(--shadow);
  pointer-events: none;
}
.update-strip .update-track { flex-basis: 100%; }
.update-strip .update-version { flex-basis: 100%; font-weight: 400; font-size: var(--font-label); }
.update-version { font-variant-numeric: tabular-nums; }
.update-cover {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-5);
  background: var(--bg);
}
.update-cover-box { width: 100%; max-width: 360px; display: flex; flex-direction: column; align-items: center; gap: var(--space-3); text-align: center; }
.update-cover-box h2 { font-size: var(--font-title); }
.update-cover-box .update-track { width: 100%; margin-top: var(--space-3); }
.update-spin { color: var(--accent); animation: update-spin 1.4s linear infinite; }
.update-track { height: 6px; border-radius: 3px; background: var(--surface-2); overflow: hidden; }
.update-track span { display: block; height: 100%; border-radius: 3px; background: var(--accent); transition: width 0.2s linear; }
.update-track.unknown span { width: 35%; animation: update-slide 1.2s ease-in-out infinite alternate; }
@keyframes update-slide { from { transform: translateX(0); } to { transform: translateX(186%); } }
@keyframes update-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .update-spin, .update-track.unknown span { animation: none; }
  .update-track.unknown span { width: 100%; }
}
</style>
