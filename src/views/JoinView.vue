<script setup>
// 초대 코드로 참여: 초대 링크(…/join/코드)로 들어오거나 코드를 직접 넣는다.
// 받은 여행은 파일을 가져올 때와 같은 검사를 거쳐 글자로만 다룬다.
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import { syncAvailable, joinTrip, syncErrorText } from '../sync/index.js'
import { normalizeCode, prettyCode } from '../sync/code.js'
import { showToast } from '../store/toast.js'

const route = useRoute()
const router = useRouter()
const linked = normalizeCode(route.params.code)
const input = ref(linked ? prettyCode(linked) : '')
const busy = ref(false)
const failure = ref('')

function back() {
  if (window.history.state?.back) router.back()
  else router.push('/')
}

async function join() {
  failure.value = ''
  if (!normalizeCode(input.value)) {
    failure.value = '초대 코드는 16글자예요. 받은 코드를 그대로 넣어 주세요.'
    return
  }
  busy.value = true
  try {
    const { record, already } = await joinTrip(input.value)
    showToast(already ? `${record.doc.trip.title}: 이미 같이 쓰고 있어요` : `${record.doc.trip.title}: 같이 쓰기 시작했어요`)
    router.replace('/')
  } catch (error) {
    failure.value = syncErrorText(error)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="page no-tabs">
    <div class="top-bar">
      <button type="button" class="icon-button" aria-label="뒤로" @click="back"><Icon name="arrow-left" /></button>
    </div>
    <header class="page-head">
      <h1>초대 코드로 참여</h1>
      <p>초대한 사람의 여행을 받아 같은 일정을 같이 봐요. 누가 고치면 모두에게 반영돼요.</p>
    </header>

    <div v-if="!syncAvailable" class="notice warn">
      <Icon name="cloud-off" class="icon" />
      <div class="body">같이 쓰기 서버가 아직 준비되지 않았어요.</div>
    </div>

    <form v-else class="card" @submit.prevent="join">
      <label class="field">
        <span class="label">초대 코드 (16글자)</span>
        <input v-model="input" class="input" type="text" inputmode="text" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="ABCD-EFGH-JKLM-NPQR" maxlength="80">
      </label>
      <button type="submit" class="btn primary large block" :disabled="busy"><Icon name="users" />{{ busy ? '받는 중…' : '여행 받기' }}</button>
      <p v-if="failure" class="notice danger small" role="alert">{{ failure }}</p>
      <p class="small muted">받은 여행은 이 휴대폰에 저장돼서 인터넷이 없어도 볼 수 있어요. 준비물 체크와 알림 설정은 각자 따로예요.</p>
    </form>
  </main>
</template>
