import { createRouter, createWebHashHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'
import { draft } from '../store/draft.js'
import { currentTrip } from '../store/trips.js'

// meta.tabs: 하단 탭을 보이는 화면
const routes = [
  { path: '/', component: HomeView, meta: { tabs: true } },
  { path: '/buy', component: () => import('../views/BuyView.vue'), meta: { tabs: true, trip: true } },
  { path: '/buy/:id', component: () => import('../views/BookingView.vue'), meta: { tabs: true, trip: true, tab: '/buy' } },
  { path: '/days', component: () => import('../views/DaysView.vue'), meta: { tabs: true, trip: true } },
  { path: '/days/item/:id', component: () => import('../views/ItemView.vue'), meta: { tabs: true, trip: true, tab: '/days' } },
  { path: '/checklist', component: () => import('../views/ChecklistView.vue'), meta: { tabs: true, trip: true } },
  { path: '/questions', component: () => import('../views/QuestionsView.vue'), meta: { trip: true } },
  { path: '/now', component: () => import('../views/NowView.vue'), meta: { trip: true } },
  { path: '/guide/:id', component: () => import('../views/GuideView.vue'), meta: { trip: true } },
  { path: '/import', component: () => import('../views/ImportView.vue') },
  // 읽은 결과 없이 들어오면(새로고침, 뒤로 가기) 가져오기 화면으로
  { path: '/import/check', component: () => import('../views/CheckView.vue'), beforeEnter: () => (draft.result ? true : '/import') },
  { path: '/import/merge', component: () => import('../views/MergeView.vue'), beforeEnter: () => (draft.pending ? true : '/import') },
  { path: '/trips', component: () => import('../views/TripsView.vue'), meta: { trip: true } },
  // 같이 쓰기: 초대하기와 초대 코드로 참여. 참여는 여행이 하나도 없을 때도 열린다
  { path: '/invite/:id', component: () => import('../views/InviteView.vue'), meta: { trip: true } },
  { path: '/join/:code?', component: () => import('../views/JoinView.vue') },
  { path: '/trip', component: () => import('../views/TripView.vue'), meta: { trip: true } },
  { path: '/edit/trip', component: () => import('../views/edit/EditTripView.vue'), meta: { trip: true } },
  { path: '/edit/booking/:id', component: () => import('../views/edit/EditBookingView.vue'), meta: { trip: true } },
  { path: '/edit/item/:id', component: () => import('../views/edit/EditItemView.vue'), meta: { trip: true } },
  { path: '/edit/check/:id', component: () => import('../views/edit/EditCheckView.vue'), meta: { trip: true } },
  { path: '/edit/guide/:id', component: () => import('../views/edit/EditGuideView.vue'), meta: { trip: true } },
  { path: '/licenses', component: () => import('../views/LicensesView.vue') },
  { path: '/notifications', component: () => import('../views/NotificationsView.vue') },
  { path: '/settings', component: () => import('../views/SettingsView.vue') },
  { path: '/:pathMatch(.*)*', redirect: '/' }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes,
  // 일정의 ?date=는 화면이 그 날(고를 것이 있으면 고르는 자리)로 직접 내려가므로 맨 위로 올리지 않는다
  scrollBehavior: (to, from, saved) => saved ?? (to.path === '/days' && to.query.date ? false : { top: 0 })
})

// meta.trip: 여행이 있어야 하는 화면. 없으면 홈(처음 안내)으로
router.beforeEach(to => (to.meta.trip && !currentTrip.value ? '/' : true))

export default router
