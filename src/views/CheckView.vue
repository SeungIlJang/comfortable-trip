<script setup>
// 가져오기 결과 확인 화면.
// 가져올 수 없으면: 이유와 다음 행동(프롬프트 복사, 다시 가져오기)
// 가져올 수 있으면: 읽은 내용 요약, 앱이 고친 것·확인할 것, review 질문과 비어 있는 중요한 값(그 자리에서 채움), 원문 대조
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import BackButton from '../components/BackButton.vue'
import CandidatePicker from '../components/CandidatePicker.vue'
import { questionKey } from '../trip/questions.js'
import { draft, clearDraft } from '../store/draft.js'
import { addTrip, tripStore } from '../store/trips.js'
import { findMatches } from '../import/merge.js'
import { showToast } from '../store/toast.js'
import {
  CONVERSION_PROMPT, CLEANED_LABELS, fatalMessage, issueMessage, issueOutcome, summarizeMissing,
  summarize, findGaps, findRef, getField, setField
} from '../import/index.js'
import { copyText } from '../utils/clipboard.js'
import { josa } from '../import/messages.js'
import { dateLabel, periodLabel, BOOKING_TYPE_ICONS } from '../utils/format.js'
import { buyWords } from '../trip/labels.js'

const router = useRouter()
const result = draft.result
if (!result) router.replace('/import')

const fatal = result?.fatal ?? null
const fatalInfo = fatal ? fatalMessage(fatal) : null
// ok: 가져올 수 있는 결과가 있다 (없으면 위에서 가져오기 화면으로 돌려보낸다)
const ok = Boolean(result && !fatal)
const doc = reactive(ok ? JSON.parse(JSON.stringify(result.doc)) : {})
const raw = result?.raw
const issues = result?.issues ?? []
const problems = issues.filter(issue => issue.level === 'error' || issue.level === 'warning')
const fixedCount = problems.filter(issue => issue.level === 'error').length
const checkCount = problems.filter(issue => issue.level === 'warning').length
const missing = summarizeMissing(issues)
const cleanedLabels = (result?.cleaned ?? []).map(key => CLEANED_LABELS[key]).filter(Boolean)
const cleaned = cleanedLabels.length ? josa(cleanedLabels.join(', '), '을', '를') : ''
const originLabel = draft.origin === 'example' ? '예시 여행' : draft.origin === 'file' ? draft.name : draft.origin === 'share' ? '공유받은 글' : '붙여 넣은 글'

const summary = computed(() => (ok ? summarize(doc) : null))
const edited = ref(new Set())
const reviewDone = ref(new Set())
const saving = ref(false)

// 비어 있는 중요한 값: 처음 읽었을 때의 목록을 고정해 두고, 채워도 목록에서 사라지지 않게 한다
const gaps = ok ? findGaps(doc) : []
const targetOf = gap => (gap.ref === 'trip' ? doc.trip : findRef(doc, gap.ref)?.entry)
const valueOf = gap => getField(targetOf(gap), gap.field)
function update(gap, value) {
  const target = targetOf(gap)
  if (!target) return
  setField(target, gap.field, value === '' ? null : value)
  edited.value.add(`${gap.ref}.${gap.field.join('.')}`)
}

// review 질문마다: 가리키는 항목, 원문, 그 항목의 빈 값.
// pick: 후보가 있는 예약·일정이라 여기서 고르면 답이 되는 질문. 질문에 선택지(options)가 있으면 그중에서 고른다.
// 둘 다 없으면 "해결했어요 / 나중에 정하기"로 답한다
const questions = !ok ? [] : doc.review.map((entry, index) => {
  const target = entry.ref ? findRef(doc, entry.ref) : null
  const pick = (target?.kind === 'booking' && (target.entry.decided === false || target.entry.candidates.length > 0)) || (target?.kind === 'item' && target.entry.candidates.length > 0)
  return { key: `${index}`, doneKey: questionKey(entry), ref: entry.ref, question: entry.question, target, pick, options: pick ? [] : entry.options.map(name => ({ name, note: null })), gaps: gaps.filter(gap => gap.ref === entry.ref) }
})
const pickedOf = question => (question.target.kind === 'booking' ? (question.target.entry.decided ? question.target.entry.provider : null) : question.target.entry.place)
function pick(question, name) {
  const entry = question.target.entry
  const value = name?.trim() || null
  if (question.target.kind === 'booking') {
    entry.provider = value
    entry.decided = Boolean(value)
    edited.value.add(`${question.ref}.provider`).add(`${question.ref}.decided`)
  } else {
    entry.place = value
    edited.value.add(`${question.ref}.place`)
  }
}
const answers = reactive({})
const answer = (question, value) => { if (value?.trim()) answers[question.key] = value.trim(); else delete answers[question.key] }
const answered = question => (question.pick ? Boolean(pickedOf(question)) : question.options.length ? Boolean(answers[question.key]) : reviewDone.value.has(question.key))
const answeredCount = computed(() => questions.filter(answered).length)
const askedRefs = new Set(doc.review?.map(entry => entry.ref) ?? [])
const otherGaps = gaps.filter(gap => !askedRefs.has(gap.ref))
const gapGroups = computed(() => {
  const groups = new Map()
  for (const gap of otherGaps) {
    if (!groups.has(gap.ref)) groups.set(gap.ref, { ref: gap.ref, title: gap.ref === 'trip' ? '여행 기간' : gap.title, gaps: [] })
    groups.get(gap.ref).gaps.push(gap)
  }
  return [...groups.values()]
})
// 샀다고 표시한 예약에는 구매 기한을 묻지 않는다
const shown = gap => !(gap.field.join('.') === 'purchase.deadline' && ['done', 'onsite'].includes(targetOf(gap)?.purchase?.status))
const filledCount = computed(() => gaps.filter(gap => valueOf(gap) !== null && valueOf(gap) !== 'unknown').length)
function setReview(question, done) {
  if (done) reviewDone.value.add(question.key)
  else reviewDone.value.delete(question.key)
}

const statusOptions = gap => [
  { value: 'done', label: buyWords(gap.bookingType).done, icon: 'circle-check' },
  { value: 'todo', label: '아직', icon: 'circle-dashed' },
  { value: 'onsite', label: buyWords(gap.bookingType).onsite, icon: 'walk' },
  { value: 'unknown', label: '모름', icon: 'question-mark' }
]

// 원문 대조: 원문 구절이 있는 예약과 일정
const sourceBookings = computed(() => (ok ? doc.bookings.filter(b => b.source) : []))
const sourceDays = computed(() => (!ok ? [] : doc.days.map(day => ({ day, items: day.items.filter(item => item.source) })).filter(entry => entry.items.length)))

async function copy(text, done) {
  const copied = await copyText(text)
  showToast(copied ? done : '복사하지 못했어요. 다시 눌러 보세요', copied ? 'check' : 'alert-triangle')
}

async function save() {
  if (!doc.trip.startDate || !doc.trip.endDate) {
    showToast('여행 시작일과 종료일을 먼저 적어 주세요', 'alert-triangle')
    document.getElementById('gaps')?.scrollIntoView({ behavior: 'smooth' })
    return
  }
  saving.value = true
  try {
    // 고르는 질문은 고른 값이 답이라 따로 적지 않는다
    const refs = questions.filter(question => !question.pick && reviewDone.value.has(question.key)).map(question => question.doneKey)
    const reviewAnswers = Object.fromEntries(questions.filter(question => answers[question.key]).map(question => [question.doneKey, answers[question.key]]))
    // 이미 있는 여행을 다시 가져온 것이면 합치기 화면에서 바뀐 것을 보여 주고 묻는다
    const target = tripStore.trips.find(trip => trip.id === draft.target) ?? null
    const matches = target ? { exact: target, similar: [] } : findMatches(tripStore.trips, doc)
    if (matches.exact || matches.similar.length) {
      draft.pending = { doc: JSON.parse(JSON.stringify(doc)), base: result.doc, edited: [...edited.value], reviewDone: refs, reviewAnswers, exactId: matches.exact?.id ?? null, similarIds: matches.similar.map(trip => trip.id) }
      router.push('/import/merge')
      return
    }
    await addTrip({ doc: JSON.parse(JSON.stringify(doc)), base: result.doc, edited: [...edited.value], reviewDone: refs, reviewAnswers })
    clearDraft()
    showToast('여행을 가져왔어요')
    router.replace('/')
  } catch {
    showToast('저장하지 못했어요. 기기 저장 공간을 확인하세요', 'alert-triangle')
  } finally {
    saving.value = false
  }
}

function again() {
  clearDraft()
  router.replace('/import')
}
</script>

<template>
  <!-- 가져올 수 없음 -->
  <main v-if="result && fatal" class="page has-actions">
    <div class="top-bar"><BackButton to="/import" /></div>
    <div class="page-head">
      <span class="eyebrow">{{ originLabel }}</span>
      <h1>가져오지 못했어요</h1>
    </div>
    <div class="notice danger" role="alert">
      <Icon name="alert-triangle" class="icon" :size="28" />
      <div class="body">
        <b>{{ fatalInfo.title }}</b>
        <span>{{ fatalInfo.detail }}</span>
      </div>
    </div>

    <section v-if="fatalInfo.action === 'repair' || fatalInfo.action === 'update'" class="card">
      <h2>AI에게 고쳐 달라고 하세요</h2>
      <ol class="steps-guide">
        <li><span>아래 <b>수정 요청 문구</b>를 복사해요.</span></li>
        <li><span>여행 계획을 만든 AI 대화에 붙여 넣어요.</span></li>
        <li><span>AI가 다시 준 답을 이 앱으로 가져와요.</span></li>
      </ol>
      <details class="fold">
        <summary>수정 요청 문구 보기<Icon name="chevron-down" class="chev" /></summary>
        <div class="fold-body"><p class="small" style="white-space:pre-wrap">{{ result.repairPrompt }}</p></div>
      </details>
    </section>
    <section v-else-if="fatalInfo.action === 'convert'" class="card">
      <h2>먼저 AI로 변환하세요</h2>
      <ol class="steps-guide">
        <li><span>아래 <b>변환 프롬프트</b>를 복사해요.</span></li>
        <li><span>여행 계획을 만든 AI 대화에 붙여 넣어요. 계획 문서를 첨부해도 돼요.</span></li>
        <li><span>AI가 준 파일이나 답을 이 앱으로 가져와요.</span></li>
      </ol>
    </section>

    <div class="bottom-actions">
      <div class="inner">
        <button v-if="fatalInfo.action === 'convert'" type="button" class="btn primary large block" @click="copy(CONVERSION_PROMPT, '변환 프롬프트를 복사했어요')"><Icon name="copy" />변환 프롬프트 복사</button>
        <button v-else-if="result.repairPrompt" type="button" class="btn primary large block" @click="copy(result.repairPrompt, '수정 요청 문구를 복사했어요')"><Icon name="copy" />수정 요청 문구 복사</button>
        <button type="button" class="btn block" @click="again"><Icon name="refresh" />다시 가져오기</button>
      </div>
    </div>
  </main>

  <!-- 가져올 수 있음: 확인 -->
  <main v-else-if="ok" class="page has-actions">
    <div class="top-bar"><BackButton to="/import" /></div>
    <div class="page-head">
      <span class="eyebrow">{{ originLabel }}</span>
      <h1>읽은 내용을 확인하세요</h1>
      <p>맞게 읽혔는지 보고, 비어 있는 값은 여기서 채울 수 있어요.</p>
    </div>

    <!-- 무엇을 읽었는지 -->
    <section class="card" aria-labelledby="summary-title">
      <h2 id="summary-title">{{ doc.trip.title || '제목 없는 여행' }}</h2>
      <p class="muted"><Icon name="calendar" :size="18" /> {{ periodLabel(summary.startDate, summary.endDate) }}</p>
      <p v-if="summary.destinations.length" class="muted"><Icon name="map-pin" :size="18" /> {{ summary.destinations.join(' → ') }}</p>
      <div class="stats">
        <div class="stat"><span class="label">예약·티켓</span><b>{{ summary.bookings }}건</b><span class="small muted">안 한 것 {{ summary.bookingsTodo }}건<template v-if="summary.undecided"> · 미정 {{ summary.undecided }}건</template></span></div>
        <div class="stat"><span class="label">일정</span><b>{{ summary.days }}일</b><span class="small muted">일정 {{ summary.items }}개</span></div>
        <div class="stat"><span class="label">가이드</span><b>{{ summary.guides }}개</b><span class="small muted">{{ summary.steps }}단계</span></div>
        <div class="stat"><span class="label">체크리스트</span><b>{{ summary.checklist }}개</b><span class="small muted">완료 {{ summary.checklistDone }}개</span></div>
      </div>
      <p v-if="cleaned.length" class="small muted"><Icon name="sparkles" :size="18" /> AI가 덧붙인 {{ cleaned }} 걸러내고 읽었어요.</p>
    </section>

    <!-- 앱이 고친 것, 확인할 것 -->
    <section v-if="problems.length" class="section" aria-labelledby="problems-title">
      <div class="notice warn">
        <Icon name="alert-triangle" class="icon" />
        <div class="body">
          <b id="problems-title">형식과 다른 곳이 {{ problems.length }}곳 있어요</b>
          <span class="small">고친 값 {{ fixedCount }}곳 · 확인할 것 {{ checkCount }}곳. 이대로 가져와도 되고, 수정 요청 문구를 AI에게 보내 고친 파일을 다시 받아도 돼요.</span>
        </div>
      </div>
      <div class="card">
        <div class="rows">
          <div v-for="(issue, index) in problems" :key="index" class="row-item">
            <span :class="['status', issue.level === 'error' ? 'todo' : 'info']">
              <Icon :name="issue.level === 'error' ? 'pencil' : 'eye'" :size="16" />{{ issue.level === 'error' ? '고친 값' : '확인' }}
            </span>
            <div class="main">
              <span>{{ issueMessage(issue, raw) }}</span>
              <span class="small muted">→ {{ issueOutcome(issue) }}</span>
            </div>
          </div>
        </div>
        <button type="button" class="btn block" @click="copy(result.repairPrompt, '수정 요청 문구를 복사했어요')"><Icon name="copy" />AI에게 보낼 수정 요청 문구 복사</button>
      </div>
    </section>
    <div v-else class="notice done">
      <Icon name="circle-check" class="icon" />
      <div class="body"><b>형식에 맞게 들어왔어요</b><span class="small">틀린 값이 없어요.</span></div>
    </div>

    <details v-if="missing.length" class="fold">
      <summary><Icon name="info-circle" />빠진 칸을 빈 값으로 채웠어요<Icon name="chevron-down" class="chev" /></summary>
      <div class="fold-body">
        <p class="small muted">이전 형식으로 변환했거나 AI가 빼먹은 칸이에요. 없어도 되는 값이라 그대로 가져와도 돼요.</p>
        <p class="small">{{ missing.map(entry => `${entry.label} ${entry.count}곳`).join(' · ') }}</p>
      </div>
    </details>

    <!-- review 질문 -->
    <section v-if="questions.length" class="section" aria-labelledby="review-title">
      <h2 id="review-title" class="section-title"><Icon name="help-circle" />AI가 정하지 못한 것 ({{ answeredCount }} / {{ questions.length }})</h2>
      <p class="small muted">계획을 옮기면서 확실하지 않아 물어본 것이에요. 지금 정해도 되고, 가져온 뒤에 정해도 돼요.</p>
      <div v-for="question in questions" :key="question.key" :class="['card', answered(question) ? 'done' : '']">
        <p><b>{{ question.question }}</b></p>
        <p v-if="question.target" class="small muted">대상: {{ question.target.title }}</p>
        <p v-if="question.target?.source" class="source"><Icon name="quote" :size="18" /><span>원문: {{ question.target.source }}</span></p>
        <template v-for="gap in question.gaps" :key="gap.field.join('.')"><div v-if="shown(gap)" class="field">
          <span class="label">{{ gap.label }}</span>
          <input v-if="gap.kind === 'date'" class="input" type="date" :value="valueOf(gap) ?? ''" @change="update(gap, $event.target.value)">
          <input v-else-if="gap.kind === 'time'" class="input" type="time" :value="valueOf(gap) ?? ''" @change="update(gap, $event.target.value)">
          <div v-else class="segmented four" role="group" :aria-label="gap.label">
            <button v-for="option in statusOptions(gap)" :key="option.value" type="button" :aria-pressed="valueOf(gap) === option.value" @click="update(gap, option.value)"><Icon :name="option.icon" :size="18" />{{ option.label }}</button>
          </div>
        </div></template>
        <CandidatePicker v-if="question.pick" :candidates="question.target.entry.candidates" :current="pickedOf(question)" later @choose="pick(question, $event)" />
        <CandidatePicker v-else-if="question.options.length" :candidates="question.options" :current="answers[question.key] ?? null" later typed-hint="다른 답이면 직접 적기" @choose="answer(question, $event)" />
        <div v-else class="segmented" role="group" aria-label="이 질문">
          <button type="button" :aria-pressed="reviewDone.has(question.key)" @click="setReview(question, true)"><Icon name="circle-check" :size="18" />해결했어요</button>
          <button type="button" :aria-pressed="!reviewDone.has(question.key)" @click="setReview(question, false)"><Icon name="clock" :size="18" />나중에 정하기</button>
        </div>
      </div>
      <p class="small muted">남겨 둔 질문은 가져온 뒤 홈의 '정해야 할 것'에 나와요.</p>
    </section>

    <!-- 질문에 없는 빈 값 -->
    <section v-if="gapGroups.length" id="gaps" class="section" aria-labelledby="gaps-title">
      <h2 id="gaps-title" class="section-title"><Icon name="calendar-event" />비어 있는 중요한 값 ({{ filledCount }} / {{ gaps.length }} 채움)</h2>
      <p class="small muted">날짜, 시각, 기한이 있어야 알림과 D-day가 맞게 나와요. 모르면 비워 둬도 돼요.</p>
      <div v-for="group in gapGroups" :key="group.ref" class="card">
        <h3>{{ group.title }}</h3>
        <template v-for="gap in group.gaps" :key="gap.field.join('.')"><div v-if="shown(gap)" class="field">
          <span class="label">{{ gap.label }}</span>
          <input v-if="gap.kind === 'date'" class="input" type="date" :value="valueOf(gap) ?? ''" @change="update(gap, $event.target.value)">
          <input v-else-if="gap.kind === 'time'" class="input" type="time" :value="valueOf(gap) ?? ''" @change="update(gap, $event.target.value)">
          <div v-else class="segmented four" role="group" :aria-label="gap.label">
            <button v-for="option in statusOptions(gap)" :key="option.value" type="button" :aria-pressed="valueOf(gap) === option.value" @click="update(gap, option.value)"><Icon :name="option.icon" :size="18" />{{ option.label }}</button>
          </div>
        </div></template>
      </div>
    </section>

    <!-- 원문 대조 -->
    <section v-if="sourceBookings.length || sourceDays.length" class="section" aria-labelledby="source-title">
      <h2 id="source-title" class="section-title"><Icon name="quote" />원문과 맞게 읽혔나요?</h2>
      <details v-if="sourceBookings.length" class="fold">
        <summary><Icon name="ticket" />예약·티켓 {{ sourceBookings.length }}건<Icon name="chevron-down" class="chev" /></summary>
        <div class="fold-body rows">
          <div v-for="booking in sourceBookings" :key="booking.id" class="row-item">
            <Icon :name="BOOKING_TYPE_ICONS[booking.type]" />
            <div class="main">
              <b>{{ booking.title }}</b>
              <span class="source"><span>{{ booking.source }}</span></span>
            </div>
          </div>
        </div>
      </details>
      <details v-for="entry in sourceDays" :key="entry.day.date" class="fold">
        <summary><Icon name="calendar" />{{ dateLabel(entry.day.date) }} {{ entry.day.title }}<Icon name="chevron-down" class="chev" /></summary>
        <div class="fold-body rows">
          <div v-for="item in entry.items" :key="item.id" class="row-item">
            <span class="label" style="min-width:3.2em">{{ item.time ?? '미정' }}</span>
            <div class="main">
              <b>{{ item.title }}</b>
              <span class="source"><span>{{ item.source }}</span></span>
            </div>
          </div>
        </div>
      </details>
    </section>

    <div class="bottom-actions">
      <div class="inner">
        <button type="button" class="btn primary large block" :aria-busy="saving" @click="save"><Icon name="download" />이대로 가져오기</button>
        <button type="button" class="btn ghost block" @click="again">취소하고 다시 고르기</button>
      </div>
    </div>
  </main>
</template>
