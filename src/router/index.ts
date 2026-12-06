import { createRouter, createWebHistory } from 'vue-router'
import FirewallDeskView from '@/views/FirewallDeskView.vue'

export default createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: FirewallDeskView, meta: { title: 'Firewall desk' } },
    { path: '/login', component: FirewallDeskView, meta: { title: 'Sign in' } },
    { path: '/portal/:id', component: FirewallDeskView, meta: { title: 'Client resolution' } },
    { path: '/sow', component: FirewallDeskView, meta: { title: 'Statement of work' } },
  ],
})
