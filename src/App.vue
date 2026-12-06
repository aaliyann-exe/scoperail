<script setup lang="ts">
import { BookOpen, ChevronRight, Layers, LogIn, PanelsTopLeft } from 'lucide-vue-next'
import { useRoute } from 'vue-router'
const route = useRoute()
</script>

<template>
  <div class="shell">
    <aside>
      <div class="brand"><Layers aria-hidden="true" />ScopeRail</div>
      <nav aria-label="Workspace">
        <RouterLink to="/"><PanelsTopLeft />Firewall desk</RouterLink>
        <RouterLink to="/sow"><BookOpen />Statement of work</RouterLink>
        <RouterLink to="/login"><LogIn />Sign in</RouterLink>
      </nav>
    </aside>
    <main>
      <header>Workspace <ChevronRight :size="14" /> {{ route.meta.title }}</header>
      <RouterView />
    </main>
  </div>
</template>
