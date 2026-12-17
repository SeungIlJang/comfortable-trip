<script setup>
// 체크리스트: 묶음별. 안 한 것이 위, 한 것은 아래로 내려가 흐리게. 한 번 눌러 체크하고, 잘못 누르면 되돌리기.
// ?show=left 로 열면(준비물 알림, 홈의 "남은 준비") 남은 것만 보여 준다.
import { computed, ref, onMounted, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import BackButton from '../components/BackButton.vue'
import { currentTrip, setCheckDone, addCheck, removeCheck, restoreCheck } from '../store/trips.js'
import { groupedChecklist, progress, isEssential, PACKING } from '../trip/checklist.js'
import { CHECK_GROUPS } from '../import/validate.js'
import { dateLabel } from '../utils/format.js'
import { showToast } from '../store/toast.js'

const route = useRoute()
const router = useRouter()
const record = computed(() => currentTrip.value)
const doc = computed(() => record.value.doc)
const groups = computed(() => groupedChecklist(doc.value.checklist))
const total = computed(() => progress(doc.value.checklist))
const percent = computed(() => total.value.total ? Math.round((total.value.done / total.value.total) * 100) : 0)
const onlyLeft = computed(() => route.query.show === 'left')
const editing = ref(false)

const newGroup = ref(PACKING)
const newTitle = ref('')

const DONE_WORD = { 준비물: '챙겼어요', '출발 전 할 일': '했어요', '예약·구매': '했어요', '현지에서 할 일': '했어요' }

async function toggle(item) {
  if (editing.value) return
  const tripId = record.value.id
  const done = !item.done
  await setCheckDone(tripId, item.id, done)
  showToast(done ? `${item.title}: ${DONE_WORD[item.group] ?? '했어요'}` : `${item.title}: 다시 할 일로`, done ? 'circle-check' : 'arrow-back-up', {
    label: '되돌리기',
    run: () => setCheckDone(tripId, item.id, !done)
  })
}

async function remove(item) {
  const tripId = record.value.id
  const removed = await removeCheck(tripId, item.id)
  showToast(`${item.title}: 지웠어요`, 'trash', { label: '되돌리기', run: () => restoreCheck(tripId, removed) })
}

async function add() {
  const title = newTitle.value.trim()
  if (!title) return
  await addCheck(record.value.id, { group: newGroup.value, title })
  newTitle.value = ''
  showToast(`${newGroup.value}에 넣었어요`)
}

function showAll() {
  router.replace({ path: '/checklist' })
}

onMounted(async () => {
  if (!onlyLeft.value) return
  await nextTick()
  document.getElementById('group-준비물')?.scrollIntoView({ block: 'start' })
})
</script>

<template>
  <main class="page">
    <div class="top-bar">
      <BackButton />
      <h1 style="flex:1">체크리스트</h1>
      <button type="button" class="btn compact" :aria-pressed="editing ? 'true' : 'false'" @click="editing = !editing">
        <Icon :name="editing ? 'check' : 'pencil'" :size="20" />{{ editing ? '편집 끝' : '편집' }}
      </button>
    </div>

    <section class="card quiet">
      <div class="row-with-action">
        <b style="flex:1">{{ total.total }}개 중 {{ total.done }}개 했어요</b>
        <span class="muted">{{ percent }}%</span>
      </div>
      <div class="meter" aria-hidden="true"><span :style="{ width: `${percent}%` }" /></div>
    </section>

    <div v-if="onlyLeft" class="notice info">
      <Icon name="eye" class="icon" />
      <div class="body">
        <span>남은 것만 보고 있어요.</span>
        <button type="button" class="btn compact" style="align-self:flex-start" @click="showAll">모두 보기</button>
      </div>
    </div>

    <p v-if="editing" class="small muted">연필을 누르면 고치고, 휴지통을 누르면 지워요. 지운 뒤에도 잠깐 되돌릴 수 있어요.</p>

    <section v-for="group in groups" :id="`group-${group.group}`" :key="group.group" class="card">
      <div class="row-with-action">
        <h2 style="flex:1">{{ group.group }}</h2>
        <span class="muted">{{ group.done.length }} / {{ group.total }}</span>
      </div>
      <p v-if="!group.left.length" class="small"><span class="status done"><Icon name="circle-check" :size="18" />모두 했어요</span></p>
      <ul class="tap-list">
        <li v-for="item in group.left" :key="item.id" class="row-with-action">
          <button type="button" class="tap-row check-row" aria-pressed="false" @click="toggle(item)">
            <Icon class="box" name="square" :size="28" />
            <span class="main">
              <b class="title">{{ item.title }}</b>
              <span v-if="group.group === PACKING && isEssential(item.title)" class="small" style="color:var(--danger);font-weight:700">없으면 출발할 수 없어요</span>
              <span v-if="item.note" class="small muted">{{ item.note }}</span>
              <span v-if="item.due" class="small muted">{{ dateLabel(item.due) }}까지</span>
            </span>
          </button>
          <RouterLink v-if="editing" class="icon-button" :to="`/edit/check/${item.id}`" :aria-label="`${item.title} 고치기`"><Icon name="pencil" /></RouterLink>
          <button v-if="editing" type="button" class="icon-button" :aria-label="`${item.title} 지우기`" @click="remove(item)"><Icon name="trash" /></button>
        </li>
      </ul>
      <template v-if="group.done.length && !onlyLeft">
        <p class="done-head"><Icon name="circle-check" :size="18" />한 것 {{ group.done.length }}개</p>
        <ul class="tap-list check-done">
          <li v-for="item in group.done" :key="item.id" class="row-with-action">
            <button type="button" class="tap-row check-row" aria-pressed="true" @click="toggle(item)">
              <Icon class="box" name="square-check" :size="28" />
              <span class="main"><span class="title">{{ item.title }}</span></span>
            </button>
            <button v-if="editing" type="button" class="icon-button" :aria-label="`${item.title} 지우기`" @click="remove(item)"><Icon name="trash" /></button>
          </li>
        </ul>
      </template>
    </section>

    <section v-if="!doc.checklist.length" class="card empty">
      <h2>아직 항목이 없어요</h2>
      <p class="muted">챙길 것이나 할 일을 아래에서 넣어 보세요.</p>
    </section>

    <form class="card" @submit.prevent="add">
      <h2 class="section-title"><Icon name="plus" />항목 넣기</h2>
      <div class="field">
        <label class="label" for="new-group">묶음</label>
        <select id="new-group" v-model="newGroup" class="input">
          <option v-for="group in CHECK_GROUPS" :key="group" :value="group">{{ group }}</option>
        </select>
      </div>
      <div class="field">
        <label class="label" for="new-title">내용</label>
        <input id="new-title" v-model="newTitle" class="input" type="text" maxlength="80" placeholder="예: 우산">
      </div>
      <button type="submit" class="btn primary block" :disabled="!newTitle.trim()"><Icon name="plus" />넣기</button>
    </form>
  </main>
</template>
