<script setup lang="ts">
import { useRoute } from 'vue-router'
const route = useRoute()
</script>

<template>
  <section class="desk">
    <h1>{{ route.meta.title }}</h1>
    <div class="panel">
      <template v-if="route.path === '/'">
        <h2>Request queue</h2>
        <p>No client requests to review.</p>
      </template>
      <p v-else-if="route.path === '/sow'">No signed clauses available.</p>
      <p v-else-if="route.path === '/login'">Demo sign-in is pending setup.</p>
      <p v-else>No resolution available for request <code>{{ route.params.id }}</code>.</p>
    </div>
  </section>
</template>
