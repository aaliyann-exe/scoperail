<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useScopeStore } from '@/stores/scopeStore'
import type { ProjectId } from '@/types/scope'
import { matchSwaps } from '@/utils/swapMatcher'
import LegalAddendum from '@/components/portal/LegalAddendum.vue'
import { canResolve, money, openRequests, printAddendum, projects } from '@/components/portal/workspace'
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
const options = computed(() => req.value && !queue.value.some(r => r.id === req.value?.id)
  ? [req.value, ...queue.value] : queue.value)
function location(requestId: string) { return { path: '/portal/' + encodeURIComponent(requestId), query: route.query } }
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
watch(() => req.value?.id, () => { selected.value = ''; error.value = '' })
const candidate = computed(() => bundles.value.find(c => c.key === selected.value))
const signed = computed(() => req.value?.resolution === 'paid-approved' || req.value?.resolution === 'swapped')
function resolve(paid: boolean) {
  if (!req.value || req.value.resolution !== 'open') return
  error.value = ''
  try {
    if (paid) store.approvePaidChangeOrder(req.value.id)
    else if (candidate.value) store.executeZeroCostSwap(req.value.id, candidate.value.items.map(i => i.id))
  } catch (e) { error.value = e instanceof Error ? e.message : 'The decision could not be recorded.' }
}
</script>

<template>
  <div class="sr-work">
    <label v-if="options.length" class="row spread pane">Client requests
      <select :value="req?.id ?? ''" @change="router.push(location(($event.target as HTMLSelectElement).value))">
        <option v-if="!req" value="" disabled>Select a request</option>
        <option v-for="r in options" :key="r.id" :value="r.id">{{ projects[r.projectId] }} · {{ r.id }} · {{ r.message.slice(0,48) }}</option>
      </select>
    </label>
    <template v-if="req">
      <section class="pane stack">
        <div class="row spread"><span class="kicker">{{ projects[req.projectId] }} / Client resolution</span><span class="mono tag">{{ req.id }}</span></div>
        <h1 class="formal">Scope resolution</h1>
        <p class="mono">{{ req.createdAt.slice(0,10) }} UTC · {{ req.channel }}</p>
        <blockquote>{{ req.message }}</blockquote>
        <div class="row rule"><span class="kicker">SOW clauses</span>
          <span v-for="c in clauses" :key="c.id" class="tag"><span class="mono">{{ c.id }}</span>&nbsp;· {{ c.title }} · {{ c.included ? 'Included' : 'Excluded' }}</span>
          <span v-if="!clauses.length" class="muted">No linked clause</span>
        </div>
      </section>
      <section class="pane stack">
        <div class="row spread"><h2>Module ripple</h2><span class="mono">{{ req.hours }} h estimated</span></div>
        <div v-for="m in modules" :key="m.id" class="row spread record"><span>{{ m.name }}</span><span class="mono">{{ m.effortHours }} h base</span></div>
        <p v-if="!modules.length">No affected modules recorded.</p>
      </section>
      <template v-if="signed">
        <section class="pane stack" role="status"><span class="kicker">Signed receipt · {{ req.id }}</span>
          <h2 class="formal">{{ req.resolution === 'swapped' ? 'Scope swap confirmed' : 'Change order approved' }}</h2>
          <p class="mono">{{ money(req.resolution === 'swapped' ? 0 : req.burnPkr) }} · +{{ req.resolution === 'swapped' ? 0 : req.slipDays }} days</p>
          <p v-for="itemId in req.tradedItemIds" :key="itemId">Exchanged · {{ store.backlog.find(i => i.id === itemId)?.title ?? itemId }}</p>
          <div><button class="primary" @click="printAddendum">Print legal addendum</button></div>
        </section>
        <LegalAddendum :project="req.projectId" :records="[req]" />
      </template>
      <div v-else-if="canResolve(req)" class="cols">
        <section class="pane stack"><span class="kicker">Option A</span><h2>Paid change order</h2>
          <strong class="amount mono">+{{ money(req.burnPkr) }}</strong>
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
          <div v-if="bundles.length"><button :disabled="!candidate" @click="resolve(false)">Confirm Rs. 0 Scope Swap</button></div>
        </section>
      </div>
      <p v-else class="pane">Courtesy work · No client sign-off required.</p>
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
</style>
