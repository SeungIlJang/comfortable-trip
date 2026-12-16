<script setup>
// AI가 정하지 못해서 물어본 것 모아 보기. 가져올 때 넘긴 질문을 여기서 다시 보고 닫는다.
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import CandidatePicker from '../components/CandidatePicker.vue'
import { currentTrip, setQuestionDone, setQuestionAnswer } from '../store/trips.js'
import { questionList } from '../trip/questions.js'
import { dateLabel } from '../utils/format.js'

const router = useRouter()
const record = computed(() => currentTrip.value)
const all = computed(() => (record.value ? questionList(record.value.doc, record.value.state) : []))
const open = computed(() => all.value.filter(question => question.open))
const closed = computed(() => all.value.filter(question => !question.open))
const about = question => [question.title, question.date ? dateLabel(question.date) : null].filter(Boolean).join(' · ')
const hasScreen = question => question.to !== '/questions'

function back() {
  if (window.history.state?.back) router.back()
  else router.push('/')
}
const mark = (question, done) => setQuestionDone(record.value.id, question.key, done)
const choices = question => question.options.map(name => ({ name, note: null }))
const answer = (question, value) => setQuestionAnswer(record.value.id, question.key, value)
</script>

<template>
  <main class="page">
    <div class="top-bar">
      <button type="button" class="icon-button" aria-label="뒤로" @click="back"><Icon name="arrow-left" /></button>
    </div>
    <header class="page-head">
      <h1>AI가 정하지 못한 것</h1>
      <p>계획을 옮기면서 확실하지 않아 물어본 것이에요. 하나를 고르거나, 정했으면 해결했다고 표시해 주세요.</p>
    </header>

    <div v-if="!all.length" class="notice info"><Icon name="circle-check" class="icon" /><div class="body">물어본 것이 없어요.</div></div>
    <div v-else-if="!open.length" class="notice done"><Icon name="circle-check" class="icon" /><div class="body">모두 해결했어요.</div></div>

    <section v-for="question in open" :key="question.key + question.question" class="card todo">
      <p><b>{{ question.question }}</b></p>
      <p v-if="about(question)" class="small muted">대상: {{ about(question) }}</p>
      <CandidatePicker v-if="question.options.length" :candidates="choices(question)" :current="question.answer" later typed-hint="다른 답이면 직접 적기" @choose="answer(question, $event)" />
      <div v-else class="btn-row">
        <RouterLink v-if="hasScreen(question)" class="btn" :to="question.to"><Icon :name="question.pick ? 'help-circle' : 'chevron-right'" />{{ question.pick ? '고르러 가기' : '항목 보기' }}</RouterLink>
        <button v-if="!question.pick" type="button" class="btn primary" @click="mark(question, true)"><Icon name="check" />해결했어요</button>
      </div>
    </section>

    <section v-if="closed.length" class="section">
      <h2 class="section-title"><Icon name="circle-check" />해결한 것 {{ closed.length }}개</h2>
      <div v-for="question in closed" :key="question.key + question.question" class="card done">
        <p>{{ question.question }}</p>
        <p v-if="about(question)" class="small muted">대상: {{ about(question) }}</p>
        <CandidatePicker v-if="question.answer" :candidates="choices(question)" :current="question.answer" later typed-hint="다른 답이면 직접 적기" @choose="answer(question, $event)" />
        <button v-else-if="question.marked" type="button" class="btn block" @click="mark(question, false)"><Icon name="circle-dashed" />다시 열기</button>
        <RouterLink v-else class="btn block" :to="question.to"><Icon name="pencil" />고른 것 바꾸기</RouterLink>
      </div>
    </section>
  </main>
</template>
