<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { currentTrip } from './store/trips.js'
import { toast, runToastAction } from './store/toast.js'
import Icon from './components/Icon.vue'
import UpdateBanner from './components/UpdateBanner.vue'

const route = useRoute()
const showTabs = computed(() => Boolean(route.meta.tabs && currentTrip.value))
const TABS = [
  { to: '/', icon: 'home', label: '홈' },
  { to: '/buy', icon: 'ticket', label: '예약·구매' },
  { to: '/days', icon: 'calendar', label: '일정' },
  { to: '/checklist', icon: 'checklist', label: '체크리스트' }
]
</script>

<template>
  <RouterView />
  <nav v-if="showTabs" class="tabbar" aria-label="주요 화면">
    <ul>
      <li v-for="tab in TABS" :key="tab.to">
        <RouterLink :to="tab.to" :aria-current="(route.meta.tab ?? route.path) === tab.to ? 'page' : undefined">
          <span class="tab-mark" aria-hidden="true" />
          <Icon :name="tab.icon" :size="26" />
          <span>{{ tab.label }}</span>
        </RouterLink>
      </li>
    </ul>
  </nav>
  <UpdateBanner />
  <div v-if="toast.text" class="toast" role="status" aria-live="polite">
    <Icon :name="toast.icon" />
    <span>{{ toast.text }}</span>
    <button v-if="toast.action" type="button" class="toast-action" @click="runToastAction">
      <Icon name="arrow-back-up" />{{ toast.action.label }}
    </button>
  </div>
</template>
