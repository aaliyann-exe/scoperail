import { createRouter, createWebHistory } from 'vue-router'
import FirewallDeskView from '@/views/FirewallDeskView.vue'
import { useScopeStore } from '@/stores/scopeStore'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'desk', component: FirewallDeskView },
    { path: '/sow', name: 'sow', component: () => import('@/views/SowMatrixView.vue') },
    { path: '/portal/:id', name: 'portal', component: () => import('@/views/ClientPortalView.vue') },
    { path: '/login', name: 'login', component: () => import('@/views/LoginView.vue') },
  ],
})

router.beforeEach((to) => {
  if (to.name === 'login' || to.name === 'portal') return true
  const store = useScopeStore()
  if ((to.name === 'desk' || to.name === 'sow') && !store.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  return true
})

export default router
