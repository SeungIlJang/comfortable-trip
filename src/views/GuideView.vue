<script setup>
// 따라 하기: 한 화면에 한 단계. 큰 글씨, 현지 표기(sign)는 표지판처럼, 아래쪽 큰 "했어요 → 다음".
// 끝낸 단계는 기억해 두고, 다시 열면 아직 안 한 첫 단계부터.
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import LinkList from '../components/LinkList.vue'
import { currentTrip, setGuideStep, resetGuide } from '../store/trips.js'
import { guideProgress } from '../trip/guide.js'
import { dateLabel } from '../utils/format.js'
import { showToast } from '../store/toast.js'

const route = useRoute()
const router = useRouter()
const record = computed(() => currentTrip.value)
const guide = computed(() => record.value.doc.guides.find(entry => entry.id === route.params.id) ?? null)
const progress = computed(() => guide.value && guideProgress(guide.value, record.value.state?.guideProgress?.[guide.value.id]))

const index = ref(0)
const finished = ref(false)

// 처음 열 때: ?step=단계id, 아니면 아직 안 한 첫 단계. 다 했으면 완료 화면
watch(guide, value => {
  if (!value) return
  const asked = value.steps.findIndex(step => step.id === route.query.step)
  index.value = asked >= 0 ? asked : progress.value.resumeAt
  finished.value = asked < 0 && progress.value.complete
}, { immediate: true })

const entry = computed(() => progress.value?.steps[index.value] ?? null)
const isLast = computed(() => guide.value && index.value === guide.value.steps.length - 1)
const percent = computed(() => progress.value?.total ? Math.round((progress.value.count / progress.value.total) * 100) : 0)

function top() {
  window.scrollTo({ top: 0 })
}

async function doneAndNext() {
  await setGuideStep(record.value.id, guide.value.id, entry.value.step.id, true)
  if (!isLast.value) index.value++
  else if (progress.value.complete) finished.value = true
  else {
    // 건너뛴 단계가 있으면 끝났다고 하지 않고 그 단계로
    const left = progress.value.total - progress.value.count
    index.value = progress.value.resumeAt
    showToast(`건너뛴 단계가 ${left}개 있어요`, 'info-circle')
  }
  top()
}

function go(to) {
  index.value = Math.min(Math.max(0, to), guide.value.steps.length - 1)
  finished.value = false
  top()
}

async function undoStep() {
  await setGuideStep(record.value.id, guide.value.id, entry.value.step.id, false)
}

async function restart() {
  await resetGuide(record.value.id, guide.value.id)
  go(0)
}

function close() {
  if (window.history.state?.back) router.back()
  else router.push('/now')
}
</script>

<template>
  <main v-if="guide && guide.steps.length" class="page no-tabs has-actions">
    <div class="top-bar">
      <button type="button" class="icon-button" aria-label="뒤로" @click="close"><Icon name="arrow-left" /></button>
      <span class="label" aria-live="polite">{{ progress.count }} / {{ progress.total }} 했어요</span>
    </div>
    <div class="meter" aria-hidden="true"><span :style="{ width: `${percent}%` }" /></div>

    <header class="page-head">
      <span class="eyebrow">{{ guide.title }}</span>
      <p v-if="guide.when || guide.date" class="small">{{ [guide.date ? dateLabel(guide.date) : null, guide.when].filter(Boolean).join(' · ') }}</p>
    </header>

    <!-- 다 했을 때 -->
    <section v-if="finished" class="card done" aria-live="polite">
      <h1 class="section-title"><Icon name="circle-check" style="color:var(--done)" />모두 마쳤어요</h1>
      <p>{{ progress.total }}단계를 다 했어요. 단계를 눌러 다시 볼 수 있어요.</p>
      <button type="button" class="btn" @click="restart"><Icon name="refresh" />처음부터 다시 하기</button>
    </section>

    <!-- 한 단계 -->
    <section v-else class="sign-card" aria-live="polite" :aria-label="`${index + 1}단계`">
      <div class="band">
        <span class="grow">{{ index + 1 }}단계 / {{ progress.total }}</span>
        <span v-if="entry.done"><Icon name="circle-check" :size="20" /> 했어요</span>
      </div>
      <div class="body">
        <h1 class="step-title">{{ entry.step.title }}</h1>
        <p v-if="entry.step.sign" class="sign-text">{{ entry.step.sign }}</p>
        <p v-if="entry.step.detail" class="step-detail">{{ entry.step.detail }}</p>
        <LinkList :links="entry.step.links" />
        <button v-if="entry.done" type="button" class="btn ghost" style="align-self:flex-start" @click="undoStep">
          <Icon name="arrow-back-up" :size="20" />안 한 것으로
        </button>
      </div>
    </section>

    <details class="fold">
      <summary>전체 단계 보기<Icon class="chev" name="chevron-down" /></summary>
      <div class="fold-body">
        <ul class="tap-list">
          <li v-for="(item, at) in progress.steps" :key="item.step.id">
            <button type="button" class="tap-row step-jump" :aria-current="!finished && at === index ? 'step' : undefined" @click="go(at)">
              <Icon class="lead" :name="item.done ? 'circle-check' : 'circle'" :style="item.done ? 'color:var(--done)' : ''" />
              <span class="main">
                <span :class="{ muted: item.done }">{{ at + 1 }}. {{ item.step.title }}</span>
                <span v-if="item.done" class="sr-only">했어요</span>
              </span>
            </button>
          </li>
        </ul>
        <LinkList :links="guide.links" />
        <RouterLink class="btn block" :to="`/edit/guide/${guide.id}`"><Icon name="pencil" />이 가이드 고치기</RouterLink>
      </div>
    </details>

    <div class="bottom-actions">
      <div class="inner">
        <template v-if="!finished">
          <button type="button" class="btn primary large block" @click="doneAndNext">
            <Icon name="check" />{{ isLast ? '했어요 · 끝' : '했어요 → 다음' }}
          </button>
          <div class="row">
            <button type="button" class="btn" :disabled="index === 0" @click="go(index - 1)"><Icon name="chevron-left" />이전</button>
            <button type="button" class="btn" :disabled="isLast" @click="go(index + 1)">건너뛰기<Icon name="chevron-right" /></button>
          </div>
        </template>
        <button v-else type="button" class="btn primary large block" @click="close">돌아가기</button>
      </div>
    </div>
  </main>
  <main v-else class="page no-tabs">
    <section class="card empty">
      <h1>이 안내를 찾을 수 없어요</h1>
      <p class="muted">지워졌거나 단계가 없는 안내예요.</p>
      <RouterLink v-if="guide" class="btn" :to="`/edit/guide/${guide.id}`">단계 넣기</RouterLink>
      <RouterLink class="btn" to="/">홈으로</RouterLink>
    </section>
  </main>
</template>
