<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useScopeStore } from '@/stores/scopeStore'
import type { ProjectId } from '@/types/scope'
import { matchSwaps } from '@/utils/swapMatcher'
import LegalAddendum from '@/components/portal/LegalAddendum.vue'
import { canResolve, clauseLabel, money, openRequests, printAddendum, projects, usd } from '@/components/portal/workspace'
import '@/components/portal/portal.css'

const store = useScopeStore()
const route = useRoute()
const router = useRouter()
const project = computed(() => {
  const value = route.query.project
  return typeof value === 'string' && Object.hasOwn(projects, value) ? value as ProjectId : undefined
})
const queue = computed(() => openRequests(store.requests, project.value))
const id = computed(() => String(route.params.id ?? ''))
const latest = computed(() => !id.value || id.value === 'latest')
const req = computed(() => latest.value ? queue.value[0] : store.requests.find(r => r.id === id.value))
const awaiting = computed(() => req.value && !queue.value.some(r => r.id === req.value?.id) && canResolve(req.value)
  ? [req.value, ...queue.value] : queue.value)
const resolved = computed(() => store.requests.filter(r => r.resolution !== 'open' && (!project.value || r.projectId === project.value))
  .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id)))
const strayRequest = computed(() => req.value && !awaiting.value.some(r => r.id === req.value?.id) && !resolved.value.some(r => r.id === req.value?.id) ? req.value : undefined)
const hasOptions = computed(() => awaiting.value.length + resolved.value.length > 0 || !!strayRequest.value)
function location(requestId: string, query = route.query) { return { path: '/portal/' + encodeURIComponent(requestId), query } }
function pick(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  if (value) void router.push(location(value))
}
function pickProject(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  const pid = Object.hasOwn(projects, value) ? value as ProjectId : undefined
  const first = openRequests(store.requests, pid)[0]
  void router.push(location(first?.id ?? 'latest', pid ? { project: pid } : {}))
}
watch(() => [latest.value, req.value?.id] as const, ([redirect, requestId]) => {
  store.selectRequest(requestId ?? null)
  if (redirect && requestId) void router.replace(location(requestId))
}, { immediate: true })
const clauses = computed(() => store.clauses.filter(c => req.value?.clauseIds.includes(c.id)))
const modules = computed(() => store.modules.filter(m => req.value?.moduleIds.includes(m.id)))
const bundles = computed(() => {
  const request = req.value
  if (!request || request.resolution !== 'open') return []
  const pool = store.backlog.filter(i => i.sprint === 4 || i.sprint === 5)
  return matchSwaps(request, pool).map(c => ({
    ...c, key: JSON.stringify(c.itemIds), items: c.itemIds.map(id => pool.find(i => i.id === id)!)
  }))
})
const selected = ref('')
const error = ref('')
const notice = ref('')
watch(() => req.value?.id, () => { selected.value = ''; error.value = ''; notice.value = '' })
watch(bundles, list => { if (selected.value && !list.some(c => c.key === selected.value)) selected.value = '' })
const candidate = computed(() => bundles.value.find(c => c.key === selected.value))
const signed = computed(() => req.value?.resolution === 'paid-approved' || req.value?.resolution === 'swapped')
const swapped = computed(() => req.value?.resolution === 'swapped')
const absorbed = computed(() => !!req.value && !signed.value && !canResolve(req.value))
const verdictText = { 'courtesy-absorb': 'Courtesy absorb', 'zero-cost-swap': 'Zero-cost swap', 'paid-change-order': 'Paid change order' }
function resolve(paid: boolean) {
  const request = req.value
  if (!request || request.resolution !== 'open') return
  error.value = ''; notice.value = ''
  try {
    if (paid) store.approvePaidChangeOrder(request.id)
    else if (candidate.value) store.executeZeroCostSwap(request.id, candidate.value.items.map(i => i.id))
    else return
    notice.value = paid ? 'Paid change order approved.' : 'Scope swap confirmed at Rs. 0.'
  } catch (e) { error.value = e instanceof Error ? e.message : 'The decision could not be recorded.' }
}
function undo() {
  error.value = ''
  store.undo()
  notice.value = 'Last decision undone. The request is open again.'
}
</script>

<template>
  <div class="sr-work">
    <section class="pane switcher" aria-label="Request switcher">
      <label><span class="kicker">Project</span>
        <select :value="project ?? ''" @change="pickProject">
          <option value="">All projects</option>
          <option v-for="(name, pid) in projects" :key="pid" :value="pid">{{ name }}</option>
        </select>
      </label>
      <label><span class="kicker">Client request</span>
        <select v-if="hasOptions" :value="req?.id ?? ''" @change="pick">
          <option v-if="!req" value="" disabled>Select a request</option>
          <optgroup v-if="strayRequest" label="Selected"><option :value="strayRequest.id">{{ projects[strayRequest.projectId] }} · {{ strayRequest.id }} · {{ strayRequest.message.slice(0,48) }}</option></optgroup>
          <optgroup v-if="awaiting.length" :label="'Awaiting sign-off (' + awaiting.length + ')'">
            <option v-for="r in awaiting" :key="r.id" :value="r.id">{{ projects[r.projectId] }} · {{ r.id }} · {{ r.message.slice(0,48) }}</option>
          </optgroup>
          <optgroup v-if="resolved.length" :label="'Resolved (' + resolved.length + ')'">
            <option v-for="r in resolved" :key="r.id" :value="r.id">{{ projects[r.projectId] }} · {{ r.id }} · {{ r.message.slice(0,48) }}</option>
          </optgroup>
        </select>
        <span v-else class="muted">No requests recorded</span>
      </label>
    </section>
    <template v-if="req">
      <section class="pane stack">
        <div class="row spread"><span class="kicker">{{ projects[req.projectId] }} / Statement of work</span><span class="mono tag">{{ req.id }}</span></div>
        <h1 class="formal">Change-order <em>resolution</em></h1>
        <p class="mono">{{ req.createdAt.slice(0,10) }} UTC · {{ req.channel }} · {{ verdictText[req.verdict] }}</p>
        <blockquote>{{ req.message }}</blockquote>
        <div class="row rule"><span class="kicker">SOW clauses</span>
          <span v-for="c in clauses" :key="c.id" class="tag"><span class="mono">{{ clauseLabel(c.id) }}</span>&nbsp;· {{ c.title }} · {{ c.included ? 'Included' : 'Excluded' }}</span>
          <span v-if="!clauses.length" class="muted">No linked clause</span>
        </div>
      </section>
      <section class="pane stack">
        <div class="row spread"><h2>Module ripple</h2><span class="mono">{{ req.hours }} h estimated · {{ req.slipDays }} d slip</span></div>
        <div v-for="m in modules" :key="m.id" class="row spread record"><span>{{ m.name }}</span><span class="mono">{{ m.effortHours }} h base</span></div>
        <p v-if="!modules.length">No affected modules recorded.</p>
      </section>
      <template v-if="signed">
        <section class="pane stack"><span class="kicker">Signed receipt · {{ req.id }}</span>
          <h2 class="formal">{{ swapped ? 'Scope swap confirmed' : 'Change order approved' }}</h2>
          <p class="mono">{{ money(swapped ? 0 : req.burnPkr) }} · {{ usd(swapped ? 0 : req.burnUsd) }} · +{{ swapped ? 0 : req.slipDays }} days</p>
          <p v-for="itemId in req.tradedItemIds" :key="itemId">Exchanged · {{ store.backlog.find(i => i.id === itemId)?.title ?? itemId }}</p>
          <div class="actions">
            <button class="primary" @click="printAddendum">Print legal addendum</button>
            <button v-if="store.canUndo" class="ghost" @click="undo">Undo decision</button>
          </div>
        </section>
        <LegalAddendum :project="req.projectId" :records="[req]" />
      </template>
      <div v-else-if="canResolve(req)" class="cols">
        <section class="pane stack"><span class="kicker">Option A</span><h2>Paid change order</h2>
          <strong class="amount mono">+{{ money(req.burnPkr) }}</strong>
          <p class="mono">{{ usd(req.burnUsd) }}</p>
          <p>Extend delivery by <span class="mono">{{ req.slipDays }} days</span> and retain the planned backlog.</p>
          <div><button class="primary" @click="resolve(true)">Approve paid change order</button></div>
        </section>
        <section class="pane stack"><span class="kicker">Option B</span><h2>Scope swap</h2><strong class="amount mono">Rs. 0</strong>
          <p>Exchange unstarted Sprint 4/5 work within 20% of the requested effort.</p>
          <fieldset v-if="bundles.length" class="stack"><legend>Bundles by closest effort</legend>
            <label v-for="b in bundles" :key="b.key" class="choice"><input v-model="selected" type="radio" name="bundle" :value="b.key">
              <span><strong class="mono">{{ b.totalHours }} h</strong>
                <span v-for="i in b.items" :key="i.id" class="bundle-item">{{ i.title }} · <span class="mono">S{{ i.sprint }} / {{ i.hours }} h</span></span>
              </span>
            </label>
          </fieldset>
          <p v-else>No eligible bundle matches this request.</p>
          <div v-if="bundles.length"><button :disabled="!candidate" @click="resolve(false)">Confirm Rs. 0 Scope Swap</button>
            <p v-if="!candidate" class="muted hint">Select a bundle to continue.</p></div>
        </section>
      </div>
      <section v-else-if="absorbed" class="pane stack"><span class="kicker">{{ req.resolution === 'absorbed' ? 'Absorbed by agency' : 'Courtesy work' }}</span>
        <h2>No client sign-off required</h2>
        <p>The agency covers this {{ req.hours }} h request as goodwill at <span class="mono">Rs. 0</span>. Delivery dates are unchanged.</p>
      </section>
      <p v-if="notice" role="status" class="ok">{{ notice }}</p>
      <p v-if="error" role="alert" class="error">{{ error }}</p>
    </template>
    <section v-else class="pane stack"><h1 class="formal">{{ latest ? 'No open requests' : 'Request unavailable' }}</h1>
      <p>{{ latest ? 'There are no requests awaiting client sign-off in this workspace.' : 'This request ID does not match a stored request.' }}</p>
      <RouterLink to="/login">Choose workspace →</RouterLink>
    </section>
  </div>
</template>

<style scoped>
.amount { font-size: clamp(22px,3vw,32px); letter-spacing: -.04em; }
.bundle-item { display: block; }
legend { padding-bottom: 8px; }
.formal em { font-style: italic; }
.hint { margin-top: 8px; font-size: 12px; }
a { color: #96b2d7; }
</style>
