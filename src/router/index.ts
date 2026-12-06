import { createRouter, createWebHistory } from 'vue-router'
import FirewallDeskView from '@/views/FirewallDeskView.vue'

export default createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'desk', component: FirewallDeskView },
    { path: '/sow', name: 'sow', component: () => import('@/views/SowMatrixView.vue') },
    { path: '/portal/:id', name: 'portal', component: () => import('@/views/ClientPortalView.vue') },
    { path: '/login', name: 'login', component: () => import('@/views/LoginView.vue') },
  ],
})
