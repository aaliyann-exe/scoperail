<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useScopeStore } from '@/stores/scopeStore'
import type { ModuleNode, ProjectId } from '@/types/scope'
import LegalAddendum from '@/components/portal/LegalAddendum.vue'
import { clauseLabel, keywordsFrom, printAddendum, projects } from '@/components/portal/workspace'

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
const hoursError = ref('')
const filters = ['All', 'Included', 'Excluded']
const words = (list: string[]) => new Set(list.flatMap(k => k.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []))
const clauses = computed(() => store.clauses.filter(c => c.projectId === project.value
  && (filter.value === 'All' || c.included === (filter.value === 'Included'))
  && [clauseLabel(c.id), c.title, c.text].join(' ').toLowerCase().includes(search.value.trim().toLowerCase())))
const projectClauses = computed(() => store.clauses.filter(c => c.projectId === project.value))
const inScope = computed(() => projectClauses.value.filter(c => c.included).length)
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
watch(project, () => { resetForm(); search.value = ''; filter.value = 'All'; feedback.value = ''; inspected.value = ''; hoursError.value = '' })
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
    feedback.value = clauseLabel(id) + ' is now ' + (now?.included ? 'IN SCOPE' : 'OUT OF SCOPE') + '. Open requests were re-analysed.'
  } catch (e) { feedback.value = e instanceof Error ? e.message : 'Could not update clause.' }
}
function setHours(m: ModuleNode, event: Event) {
  const input = event.target as HTMLInputElement
  const value = Number(input.value)
  if (!input.value.trim() || !Number.isFinite(value) || value < 1 || value > 200) {
    hoursError.value = 'Effort must be between 1 and 200 hours.'
    input.value = String(m.effortHours)
    return
  }
  hoursError.value = ''
  const nextHours = Math.round(value)
  input.value = String(nextHours)
  if (nextHours === m.effortHours) return
  store.setModuleEffort(m.id, nextHours)
  feedback.value = m.name + ' effort set to ' + nextHours + ' h. Open requests were re-analysed.'
}
</script>

<template>
  <div class="paper">
    <section class="sheet">
      <div class="row spread"><span class="eyebrow">Project agreement</span>
        <label class="row">Project<select v-model="project"><option v-for="(name,id) in projects" :key="id" :value="id">{{ name }}</option></select></label>
      </div>
      <h1>Statement <em>of work</em></h1>
      <div class="row spread rule"><span>{{ projects[project] }} · Scope register · <span class="mono">{{ projectClauses.length }} clauses · {{ inScope }} in scope</span></span>
        <span class="row"><span v-if="!receipts.length" class="muted">No signed addenda yet</span>
          <button class="primary" :disabled="!receipts.length" @click="printAddendum">Print Legal Addendum{{ receipts.length ? ' (' + receipts.length + ')' : '' }}</button></span></div>
    </section>

    <section class="sheet">
      <div class="row spread"><h2>SOW clause matrix</h2><button :aria-expanded="adding" @click="adding = !adding; submitted = false">{{ adding ? 'Close form' : 'Add clause' }}</button></div>
      <form v-if="adding" class="grid rule" novalidate @submit.prevent="add">
        <label class="grid">Clause title
          <input v-model="title" maxlength="80" autocomplete="off" :aria-invalid="submitted && !!errors.title" aria-describedby="sow-title-err">
          <span id="sow-title-err" class="field-error" role="alert">{{ submitted ? errors.title : '' }}</span></label>
        <label class="grid">Contract terms
          <textarea v-model="terms" rows="3" maxlength="600" :aria-invalid="submitted && !!errors.terms" aria-describedby="sow-terms-err"></textarea>
          <span id="sow-terms-err" class="field-error" role="alert">{{ submitted ? errors.terms : '' }}</span></label>
        <p class="muted mono">Keywords: {{ keywordsFrom(title, terms).join(', ') || 'derived from title and terms' }}</p>
        <div class="row spread"><label class="row">Scope<select v-model="included"><option :value="true">In scope</option><option :value="false">Out of scope</option></select></label>
          <button class="primary">Save clause</button></div>
      </form>
      <div class="row spread">
        <div class="row filters" role="group" aria-label="Clause status"><button v-for="f in filters" :key="f" :aria-pressed="filter === f" @click="filter = f">{{ f }}</button></div>
        <label class="row">Search<input v-model="search" type="search" placeholder="ID, title or terms"></label>
      </div>
      <div class="scroll"><table aria-label="SOW clause matrix"><thead><tr><th>Clause</th><th>Contract terms</th><th>Status · click to toggle</th></tr></thead>
        <tbody><tr v-for="c in clauses" :key="c.id" :class="{ sel: c.id === inspected }">
          <td><button class="mono idbtn" :aria-pressed="c.id === inspected" :aria-label="'Inspect module ripple for ' + clauseLabel(c.id)" @click="inspected = c.id === inspected ? '' : c.id">{{ clauseLabel(c.id) }}</button></td>
          <td><strong>{{ c.title }}</strong><p>{{ c.text }}</p></td>
          <td><button class="stampbtn" :class="c.included ? 'in' : 'out'" role="switch" :aria-checked="c.included" :aria-label="clauseLabel(c.id) + ' scope'" @click="toggle(c.id)">{{ c.included ? 'IN SCOPE' : 'OUT OF SCOPE' }}</button></td>
        </tr></tbody>
      </table></div>
      <p v-if="!clauses.length">{{ projectClauses.length ? 'No clauses match this view.' : 'No clauses recorded for this project. Use Add clause to create one.' }}</p>
      <p role="status" class="mono note" v-show="feedback">{{ feedback }}</p>
    </section>

    <section class="sheet" aria-live="polite">
      <div class="row spread"><h2>Module ripple</h2><span class="eyebrow">{{ clause ? clauseLabel(clause.id) + ' · ' + clause.title : 'Select a clause ID' }}</span></div>
      <template v-if="clause">
        <ul class="ripple">
          <li v-for="r in ripple" :key="r.m.id" class="row spread"><span>{{ r.m.name }} <span class="muted">· {{ r.via }}</span></span>
            <label class="hours mono"><span class="sr">Effort hours for {{ r.m.name }}</span>
              <input type="number" min="1" max="200" step="1" :value="r.m.effortHours" @change="setHours(r.m, $event)"> h</label></li>
        </ul>
        <p v-if="hoursError" class="field-error" role="alert">{{ hoursError }}</p>
        <p v-if="!ripple.length">No module keywords overlap this clause, so changing it affects no module.</p>
        <p v-else class="mono">{{ ripple.length }} modules · {{ rippleHours }} h base effort</p>
        <p class="mono">Cited by {{ citing.length }} request{{ citing.length === 1 ? '' : 's' }}{{ citing.length ? ' · ' + citing.filter(r => r.resolution === 'open').length + ' open' : '' }}</p>
      </template>
      <p v-else>Choose a clause ID in the matrix to inspect the modules and requests it touches, then edit effort hours inline.</p>
    </section>

    <section class="sheet"><div class="row spread"><h2>Backlog swap pool</h2><span class="eyebrow">Unstarted · Sprint 4/5</span></div>
      <div class="scroll"><table aria-label="Unstarted backlog swap pool"><thead><tr><th>Backlog item</th><th>Sprint</th><th>Effort</th></tr></thead>
        <tbody><tr v-for="i in pool" :key="i.id"><td>{{ i.title }}</td><td class="mono">{{ i.sprint }}</td><td class="mono">{{ i.hours }} h</td></tr></tbody>
      </table></div>
      <p v-if="!pool.length">No unstarted items available for exchange.</p>
    </section>
    <LegalAddendum :project="project" :records="receipts" />
  </div>
</template>

<style scoped>
.paper {
  --mono: "JetBrains Mono", Consolas, monospace;
  color-scheme: dark; background: var(--bg-canvas); color: var(--text-primary); min-height: 100%;
  font: 14px/1.55 "Plus Jakarta Sans", sans-serif; display: grid; align-content: start; gap: 16px;
  padding: clamp(16px, 3vw, 40px); max-width: 1120px; margin-inline: auto; min-width: 0;
}
.paper * { box-sizing: border-box; }
.paper :focus-visible { outline: 2px solid var(--border-focus); outline-offset: 2px; }
.paper :is(h1, h2, p) { margin: 0; }
.sheet { background: var(--bg-card-subtle); border: 1px solid var(--border-hairline); border-top: 3px solid var(--text-primary); padding: clamp(16px, 2.4vw, 32px); display: grid; align-content: start; gap: 14px; min-width: 0; }
.grid { display: grid; gap: 10px; min-width: 0; }
.row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.spread { justify-content: space-between; }
.rule { border-top: 1px solid var(--border-hairline); padding-top: 12px; }
.mono { font-family: var(--mono); font-variant-numeric: tabular-nums; }
.muted { color: var(--text-muted); }
.eyebrow { font: 500 11px/1.3 var(--mono); letter-spacing: .1em; text-transform: uppercase; color: var(--text-muted); }
h1 { font: 700 clamp(40px, 6vw, 72px)/1 var(--serif); letter-spacing: -.03em; }
h1 em { font-style: normal; color: var(--accent); }
h2 { font: 700 clamp(26px, 3vw, 32px)/1.1 var(--serif); }
select, input:not([type=checkbox]), textarea { min-height: 40px; padding: 7px 12px; border: 1px solid var(--border-hairline); border-radius: 2px; background: var(--bg-canvas); color: var(--text-primary); font: 14px "Plus Jakarta Sans", sans-serif; max-width: 100%; }
textarea { width: 100%; resize: vertical; }
button { min-height: 40px; padding: 7px 14px; border: 1px solid var(--text-primary); border-radius: 2px; background: transparent; color: var(--text-primary); font: 600 13px "Plus Jakarta Sans", sans-serif; cursor: pointer; }
@media (prefers-reduced-motion: no-preference) { button { transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease, transform 150ms ease, box-shadow 150ms ease; } }
button:active:not(:disabled) { transform: translateY(0); }
button:disabled { opacity: .4; cursor: not-allowed; }
@media (hover: hover) { button:not(:disabled):hover { background: var(--bg-elevated); border-color: #52525B; color: var(--text-primary); } .filters button:not(:disabled):not([aria-pressed=true]):hover, .idbtn:not(:disabled):not([aria-pressed=true]):hover { background: #1E1E24; border-color: var(--border-strong); } }
button.primary { background: var(--text-primary); color: var(--bg-canvas); }
@media (hover: hover) { button.primary:not(:disabled):hover { background: #FFFFFF; border-color: #FFFFFF; color: #0D0D0F; box-shadow: 0 0 0 1px #FFFFFF, 0 4px 12px rgba(255,255,255,.12); transform: translateY(-1px); } button.primary:not(:disabled):active { transform: translateY(0); box-shadow: none; } .stampbtn:not(:disabled):hover { transform: rotate(-2deg); background: #1E1E24; } }
.filters { gap: 4px; }
.filters button { border-color: var(--border-hairline); }
.filters [aria-pressed=true], .idbtn[aria-pressed=true] { background: var(--text-primary); color: var(--bg-canvas); border-color: var(--text-primary); }
.scroll { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; min-width: 560px; }
th { text-align: left; font: 500 10px var(--mono); letter-spacing: .1em; text-transform: uppercase; color: var(--text-muted); padding: 8px 12px 8px 0; border-bottom: 2px solid var(--text-primary); }
td { padding: 12px 12px 12px 0; border-bottom: 1px solid var(--border-hairline); vertical-align: top; }
td p { margin-top: 2px; color: var(--text-secondary); max-width: 62ch; }
tr.sel td { background: var(--bg-well); }
.idbtn { min-height: 32px; padding: 3px 8px; border-color: var(--border-hairline); font-size: 12px; white-space: nowrap; }
.stampbtn { min-height: 36px; padding: 4px 10px; border-width: 2px; font: 700 11px var(--mono); letter-spacing: .1em; white-space: nowrap; transform: rotate(-2deg); }
.stampbtn.in { color: var(--success); border-color: var(--success); }
.stampbtn.out { color: var(--danger); border-color: var(--danger); }
.stampbtn:active:not(:disabled) { transform: rotate(-2deg) scale(.96); }
.field-error { min-height: 18px; color: var(--danger); font: 500 12px var(--mono); }
.note { color: var(--text-secondary); font-size: 12px; }
.ripple { list-style: none; margin: 0; padding: 0; display: grid; }
.ripple li { padding: 8px 0; border-bottom: 1px solid var(--border-hairline); }
.hours { display: inline-flex; align-items: center; gap: 6px; }
.hours input { width: 84px; min-height: 36px; text-align: right; font-family: var(--mono); }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@media (prefers-reduced-motion: reduce) { .paper * { transition: none !important; } }
</style>
