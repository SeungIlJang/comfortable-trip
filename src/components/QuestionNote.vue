<script setup>
// 이 항목에 대해 AI가 물어본 것. 항목의 후보를 고르면 저절로 닫힌다.
// 질문에 선택지가 있으면 여기서 고르고(고른 답은 계속 보인다), 없으면 "해결했어요"로 닫는다.
import { computed } from 'vue'
import Icon from './Icon.vue'
import CandidatePicker from './CandidatePicker.vue'
import { currentTrip, setQuestionDone, setQuestionAnswer } from '../store/trips.js'
import { questionList } from '../trip/questions.js'
import { showToast } from '../store/toast.js'

const props = defineProps({ refId: { type: String, required: true } })
const questions = computed(() => !currentTrip.value ? [] : questionList(currentTrip.value.doc, currentTrip.value.state).filter(question => question.ref === props.refId && (question.open || question.answer)))
const choices = question => question.options.map(name => ({ name, note: null }))
const answer = (question, value) => setQuestionAnswer(currentTrip.value.id, question.key, value)

async function resolve(question) {
  const tripId = currentTrip.value.id
  await setQuestionDone(tripId, question.key, true)
  showToast('해결한 것으로 표시했어요', 'check', { label: '되돌리기', run: () => setQuestionDone(tripId, question.key, false) })
}
</script>

<template>
  <section v-for="question in questions" :key="question.question" :class="['card', 'question-note', question.open ? 'todo' : '']">
    <h2 class="section-title"><Icon name="help-circle" />AI가 정하지 못한 것</h2>
    <p><b>{{ question.question }}</b></p>
    <p v-if="question.pick" class="small muted">아래에서 하나를 고르면 해결돼요.</p>
    <CandidatePicker v-else-if="question.options.length || question.answer" :candidates="choices(question)" :current="question.answer" later typed-hint="다른 답이면 직접 적기" @choose="answer(question, $event)" />
    <button v-else type="button" class="btn block" @click="resolve(question)"><Icon name="check" />해결했어요</button>
  </section>
</template>
