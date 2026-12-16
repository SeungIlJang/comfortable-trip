<script setup>
// 사용한 자료와 라이선스. 전문은 앱 안의 글 파일을 글자로 보여 준다(인터넷 없이도 열린다).
import { reactive } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import LinkList from '../components/LinkList.vue'
import { LICENSES, licenseFile } from '../data/licenses.js'

const router = useRouter()
const texts = reactive({})

async function toggle(entry) {
  const key = entry.name
  if (texts[key] !== undefined) { delete texts[key]; return }
  texts[key] = '읽는 중…'
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}licenses/${licenseFile(entry)}`)
    texts[key] = response.ok ? await response.text() : '전문을 읽지 못했어요.'
  } catch {
    texts[key] = '전문을 읽지 못했어요.'
  }
}
</script>

<template>
  <main class="page no-tabs">
    <div class="top-bar">
      <button type="button" class="icon-button" aria-label="뒤로" @click="router.back()"><Icon name="arrow-left" /></button>
    </div>
    <header class="page-head">
      <h1>사용한 자료와 라이선스</h1>
      <p>모두 상업적으로 써도 되는 자료예요. 그림과 화면 디자인은 이 앱에서 직접 만들었어요.</p>
    </header>
    <section class="card">
      <ul class="rows" style="list-style:none;margin:0;padding:0">
        <li v-for="entry in LICENSES" :key="entry.name" class="row-item">
          <div class="main">
            <b>{{ entry.name }}</b>
            <span class="small">{{ entry.license }} · {{ entry.use }}</span>
            <button type="button" class="btn compact" style="align-self:flex-start" :aria-expanded="texts[entry.name] !== undefined ? 'true' : 'false'" @click="toggle(entry)">
              <Icon :name="texts[entry.name] !== undefined ? 'chevron-up' : 'chevron-down'" :size="20" />전문 {{ texts[entry.name] !== undefined ? '닫기' : '보기' }}
            </button>
            <pre v-if="texts[entry.name] !== undefined" class="license-text">{{ texts[entry.name] }}</pre>
            <LinkList :links="[{ title: '출처', url: entry.url }]" />
          </div>
        </li>
      </ul>
    </section>
  </main>
</template>
