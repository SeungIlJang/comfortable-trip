<script setup>
// 링크 목록. http/https만 보여 주고, 기기의 브라우저로 연다. 주소(도메인)를 함께 적어 어디로 가는지 보이게 한다.
import { computed } from 'vue'
import Icon from './Icon.vue'
import { isHttpUrl } from '../import/validate.js'
import { openLink, linkHost } from '../utils/links.js'
import { showToast } from '../store/toast.js'

const props = defineProps({ links: { type: Array, default: () => [] } })
const safe = computed(() => props.links.filter(link => isHttpUrl(link.url)))

async function open(url) {
  if (!(await openLink(url))) showToast('링크를 열지 못했어요', 'alert-triangle')
}
</script>

<template>
  <div v-if="safe.length" class="link-list">
    <button v-for="link in safe" :key="link.url" type="button" class="btn block" style="justify-content:flex-start;text-align:left" @click="open(link.url)">
      <Icon name="external-link" />
      <span style="display:flex;flex-direction:column;min-width:0">
        <span>{{ link.title || linkHost(link.url) }}</span>
        <span class="small muted" style="font-weight:500">{{ linkHost(link.url) }}</span>
      </span>
    </button>
  </div>
</template>
