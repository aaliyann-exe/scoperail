<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useScopeStore } from '@/stores/scopeStore'
import type { PersonaRole, ProjectId } from '@/types/scope'
import { openRequests, projects } from '@/components/portal/workspace'
import '@/components/portal/portal.css'

const store = useScopeStore()
const router = useRouter()
const role = ref<PersonaRole>(store.persona)
const project = ref<ProjectId>(store.selectedRequest?.projectId ?? 'finpay')
function signIn() {
  const request = openRequests(store.requests, project.value)[0]
  store.setPersona(role.value)
  store.selectRequest(request?.id ?? null)
  if (role.value === 'agency-pm') router.push({ path: '/', query: { project: project.value } })
  else router.push({ path: '/portal/' + encodeURIComponent(request?.id ?? 'latest'), query: { project: project.value } })
}
</script>

<template>
  <div class="sr-work login">
    <form class="pane stack" @submit.prevent="signIn">
      <span class="kicker">Workspace access</span>
      <h1>Sign in to ScopeRail</h1>
      <fieldset class="stack">
        <legend>Choose your persona</legend>
        <label class="choice"><input v-model="role" type="radio" value="agency-pm" name="persona">
          <span><strong>Agency PM</strong><br><span class="muted">Aaliyan · Principal PM</span></span></label>
        <label class="choice"><input v-model="role" type="radio" value="client" name="persona">
          <span><strong>Client stakeholder</strong><br><span class="muted">Tariq M. · FinPay VP Product</span></span></label>
      </fieldset>
      <label class="stack">Project<select v-model="project"><option v-for="(name,id) in projects" :key="id" :value="id">{{ name }}</option></select></label>
      <button class="primary">{{ role === 'client' ? 'Open client portal' : 'Open firewall desk' }} →</button>
    </form>
  </div>
</template>

<style scoped>
.login { min-height: 70vh; align-content: center; justify-items: center; }
form { width: min(100%, 440px); }
legend { padding-bottom: 8px; }
</style>
