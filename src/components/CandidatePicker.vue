<script setup>
// 아직 정하지 않은 것: 후보 중 하나를 누르거나 직접 적어서 정한다. 정한 뒤에도 바꿀 수 있다.
import { ref, computed, useId } from 'vue'
import Icon from './Icon.vue'

const props = defineProps({
  candidates: { type: Array, default: () => [] },
  current: { type: String, default: null }, // 지금 정한 값(없으면 null)
  what: { type: String, default: '어디로' }, // "어디로 할지 정해 주세요"
  // AI 질문에 답할 때: 설명 글 대신 맨 아래에 "나중에 정하기"를 선택지로 둔다
  later: { type: Boolean, default: false },
  typedHint: { type: String, default: '다른 곳이면 직접 적기' }
})
const emit = defineEmits(['choose'])

const inputId = useId()
const editing = ref(false)
const typed = ref('')
const open = computed(() => !props.current || editing.value)
const isCandidate = computed(() => props.candidates.some(candidate => candidate.name === props.current))

function choose(name) {
  editing.value = false
  typed.value = ''
  emit('choose', name)
}

function submitTyped() {
  if (typed.value.trim()) choose(typed.value.trim())
}
</script>

<template>
  <div class="section">
    <div v-if="!open" class="row-with-action">
      <div class="main" style="flex:1">
        <span class="status done"><Icon name="circle-check" :size="18" />정했어요</span>
        <b style="display:block;margin-top:4px">{{ current }}</b>
      </div>
      <button type="button" class="btn compact" @click="editing = true"><Icon name="pencil" :size="20" />바꾸기</button>
    </div>
    <template v-else>
      <p v-if="!current && !later" class="muted small">{{ what }} 할지 아직 정하지 않았어요. 하나를 누르면 정한 것으로 바뀌어요.</p>
      <div v-if="candidates.length || later" class="choices" role="group" aria-label="후보">
        <button
          v-for="candidate in candidates"
          :key="candidate.name"
          type="button"
          class="choice"
          :aria-pressed="current === candidate.name ? 'true' : 'false'"
          @click="choose(candidate.name)"
        >
          <Icon class="mark" :name="current === candidate.name ? 'circle-check' : 'circle'" />
          <span class="main">
            <b>{{ candidate.name }}</b>
            <span v-if="candidate.note" class="small muted">{{ candidate.note }}</span>
          </span>
        </button>
        <button v-if="later" type="button" class="choice" :aria-pressed="current ? 'false' : 'true'" @click="choose(null)">
          <Icon class="mark" :name="current ? 'circle' : 'clock'" />
          <span class="main">
            <b>나중에 정하기</b>
            <span class="small muted">홈의 '정해야 할 것'에 남아요</span>
          </span>
        </button>
      </div>
      <form class="inline-form" @submit.prevent="submitTyped">
        <label class="sr-only" :for="inputId">직접 적기</label>
        <input :id="inputId" v-model="typed" class="input" type="text" maxlength="80" :placeholder="candidates.length ? typedHint : '정한 곳 적기'">
        <button type="submit" class="btn" :disabled="!typed.trim()">정하기</button>
      </form>
      <div v-if="current" class="row-with-action">
        <button type="button" class="btn ghost" @click="editing = false">그대로 두기</button>
        <button v-if="!later" type="button" class="btn ghost" @click="choose(null)">아직 안 정함으로</button>
      </div>
      <p v-if="current && !isCandidate" class="small muted">지금 정한 곳: {{ current }}</p>
    </template>
  </div>
</template>
