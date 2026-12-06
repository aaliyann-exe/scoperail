<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useScopeStore } from '@/stores/scopeStore'
import type { ProjectId } from '@/types/scope'
import LegalAddendum from '@/components/portal/LegalAddendum.vue'
import { printAddendum, projects } from '@/components/portal/workspace'
import '@/components/portal/portal.css'

const store = useScopeStore()
const project = ref<ProjectId>(store.selectedRequest?.projectId ?? 'finpay')
const filter = ref('All')
const search = ref('')
const title = ref('')
const terms = ref('')
const included = ref(true)
const adding = ref(false)
const feedback = ref('')
const filters = ['All', 'Included', 'Excluded']
const clauses = computed(() => store.clauses.filter(c => c.projectId === project.value
  && (filter.value === 'All' || c.included === (filter.value === 'Included'))
  && [c.id, c.title, c.text].join(' ').toLowerCase().includes(search.value.trim().toLowerCase())))
const pool = computed(() => store.backlog.filter(i => i.projectId === project.value && i.status === 'unstarted' && [4,5].includes(i.sprint))
  .sort((a,b) => a.sprint - b.sprint || a.title.localeCompare(b.title)))
const receipts = computed(() => store.requests.filter(r => r.projectId === project.value && ['paid-approved','swapped'].includes(r.resolution)))
function resetForm() { adding.value = false; title.value = ''; terms.value = ''; included.value = true }
watch(project, () => { resetForm(); search.value = ''; filter.value = 'All'; feedback.value = '' })
function add() {
  if (!title.value.trim() || !terms.value.trim()) return
  try {
    const clause = store.addSowClause({ projectId: project.value, title: title.value.trim(), text: terms.value.trim(),
      included: included.value, keywords: title.value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [] })
    search.value = ''; filter.value = 'All'; resetForm()
    feedback.value = 'Added ' + clause.id
  } catch (e) { feedback.value = e instanceof Error ? e.message : 'Could not add clause.' }
}
</script>

<template>
  <div class="sr-work">
    <section class="pane stack">
      <div class="row spread"><span class="kicker">Project agreement</span>
        <label class="row">Project<select v-model="project"><option v-for="(name,id) in projects" :key="id" :value="id">{{ name }}</option></select></label>
      </div>
      <h1 class="formal">Statement of work</h1>
      <div class="row spread rule"><span>{{ projects[project] }} · Scope register</span><button @click="printAddendum">Print Legal Addendum</button></div>
    </section>
    <section class="pane stack">
      <div class="row spread"><h2>SOW clause matrix</h2><button :aria-expanded="adding" @click="adding = !adding">{{ adding ? 'Close form' : 'Add clause' }}</button></div>
      <form v-if="adding" class="stack rule" @submit.prevent="add">
        <label class="stack">Clause title<input v-model="title" required></label>
        <label class="stack">Contract terms<textarea v-model="terms" required rows="2"></textarea></label>
        <div class="row spread"><label class="row">Scope<select v-model="included"><option :value="true">Included</option><option :value="false">Excluded</option></select></label>
          <button class="primary" :disabled="!title.trim() || !terms.trim()">Save clause</button></div>
      </form>
      <div class="row spread">
        <div class="row filters" role="group" aria-label="Clause status"><button v-for="f in filters" :key="f" :aria-pressed="filter === f" @click="filter = f">{{ f }}</button></div>
        <label class="row">Search<input v-model="search" type="search" placeholder="ID, title or terms"></label>
      </div>
      <div class="scroll"><table aria-label="SOW clause matrix"><thead><tr><th>Clause</th><th>Contract terms</th><th>Scope</th></tr></thead>
        <tbody><tr v-for="c in clauses" :key="c.id"><td class="mono">{{ c.id }}</td><td><strong>{{ c.title }}</strong><p>{{ c.text }}</p></td>
          <td><button :aria-label="'Change ' + c.id + ' to ' + (c.included ? 'excluded' : 'included')" @click="store.toggleSowClause(c.id); feedback = 'Updated ' + c.id">{{ c.included ? 'Included' : 'Excluded' }} ⇄</button></td>
        </tr></tbody>
      </table></div>
      <p v-if="!clauses.length">No clauses match this view.</p>
      <p role="status" class="mono" v-show="feedback">{{ feedback }}</p>
    </section>
    <section class="pane stack"><div class="row spread"><h2>Backlog swap pool</h2><span class="kicker">Unstarted · Sprint 4/5</span></div>
      <div class="scroll"><table aria-label="Unstarted backlog swap pool"><thead><tr><th>Backlog item</th><th>Sprint</th><th>Effort</th></tr></thead>
        <tbody><tr v-for="i in pool" :key="i.id"><td>{{ i.title }}</td><td class="mono">{{ i.sprint }}</td><td class="mono">{{ i.hours }} h</td></tr></tbody>
      </table></div>
      <p v-if="!pool.length">No unstarted items available for exchange.</p>
    </section>
    <LegalAddendum :project="project" :records="receipts" />
  </div>
</template>

<style scoped>
.filters { gap: 3px; }
.filters [aria-pressed=true] { background: #2c2e31; border-color: #6b737e; }
td button { white-space: nowrap; }
td:first-child { overflow-wrap: anywhere; }
</style>
