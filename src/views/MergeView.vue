<script setup>
// 다시 가져오기: 지금 여행과 새 파일을 비교해 바뀐 것을 먼저 보여 주고, 둘 다 고친 곳은 어느 쪽을 쓸지 묻는다.
// 샀어요·예약했어요 표시, 체크·예약번호·메모 등 앱에서 적은 것은 새 파일이 그 칸을 바꾸지 않았으면 그대로 둔다.
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import { draft, clearDraft } from '../store/draft.js'
import { tripStore, addTrip, replaceTrip } from '../store/trips.js'
import { planMerge, mergeState, entryLabel, fieldLabel, valueLabel } from '../import/merge.js'
import { periodLabel } from '../utils/format.js'
import { showToast } from '../store/toast.js'

const router = useRouter()
const pending = draft.pending
const tripOf = id => tripStore.trips.find(trip => trip.id === id) ?? null
const similar = (pending?.similarIds ?? []).map(tripOf).filter(Boolean)
// 같은 여행이 확실하면 바로 비교, 비슷한 여행만 있으면 먼저 묻는다
const targetId = ref(pending?.exactId ?? null)
const target = computed(() => tripOf(targetId.value))
const plan = computed(() => target.value ? planMerge(target.value, pending.doc) : null)
const choices = reactive({})
const saving = ref(false)

const left = computed(() => plan.value ? plan.value.conflicts.filter(entry => !choices[entry.id]).length : 0)
// 항목은 그대로여도 질문이 바뀌었거나 확인 화면에서 질문에 답했으면 그것은 저장한다
const reviewChanged = computed(() => Boolean(target.value) && (
  pending.reviewDone.length > 0 || Object.keys(pending.reviewAnswers ?? {}).length > 0 ||
  JSON.stringify(target.value.doc.review ?? []) !== JSON.stringify(pending.doc.review ?? [])
))
const nothingChanged = computed(() => plan.value && !plan.value.conflicts.length && !plan.value.counts.added && !plan.value.counts.removed && !plan.value.counts.changed)

// 같은 항목의 여러 칸은 한 줄로 묶는다
function grouped(type) {
  const groups = new Map()
  for (const entry of plan.value?.entries ?? []) {
    if (entry.type !== type) continue
    if (!groups.has(entry.key)) groups.set(entry.key, { key: entry.key, label: entryLabel(entry), fields: [], reason: entry.reason })
    if (entry.field) groups.get(entry.key).fields.push(entry)
  }
  return [...groups.values()]
}
const added = computed(() => grouped('added'))
const changed = computed(() => grouped('changed'))
const removed = computed(() => grouped('removed'))
const kept = computed(() => grouped('kept'))
const keptLine = group => group.reason === 'added-in-app' ? '앱에서 넣은 것' : group.reason === 'removed-in-app' ? '앱에서 지운 것' : group.fields.map(entry => fieldLabel(entry.field)).join(', ')

const CONFLICT_TEXT = {
  'removed-in-file': { ask: '앱에서 고쳤는데, 새 파일에서는 없어졌어요.', ours: '남겨 두기', theirs: '지우기' },
  'removed-in-app': { ask: '앱에서 지웠는데, 새 파일에서는 내용이 바뀌었어요.', ours: '지운 대로 두기', theirs: '새 파일대로 되살리기' }
}

function back() {
  router.back()
}

function cancel() {
  clearDraft()
  router.replace(target.value ? '/trip' : '/')
}

async function apply() {
  if (left.value) {
    document.querySelector('.conflict:not(.answered)')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    showToast(`물어볼 것 ${left.value}개에 먼저 답해 주세요`, 'alert-triangle')
    return
  }
  saving.value = true
  try {
    const { doc } = plan.value.apply({ ...choices })
    const state = mergeState(target.value.state ?? {}, pending.doc.appState, doc)
    state.reviewDone = [...new Set([...(state.reviewDone ?? []), ...pending.reviewDone])]
    state.reviewAnswers = { ...(state.reviewAnswers ?? {}), ...(pending.reviewAnswers ?? {}) }
    state.edited = [...new Set([...(state.edited ?? []), ...pending.edited])]
    await replaceTrip(target.value.id, { doc, base: pending.base, state })
    clearDraft()
    showToast(nothingChanged.value ? '질문에 답한 것을 저장했어요' : '바뀐 것을 반영했어요', 'check')
    router.replace('/')
  } catch {
    showToast('저장하지 못했어요. 기기 저장 공간을 확인하세요', 'alert-triangle')
  } finally {
    saving.value = false
  }
}

async function addSeparately() {
  saving.value = true
  try {
    const { appState, ...doc } = pending.doc
    // 다른 여행으로 넣으므로 파일의 여행 id는 쓰지 않는다
    await addTrip({ doc: appState ? { ...doc, appState: { ...appState, tripId: null } } : doc, base: pending.base, edited: pending.edited, reviewDone: pending.reviewDone, reviewAnswers: pending.reviewAnswers })
    clearDraft()
    showToast('새 여행으로 넣었어요', 'check')
    router.replace('/')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <main v-if="pending" class="page has-actions">
    <div class="top-bar">
      <button type="button" class="icon-button" aria-label="뒤로" @click="back"><Icon name="arrow-left" /></button>
    </div>

    <!-- 비슷한 여행만 있을 때: 같은 여행인지 먼저 묻기 -->
    <template v-if="!target">
      <div class="page-head">
        <h1>이미 있는 여행과 같은 여행인가요?</h1>
        <p>이름이나 날짜가 비슷한 여행이 있어요. 같은 여행이면 바뀐 것만 반영하고, 샀어요·예약했어요 표시, 체크·메모는 그대로 둬요.</p>
      </div>
      <section class="card">
        <div class="choices">
          <button v-for="trip in similar" :key="trip.id" type="button" class="choice" @click="targetId = trip.id">
            <Icon class="mark" name="git-merge" />
            <span class="main"><b>{{ trip.doc.trip.title }}</b><span class="small muted">{{ periodLabel(trip.doc.trip.startDate, trip.doc.trip.endDate) }}</span><span class="small">이 여행에 바뀐 것만 반영</span></span>
          </button>
        </div>
      </section>
      <div class="bottom-actions">
        <div class="inner">
          <button type="button" class="btn large block" :disabled="saving" @click="addSeparately"><Icon name="plus" />다른 여행이에요. 새로 넣기</button>
          <button type="button" class="btn ghost block" @click="cancel">취소</button>
        </div>
      </div>
    </template>

    <template v-else>
      <div class="page-head">
        <span class="eyebrow">{{ target.doc.trip.title }}</span>
        <h1>{{ nothingChanged ? '바뀐 것이 없어요' : '바뀐 것 확인' }}</h1>
        <p v-if="nothingChanged">새 파일이 지금 여행과 같아요. 앱에서 적은 것도 그대로예요.</p>
        <p v-else>반영하기 전에 무엇이 바뀌는지 확인하세요. 샀어요·예약했어요 표시, 체크·예약번호·메모처럼 앱에서 적은 것은 새 파일이 바꾸지 않았으면 그대로 둬요.</p>
      </div>

      <div v-if="!nothingChanged" class="stats tight">
        <div class="stat"><span class="label">새로 생김</span><b>{{ added.length }}</b></div>
        <div class="stat"><span class="label">바뀜</span><b>{{ changed.length }}</b></div>
        <div class="stat"><span class="label">없어짐</span><b>{{ removed.length }}</b></div>
        <div class="stat"><span class="label">물어볼 것</span><b>{{ plan.conflicts.length }}</b></div>
      </div>

      <!-- 둘 다 고친 곳 -->
      <section v-if="plan.conflicts.length" class="card todo">
        <h2 class="section-title"><Icon name="help-circle" />어느 쪽으로 할까요?</h2>
        <p class="small">앱에서도 고치고 새 파일에서도 바뀐 곳이에요. 하나씩 골라 주세요. 남은 것 <b>{{ left }}개</b></p>
        <div v-for="entry in plan.conflicts" :key="entry.id" class="section conflict" :class="{ answered: choices[entry.id] }">
          <h3>{{ entryLabel(entry) }}<template v-if="entry.field"> · {{ fieldLabel(entry.field) }}</template></h3>
          <p v-if="!entry.field" class="small">{{ CONFLICT_TEXT[entry.reason].ask }}</p>
          <div class="choices" role="group" :aria-label="`${entryLabel(entry)} 고르기`">
            <button type="button" class="choice" :aria-pressed="choices[entry.id] === 'ours' ? 'true' : 'false'" @click="choices[entry.id] = 'ours'">
              <Icon class="mark" :name="choices[entry.id] === 'ours' ? 'circle-check' : 'circle'" />
              <span class="main">
                <template v-if="entry.field"><span class="label">앱에서 고친 값</span><b>{{ valueLabel(entry.field, entry.ours) }}</b></template>
                <b v-else>{{ CONFLICT_TEXT[entry.reason].ours }}</b>
              </span>
            </button>
            <button type="button" class="choice" :aria-pressed="choices[entry.id] === 'theirs' ? 'true' : 'false'" @click="choices[entry.id] = 'theirs'">
              <Icon class="mark" :name="choices[entry.id] === 'theirs' ? 'circle-check' : 'circle'" />
              <span class="main">
                <template v-if="entry.field"><span class="label">새 파일의 값</span><b>{{ valueLabel(entry.field, entry.theirs) }}</b></template>
                <b v-else>{{ CONFLICT_TEXT[entry.reason].theirs }}</b>
              </span>
            </button>
          </div>
        </div>
      </section>

      <section v-if="added.length" class="card">
        <h2 class="section-title"><Icon name="plus" />새로 생겨요 {{ added.length }}</h2>
        <ul class="rows" style="list-style:none;margin:0;padding:0">
          <li v-for="group in added" :key="group.key" class="row-item"><span class="main"><b>{{ group.label }}</b></span></li>
        </ul>
      </section>

      <section v-if="changed.length" class="card">
        <h2 class="section-title"><Icon name="pencil" />바뀌어요 {{ changed.length }}</h2>
        <ul class="rows" style="list-style:none;margin:0;padding:0">
          <li v-for="group in changed" :key="group.key" class="row-item">
            <span class="main">
              <b>{{ group.label }}</b>
              <span v-for="entry in group.fields" :key="entry.field" class="small">
                {{ fieldLabel(entry.field) }}: <span class="muted">{{ valueLabel(entry.field, entry.ours) }}</span> → <b>{{ valueLabel(entry.field, entry.theirs) }}</b>
              </span>
            </span>
          </li>
        </ul>
      </section>

      <section v-if="removed.length" class="card">
        <h2 class="section-title"><Icon name="trash" />없어져요 {{ removed.length }}</h2>
        <ul class="rows" style="list-style:none;margin:0;padding:0">
          <li v-for="group in removed" :key="group.key" class="row-item"><span class="main"><b>{{ group.label }}</b></span></li>
        </ul>
      </section>

      <details v-if="kept.length" class="fold">
        <summary><Icon name="check" />앱에서 적은 것 {{ kept.length }}곳은 그대로 둬요<Icon name="chevron-down" class="chev" /></summary>
        <div class="fold-body">
          <ul class="rows" style="list-style:none;margin:0;padding:0">
            <li v-for="group in kept" :key="group.key" class="row-item"><span class="main"><b>{{ group.label }}</b><span class="small muted">{{ keptLine(group) }}</span></span></li>
          </ul>
        </div>
      </details>

      <div class="bottom-actions">
        <div class="inner">
          <button v-if="nothingChanged" type="button" class="btn primary large block" @click="reviewChanged ? apply() : cancel()"><Icon name="check" />확인</button>
          <button v-else type="button" class="btn primary large block" :aria-disabled="left ? 'true' : undefined" :aria-busy="saving" @click="apply">
            <Icon name="git-merge" />{{ left ? `물어볼 것 ${left}개에 답해 주세요` : '바뀐 것 반영하기' }}
          </button>
          <div class="row">
            <button type="button" class="btn ghost" :disabled="saving" @click="addSeparately">새 여행으로 넣기</button>
            <button type="button" class="btn ghost" @click="cancel">취소</button>
          </div>
        </div>
      </div>
    </template>
  </main>
</template>
