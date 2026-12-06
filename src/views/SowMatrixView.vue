<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useScopeStore } from '@/stores/scopeStore'
import type { ModuleNode, ProjectId } from '@/types/scope'
import LegalAddendum from '@/components/portal/LegalAddendum.vue'
import { clauseLabel, keywordsFrom, printAddendum, projects } from '@/components/portal/workspace'
import '@/components/portal/portal.css'

const store = useScopeStore()
const route = useRoute()
const fromQuery = typeof route.query.project === 'string' && Object.hasOwn(projects, route.query.project) ? route.query.project as ProjectId : undefined
const project = ref<ProjectId>(fromQuery ?? store.selectedRequest?.projectId ?? 'finpay')
const filter = ref('All')
const search = ref('')
const title = ref('')
const terms = ref('')
const included = ref(true)
const adding = ref(false)
const submitted = ref(false)
const feedback = ref('')
const inspected = ref('')
const filters = ['All', 'Included', 'Excluded']
const words = (list: string[]) => new Set(list.flatMap(k => k.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []))
const clauses = computed(() => store.clauses.filter(c => c.projectId === project.value
  && (filter.value === 'All' || c.included === (filter.value === 'Included'))
  && [clauseLabel(c.id), c.title, c.text].join(' ').toLowerCase().includes(search.value.trim().toLowerCase())))
const projectClauses = computed(() => store.clauses.filter(c => c.projectId === project.value))
const pool = computed(() => store.backlog.filter(i => i.projectId === project.value && i.status === 'unstarted' && [4,5].includes(i.sprint))
  .sort((a,b) => a.sprint - b.sprint || a.title.localeCompare(b.title)))
const receipts = computed(() => store.requests.filter(r => r.projectId === project.value && ['paid-approved','swapped'].includes(r.resolution)))
const clause = computed(() => projectClauses.value.find(c => c.id === inspected.value))
const ripple = computed(() => {
  const c = clause.value
  if (!c) return []
  const mods = store.modules.filter(m => m.projectId === project.value)
  const own = words(c.keywords)
  const direct = mods.filter(m => [...words(m.keywords)].some(w => own.has(w)))
  const seen = new Map<string, { m: ModuleNode; via: string }>(direct.map(m => [m.id, { m, via: 'Direct keyword match' }]))
  const queue = [...direct]
  while (queue.length) {
    const node = queue.shift()!
    for (const dep of node.dependsOn) {
      const next = mods.find(m => m.id === dep)
      if (next && !seen.has(next.id)) { seen.set(next.id, { m: next, via: 'Dependency of ' + node.name }); queue.push(next) }
    }
  }
  return [...seen.values()]
})
const rippleHours = computed(() => ripple.value.reduce((s, r) => s + r.m.effortHours, 0))
const citing = computed(() => store.requests.filter(r => clause.value && r.clauseIds.includes(clause.value.id)))
const errors = computed(() => {
  const t = title.value.trim(), x = terms.value.trim()
  const out: { title?: string; terms?: string } = {}
  if (t.length < 3) out.title = 'Enter a title of at least 3 characters.'
  else if (t.length > 80) out.title = 'Keep the title under 80 characters.'
  else if (projectClauses.value.some(c => c.title.toLowerCase() === t.toLowerCase())) out.title = 'A clause with this title already exists for ' + projects[project.value] + '.'
  else if (!keywordsFrom(t, '').length) out.title = 'Use at least one meaningful word in the title.'
  if (x.length < 10) out.terms = 'Describe the contract terms in at least 10 characters.'
  else if (x.length > 600) out.terms = 'Keep the terms under 600 characters.'
  return out
})
function resetForm() { adding.value = false; submitted.value = false; title.value = ''; terms.value = ''; included.value = true }
watch(() => route.query.project, value => {
  if (typeof value === 'string' && Object.hasOwn(projects, value) && value !== project.value) project.value = value as ProjectId
}, { immediate: true })
watch(project, () => { resetForm(); search.value = ''; filter.value = 'All'; feedback.value = ''; inspected.value = '' })
function add() {
  submitted.value = true
  if (errors.value.title || errors.value.terms) return
  try {
    const added = store.addSowClause({ projectId: project.value, title: title.value.trim(), text: terms.value.trim(),
      included: included.value, keywords: keywordsFrom(title.value, terms.value) })
    search.value = ''; filter.value = 'All'; resetForm()
    inspected.value = added.id
    feedback.value = 'Added ' + clauseLabel(added.id) + '. Open requests were re-analysed.'
  } catch (e) { feedback.value = e instanceof Error ? e.message : 'Could not add clause.' }
}
function toggle(id: string) {
  try {
    store.toggleSowClause(id)
    const now = store.clauses.find(c => c.id === id)
    feedback.value = clauseLabel(id) + ' is now ' + (now?.included ? 'included' : 'excluded') + '. Open requests were re-analysed.'
  } catch (e) { feedback.value = e instanceof Error ? e.message : 'Could not update clause.' }
}
</script>

<template>
  <div class="sr-work">
    <section class="pane stack">
      <div class="row spread"><span class="kicker">Project agreement</span>
        <label class="row">Project<select v-model="project"><option v-for="(name,id) in projects" :key="id" :value="id">{{ name }}</option></select></label>
      </div>
      <h1 class="formal">Statement <em>of work</em></h1>
      <div class="row spread rule"><span>{{ projects[project] }} · Scope register · <span class="mono">{{ projectClauses.length }} clauses</span></span>
        <span class="row"><span v-if="!receipts.length" class="muted">No signed addenda yet</span>
          <button :disabled="!receipts.length" @click="printAddendum">Print Legal Addendum{{ receipts.length ? ' (' + receipts.length + ')' : '' }}</button></span></div>
    </section>
    <section class="pane stack">
      <div class="row spread"><h2>SOW clause matrix</h2><button :aria-expanded="adding" @click="adding = !adding; submitted = false">{{ adding ? 'Close form' : 'Add clause' }}</button></div>
      <form v-if="adding" class="stack rule" novalidate @submit.prevent="add">
        <label class="stack">Clause title
          <input v-model="title" maxlength="80" autocomplete="off" :aria-invalid="submitted && !!errors.title" aria-describedby="sow-title-err">
          <span id="sow-title-err" class="field-error" role="alert">{{ submitted ? errors.title : '' }}</span></label>
        <label class="stack">Contract terms
          <textarea v-model="terms" rows="3" maxlength="600" :aria-invalid="submitted && !!errors.terms" aria-describedby="sow-terms-err"></textarea>
          <span id="sow-terms-err" class="field-error" role="alert">{{ submitted ? errors.terms : '' }}</span></label>
        <p class="muted mono">Keywords: {{ keywordsFrom(title, terms).join(', ') || 'derived from title and terms' }}</p>
        <div class="row spread"><label class="row">Scope<select v-model="included"><option :value="true">Included</option><option :value="false">Excluded</option></select></label>
          <button class="primary">Save clause</button></div>
      </form>
      <div class="row spread">
        <div class="row filters" role="group" aria-label="Clause status"><button v-for="f in filters" :key="f" :aria-pressed="filter === f" @click="filter = f">{{ f }}</button></div>
        <label class="row">Search<input v-model="search" type="search" placeholder="ID, title or terms"></label>
      </div>
      <div class="scroll"><table aria-label="SOW clause matrix"><thead><tr><th>Clause</th><th>Contract terms</th><th>Scope</th></tr></thead>
        <tbody><tr v-for="c in clauses" :key="c.id" :class="{ sel: c.id === inspected }">
          <td><button class="mono idbtn" :aria-pressed="c.id === inspected" :aria-label="'Inspect module ripple for ' + clauseLabel(c.id)" @click="inspected = c.id === inspected ? '' : c.id">{{ clauseLabel(c.id) }}</button></td>
          <td><strong>{{ c.title }}</strong><p>{{ c.text }}</p></td>
          <td><button :aria-label="'Change ' + clauseLabel(c.id) + ' to ' + (c.included ? 'excluded' : 'included')" @click="toggle(c.id)">{{ c.included ? 'Included' : 'Excluded' }} ⇄</button></td>
        </tr></tbody>
      </table></div>
      <p v-if="!clauses.length">{{ projectClauses.length ? 'No clauses match this view.' : 'No clauses recorded for this project. Use Add clause to create one.' }}</p>
      <p role="status" class="mono" v-show="feedback">{{ feedback }}</p>
    </section>
    <section class="pane stack" aria-live="polite">
      <div class="row spread"><h2>Module ripple</h2><span class="kicker">{{ clause ? clauseLabel(clause.id) + ' · ' + clause.title : 'Select a clause ID' }}</span></div>
      <template v-if="clause">
        <ul class="ripple">
          <li v-for="r in ripple" :key="r.m.id" class="row spread record"><span>{{ r.m.name }} <span class="muted">· {{ r.via }}</span></span><span class="mono">{{ r.m.effortHours }} h</span></li>
        </ul>
        <p v-if="!ripple.length">No module keywords overlap this clause, so changing it affects no module.</p>
        <p v-else class="mono">{{ ripple.length }} modules · {{ rippleHours }} h base effort</p>
        <p class="mono">Cited by {{ citing.length }} request{{ citing.length === 1 ? '' : 's' }}{{ citing.length ? ' · ' + citing.filter(r => r.resolution === 'open').length + ' open' : '' }}</p>
      </template>
      <p v-else>Choose a clause ID in the matrix to inspect the modules and requests it touches.</p>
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
.filters [aria-pressed=true], .idbtn[aria-pressed=true] { background: #2c2e31; border-color: #6b737e; }
td button { white-space: nowrap; }
.idbtn { padding: 4px 8px; }
.formal em { font-style: italic; }
td p { margin-top: 2px; }
</style>
