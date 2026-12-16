<script setup>
// 이 항목에 대해 AI가 물어본 것. 후보를 고르면 저절로 닫히고, 후보가 없으면 "해결했어요"로 닫는다.
import { computed } from 'vue'
import Icon from './Icon.vue'
import { currentTrip, setQuestionDone } from '../store/trips.js'
import { openQuestions } from '../trip/questions.js'
import { showToast } from '../store/toast.js'

const props = defineProps({ refId: { type: String, required: true } })
const questions = computed(() => openQuestions(currentTrip.value.doc, currentTrip.value.state?.reviewDone ?? []).filter(question => question.ref === props.refId))

async function resolve(question) {
  const tripId = currentTrip.value.id
  await setQuestionDone(tripId, question.key, true)
  showToast('해결한 것으로 표시했어요', 'check', { label: '되돌리기', run: () => setQuestionDone(tripId, question.key, false) })
}
</script>

<template>
  <section v-for="question in questions" :key="question.question" class="card todo question-note">
    <h2 class="section-title"><Icon name="help-circle" />AI가 정하지 못한 것</h2>
    <p><b>{{ question.question }}</b></p>
    <p v-if="question.pick" class="small muted">아래에서 하나를 고르면 해결돼요.</p>
    <button v-else type="button" class="btn block" @click="resolve(question)"><Icon name="check" />해결했어요</button>
  </section>
</template>
