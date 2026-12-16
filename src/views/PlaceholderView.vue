<script setup>
import { useRoute } from 'vue-router'
import Icon from '../components/Icon.vue'

const route = useRoute()
</script>

<template>
  <main class="page no-tabs">
    <div class="top-bar">
      <button type="button" class="icon-button" aria-label="뒤로" @click="$router.back()"><Icon name="arrow-left" /></button>
    </div>
    <div class="page-head">
      <h1>{{ route.meta.title }}</h1>
    </div>
    <div class="notice info">
      <Icon name="info-circle" class="icon" />
      <div class="body">
        <b>{{ route.meta.stage }}단계에서 만드는 화면이에요</b>
        <span class="small">가져온 여행은 이미 저장되어 있어요.</span>
      </div>
    </div>
  </main>
</template>
