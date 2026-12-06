<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useScopeStore } from '@/stores/scopeStore'
import type { ClientRequest, ProjectId } from '@/types/scope'
import { matchSwaps } from '@/utils/swapMatcher'
import { useCountUp } from '@/utils/useCountUp'
import LegalAddendum from '@/components/portal/LegalAddendum.vue'
import { canResolve, clauseLabel, decodePayload, encodePayload, loadSeal, money, openRequests, printAddendum, projects, saveSeal, sealHash, usd, utcStamp, type Seal } from '@/components/portal/workspace'

const store = useScopeStore()
const route = useRoute()
const router = useRouter()

/* ---- cross-device payload hydration (runs before selection watcher) ---- */
const sharedId = ref('')
const linkState = ref<'none' | 'verified' | 'invalid'>('none')
function hydrate() {
  const raw = route.query.payload
  if (raw === undefined) { linkState.value = 'none'; return }
  const decoded = decodePayload(Array.isArray(raw) ? raw[0] : raw)
  if (!decoded) { linkState.value = 'invalid'; return }
  const s = store as any
  if (!store.requests.some(r => r.id === decoded.id)) {
    if ('hydrateSharedRequest' in s && typeof s.hydrateSharedRequest === 'function') s.hydrateSharedRequest(decoded)
    else (store.requests as ClientRequest[]).push({ workflowStatus: 'needs_signoff', blastRadiusScore: 0, marginErosionPct: 0, ...decoded } as ClientRequest)
  }
  sharedId.value = decoded.id
  linkState.value = 'verified'
}
hydrate()
watch(() => route.query.payload, hydrate)

const project = computed(() => {
  const value = route.query.project
  return typeof value === 'string' && Object.hasOwn(projects, value) ? value as ProjectId : undefined
})
const queue = computed(() => openRequests(store.requests, project.value))
const id = computed(() => {
  const p = String(route.params.id ?? '')
  return (!p || p === 'latest') && sharedId.value ? sharedId.value : p
})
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
  if (value) void router.push(location(value, project.value ? { project: project.value } : {}))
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

const burnPkrAnim = useCountUp(() => req.value?.burnPkr ?? 0)
const burnUsdAnim = useCountUp(() => req.value?.burnUsd ?? 0)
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
watch(() => req.value?.id, () => { selected.value = bundles.value[0]?.key ?? ''; error.value = ''; notice.value = ''; copied.value = false }, { immediate: true })
watch(bundles, list => { if (!list.some(c => c.key === selected.value)) selected.value = list[0]?.key ?? '' })
const candidate = computed(() => bundles.value.find(c => c.key === selected.value))
const signed = computed(() => req.value?.resolution === 'paid-approved' || req.value?.resolution === 'swapped')
const swapped = computed(() => req.value?.resolution === 'swapped')
const absorbed = computed(() => !!req.value && !signed.value && !canResolve(req.value))
const verdictText = { 'courtesy-absorb': 'Courtesy absorb', 'zero-cost-swap': 'Zero-cost swap', 'paid-change-order': 'Paid change order' }

/* ---- live signature seal ---- */
const name = ref('')
const stampAt = ref(new Date().toISOString())
const liveHash = ref('')
let hashRun = 0
const nameOk = computed(() => name.value.trim().length >= 3)
watch([name, () => req.value?.id], async ([value]) => {
  stampAt.value = new Date().toISOString()
  const run = ++hashRun
  const h = value.trim().length >= 3 && req.value ? await sealHash(req.value.id, value, stampAt.value) : ''
  if (run === hashRun) liveHash.value = h
})
const stored = ref<Seal | null>(null)
watch(() => [req.value?.id, signed.value] as const, ([rid, done]) => { stored.value = rid && done ? loadSeal(rid) : null }, { immediate: true })
const seals = computed(() => req.value ? { [req.value.id]: stored.value } : {})
const shown = computed<Seal | null>(() => stored.value ?? (nameOk.value && liveHash.value ? { name: name.value.trim(), signedAt: stampAt.value, hash: liveHash.value } : null))
const need = computed(() => nameOk.value ? '' : 'Type your full legal name to sign.')

function resolve(paid: boolean) {
  const request = req.value
  if (!request || request.resolution !== 'open') return
  error.value = ''; notice.value = ''
  if (!nameOk.value || !liveHash.value) { error.value = 'Type your full name to apply the signature seal.'; return }
  const seal: Seal = { name: name.value.trim(), signedAt: stampAt.value, hash: liveHash.value }
  try {
    if (paid) store.approvePaidChangeOrder(request.id)
    else if (candidate.value) store.executeZeroCostSwap(request.id, candidate.value.items.map(i => i.id))
    else return
    saveSeal(request.id, seal)
    stored.value = seal
    notice.value = paid ? 'Paid change order approved and sealed.' : 'Scope swap approved at Rs. 0 and sealed. Addendum is ready to print.'
  } catch (e) { error.value = e instanceof Error ? e.message : 'The decision could not be recorded.' }
}
function undo() {
  error.value = ''
  store.undo()
  notice.value = 'Last decision undone. The request is open again.'
}

/* ---- share link ---- */
const copied = ref(false)
let copyTimer: ReturnType<typeof setTimeout>
onBeforeUnmount(() => clearTimeout(copyTimer))
async function copyLink() {
  if (!req.value) return
  const href = router.resolve({ path: '/portal/' + encodeURIComponent(req.value.id), query: { project: req.value.projectId, payload: encodePayload(req.value) } }).href
  try { await navigator.clipboard.writeText(location_origin() + href); copied.value = true; clearTimeout(copyTimer); copyTimer = setTimeout(() => { copied.value = false }, 2200) }
  catch { error.value = 'Clipboard is blocked. Copy the address bar link instead.' }
}
const location_origin = () => window.location.origin
const net = (hours: number) => (req.value ? req.value.hours - hours : 0)
const signedDate = computed(() => req.value ? req.value.createdAt.slice(0, 10) : '')
</script>

<template>
  <div class="paper">
    <p v-if="linkState === 'verified'" class="banner ok" role="status"><span class="dot"></span>VERIFIED CHANGE-ORDER LINK · CROSS-DEVICE READY</p>
    <p v-else-if="linkState === 'invalid'" class="banner bad" role="alert">LINK PAYLOAD UNREADABLE · Ask the agency to re-send the change-order link.</p>

    <section class="bar" aria-label="Request switcher">
      <label><span class="eyebrow">Project</span>
        <select :value="project ?? ''" @change="pickProject">
          <option value="">All projects</option>
          <option v-for="(n, pid) in projects" :key="pid" :value="pid">{{ n }}</option>
        </select>
      </label>
      <label><span class="eyebrow">Client request</span>
        <select v-if="hasOptions" :value="req?.id ?? ''" @change="pick">
          <option v-if="!req" value="" disabled>Select a request</option>
          <optgroup v-if="strayRequest" label="Selected"><option :value="strayRequest.id">{{ projects[strayRequest.projectId] }} · {{ strayRequest.id.slice(0, 8) }} · {{ strayRequest.message.slice(0,48) }}</option></optgroup>
          <optgroup v-if="awaiting.length" :label="'Awaiting sign-off (' + awaiting.length + ')'">
            <option v-for="r in awaiting" :key="r.id" :value="r.id">{{ projects[r.projectId] }} · {{ r.id.slice(0, 8) }} · {{ r.message.slice(0,48) }}</option>
          </optgroup>
          <optgroup v-if="resolved.length" :label="'Resolved (' + resolved.length + ')'">
            <option v-for="r in resolved" :key="r.id" :value="r.id">{{ projects[r.projectId] }} · {{ r.id.slice(0, 8) }} · {{ r.message.slice(0,48) }}</option>
          </optgroup>
        </select>
        <span v-else class="muted">No requests recorded</span>
      </label>
    </section>

    <template v-if="req">
      <header class="sheet head">
        <div class="row spread"><span class="eyebrow">{{ projects[req.projectId] }} · Statement of work · Change-order resolution</span><span class="id mono">{{ req.id.slice(0, 13) }}</span></div>
        <h1>Your approval is needed on <em>one change</em></h1>
        <p class="mono meta">{{ signedDate }} UTC · {{ req.channel }} · {{ verdictText[req.verdict] }} · {{ req.hours }} h · +{{ req.slipDays }} d</p>
        <blockquote>{{ req.message }}</blockquote>
        <div class="row clauses"><span class="eyebrow">Affected SOW clauses</span>
          <span v-for="c in clauses" :key="c.id" class="chip"><b class="mono">{{ clauseLabel(c.id) }}</b> {{ c.title }}<i :class="c.included ? 'in' : 'out'">{{ c.included ? 'IN SCOPE' : 'OUT OF SCOPE' }}</i></span>
          <span v-if="!clauses.length" class="muted">No linked clause</span>
        </div>
        <div v-if="modules.length" class="ripple"><span class="eyebrow">Module ripple</span>
          <p v-for="m in modules" :key="m.id" class="row spread"><span>{{ m.name }}</span><span class="mono">{{ m.effortHours }} h base</span></p></div>
      </header>

      <template v-if="signed">
        <section class="sheet receipt">
          <span class="stamp">{{ swapped ? 'SWAP APPROVED' : 'ORDER APPROVED' }}</span>
          <span class="eyebrow">Signed receipt · {{ req.id.slice(0, 13) }}</span>
          <h2>{{ swapped ? 'Scope swap confirmed' : 'Change order approved' }}</h2>
          <p class="mono">{{ money(swapped ? 0 : req.burnPkr) }} · {{ usd(swapped ? 0 : req.burnUsd) }} · +{{ swapped ? 0 : req.slipDays }} days</p>
          <p v-for="itemId in req.tradedItemIds" :key="itemId" class="mono">Exchanged · {{ store.backlog.find(i => i.id === itemId)?.title ?? itemId }}</p>
          <div v-if="shown" class="sigbox"><span class="eyebrow">Client signature seal</span>
            <p class="sig">{{ shown.name }}</p>
            <p class="mono seal-meta">{{ utcStamp(shown.signedAt) }} · SHA-256 {{ shown.hash }}</p></div>
          <p v-else class="muted">Approved before a signature seal was recorded.</p>
          <div class="row">
            <button class="primary" @click="printAddendum">Print legal addendum</button>
            <button class="ghost" @click="copyLink">{{ copied ? 'Link copied' : 'Copy cross-device link' }}</button>
            <button v-if="store.canUndo" class="ghost" @click="undo">Undo decision</button>
          </div>
        </section>
        <LegalAddendum :project="req.projectId" :records="[req]" :seals="seals" />
      </template>

      <template v-else-if="canResolve(req)">
        <div class="options">
          <section class="sheet opt a">
            <span class="eyebrow">Option A · Paid change order</span>
            <strong class="price serif">+{{ money(Math.round(burnPkrAnim)) }}</strong>
            <p class="mono usd">{{ usd(Math.round(burnUsdAnim)) }}</p>
            <dl class="facts"><div><dt>Delivery slip</dt><dd class="mono">+{{ req.slipDays }} days</dd></div><div><dt>Added effort</dt><dd class="mono">{{ req.hours }} h</dd></div>
              <div><dt>Clauses</dt><dd class="mono">{{ clauses.map(c => clauseLabel(c.id)).join(', ') || '—' }}</dd></div></dl>
            <p class="muted">Extend delivery and keep the planned backlog untouched.</p>
            <button class="primary" :disabled="!nameOk" @click="resolve(true)">Approve Paid Change Order</button>
          </section>

          <section class="sheet opt b">
            <span class="stamp">RECOMMENDED · PKR 0 EXTRA</span>
            <span class="eyebrow">Option B · Zero-cost scope swap</span>
            <strong class="price serif">Rs. 0</strong>
            <p class="mono usd">No fee · no delay · same launch date</p>
            <fieldset v-if="bundles.length"><legend>Swap bundle — exact hours traded</legend>
              <label v-for="b in bundles" :key="b.key" :class="{ on: selected === b.key }">
                <input v-model="selected" type="radio" name="bundle" :value="b.key">
                <span class="bundle">
                  <span class="calc mono"><b class="plus">+{{ req.hours }}h new</b> / <b class="minus">−{{ b.totalHours }}h deferred</b> = <b>0 net burn</b></span>
                  <span v-for="i in b.items" :key="i.id" class="item">{{ i.title }} <span class="mono">S{{ i.sprint }} · {{ i.hours }} h</span></span>
                  <span v-if="net(b.totalHours) !== 0" class="mono tiny">Δ {{ net(b.totalHours) > 0 ? '+' : '' }}{{ net(b.totalHours).toFixed(1) }} h absorbed by agency (within 20% tolerance)</span>
                </span>
              </label>
            </fieldset>
            <p v-else class="muted">No eligible bundle matches this request.</p>
            <button class="primary swap" :disabled="!nameOk || !candidate" @click="resolve(false)">Approve Swap &amp; Generate Addendum</button>
          </section>
        </div>

        <section class="sheet sign">
          <span class="eyebrow">Client signature seal</span>
          <label class="namef">Full legal name
            <input v-model="name" autocomplete="name" placeholder="e.g. Tariq Mahmood" maxlength="80"></label>
          <div class="sigbox" :class="{ live: !!shown }" aria-live="polite">
            <p class="sig">{{ shown?.name || 'Your signature appears here' }}</p>
            <p class="mono seal-meta">{{ shown ? utcStamp(shown.signedAt) + ' · SHA-256 ' + shown.hash : need }}</p>
          </div>
          <div class="row"><button class="ghost" @click="copyLink">{{ copied ? 'Link copied' : 'Copy cross-device link' }}</button>
            <span class="muted">The seal prints on the legal addendum once you approve.</span></div>
        </section>
      </template>

      <section v-else-if="absorbed" class="sheet">
        <span class="eyebrow">{{ req.resolution === 'absorbed' ? 'Absorbed by agency' : 'Courtesy work' }}</span>
        <h2>No client sign-off required</h2>
        <p>The agency covers this {{ req.hours }} h request as goodwill at <span class="mono">Rs. 0</span>. Delivery dates are unchanged.</p>
      </section>
      <p v-if="notice" role="status" class="note ok">{{ notice }}</p>
      <p v-if="error" role="alert" class="note bad">{{ error }}</p>
    </template>
    <section v-else class="sheet"><h1>{{ latest ? 'No open requests' : 'Request unavailable' }}</h1>
      <p>{{ latest ? 'There are no requests awaiting client sign-off in this workspace.' : 'This request ID does not match a stored request.' }}</p>
      <RouterLink to="/login">Choose workspace →</RouterLink>
    </section>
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
.paper :is(h1, h2, p, blockquote, dl, dd, fieldset) { margin: 0; }
.mono, .serif { font-variant-numeric: tabular-nums; }
.mono { font-family: var(--mono); }
.serif { font-family: var(--serif); font-weight:700; }
.muted { color: var(--text-muted); font-size: 13px; }
.eyebrow { font: 500 11px/1.3 var(--mono); letter-spacing: .1em; text-transform: uppercase; color: var(--text-muted); }
.row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.spread { justify-content: space-between; }
.banner { display: flex; align-items: center; gap: 10px; padding: 9px 14px; font: 600 11px var(--mono); letter-spacing: .12em; border: 1px solid; }
.banner.ok { color: var(--success); border-color: var(--success); background: var(--bg-card-subtle); }
.banner.bad, .note.bad { color: var(--danger); border-color: var(--danger); background: var(--bg-card-subtle); }
.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--success); }
.bar { display: flex; gap: 16px; flex-wrap: wrap; }
.bar label { display: grid; gap: 4px; min-width: 0; flex: 1 1 220px; }
select, input:not([type=radio]) { min-height: 44px; width: 100%; padding: 8px 12px; border: 1px solid var(--border-hairline); border-radius: 2px; background: var(--bg-card-subtle); color: var(--text-primary); font: 14px "Plus Jakarta Sans", sans-serif; }
.sheet { background: var(--bg-card-subtle); border: 1px solid var(--border-hairline); border-top: 3px solid var(--text-primary); padding: clamp(16px, 2.4vw, 32px); display: grid; align-content: start; gap: 14px; position: relative; min-width: 0; }
h1 { font: 700 clamp(34px, 5vw, 60px)/1.04 var(--serif); letter-spacing: -.025em; text-wrap: balance; }
h1 em { font-style: normal; color: #F5F5F7; }
h2 { font: 700 clamp(26px, 3vw, 34px)/1.1 var(--serif); }
.id { font-size: 12px; color: var(--text-muted); }
.meta { color: var(--text-secondary); font-size: 12px; }
blockquote { border-left: 3px solid var(--border-strong); padding: 4px 0 4px 14px; font: 500 22px/1.35 var(--serif); color: var(--text-primary); white-space: pre-wrap; overflow-wrap: anywhere; }
.chip { display: inline-flex; flex-wrap: wrap; gap: 6px; align-items: center; padding: 4px 8px; border: 1px solid var(--border-hairline); background: var(--bg-canvas); font-size: 12px; }
.chip i { font: 600 9px var(--mono); letter-spacing: .08em; font-style: normal; padding: 1px 5px; border: 1.5px solid; transform: rotate(-2deg); }
.chip i.in { color: var(--success); } .chip i.out { color: var(--danger); }
.ripple { display: grid; gap: 4px; border-top: 1px solid var(--border-hairline); padding-top: 10px; }
.options { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; align-items: stretch; }
.opt.b { border: 2px solid var(--success); border-top-width: 4px; box-shadow: 0 14px 30px -20px rgba(0, 0, 0, .6); }
.price { font-size: clamp(44px, 6vw, 72px); line-height: 1; letter-spacing: -.03em; }
.opt.b .price { color: var(--success); }
.usd { color: var(--text-secondary); font-size: 13px; margin-top: -8px; }
.facts { display: grid; border-block: 1px solid var(--border-hairline); }
.facts div { display: flex; justify-content: space-between; gap: 12px; padding: 7px 0; }
.facts div + div { border-top: 1px solid var(--border-hairline); }
.facts dt { color: var(--text-muted); } .facts dd { text-align: right; font-size: 13px; overflow-wrap: anywhere; }
.stamp { position: absolute; top: 14px; right: 14px; transform: rotate(4deg); border: 2px solid #F5F5F7; background: #F5F5F7; color: #0D0D0F; padding: 3px 8px; font: 700 10px/1.2 var(--mono); letter-spacing: .12em; background: var(--bg-card-subtle); opacity: .92; }
.opt.b .eyebrow { max-width: calc(100% - 170px); }
fieldset { border: 0; padding: 0; display: grid; gap: 8px; min-width: 0; }
legend { padding-bottom: 6px; font: 500 11px var(--mono); letter-spacing: .08em; text-transform: uppercase; color: var(--text-muted); }
fieldset label { display: flex; gap: 10px; padding: 10px 12px; border: 1px solid var(--border-hairline); background: var(--bg-canvas); cursor: pointer; transition: border-color .15s, background-color .15s; }
fieldset label.on { border-color: var(--success); background: var(--bg-card-subtle); box-shadow: inset 3px 0 0 var(--success); }
fieldset input { accent-color: var(--success); width: auto; min-height: 0; margin-top: 4px; }
.bundle { display: grid; gap: 3px; min-width: 0; }
.calc { font-size: 12.5px; } .plus { color: var(--success); } .minus { color: var(--warning); }
.item { font-size: 13px; color: var(--text-secondary); } .tiny { font-size: 11px; color: var(--text-muted); }
button { min-height: 48px; padding: 10px 18px; border: 1px solid var(--text-primary); border-radius: 2px; background: transparent; color: var(--text-primary); font: 700 13px "Plus Jakarta Sans", sans-serif; cursor: pointer; }
@media (prefers-reduced-motion: no-preference) { button { transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease, transform 150ms ease, box-shadow 150ms ease; } }
button:active:not(:disabled) { transform: translateY(0); }
button:disabled { opacity: .4; cursor: not-allowed; }
button.primary { background: var(--text-primary); color: var(--bg-canvas); }
@media (hover: hover) {
  button:not(:disabled):hover { background: var(--bg-elevated); border-color: #52525B; color: var(--text-primary); }
  button.primary:not(:disabled):hover, button.swap:not(:disabled):hover { background: #FFFFFF; border-color: #FFFFFF; color: #0D0D0F; box-shadow: 0 0 0 1px #FFFFFF, 0 4px 12px rgba(255,255,255,.12); transform: translateY(-1px); }
  button.primary:not(:disabled):active, button.swap:not(:disabled):active { transform: translateY(0); box-shadow: none; }
}
button.swap { background: var(--success); border-color: var(--success); }
.opt > button { margin-top: auto; }
@media (hover: hover) { button.ghost:not(:disabled):hover { background: #1E1E24; color: var(--text-primary); } }
.sign { gap: 12px; }
.namef { display: grid; gap: 4px; font-weight: 600; max-width: 420px; }
.sigbox { border: 1px solid var(--border-hairline); border-bottom: 2px solid var(--text-primary); background: var(--bg-canvas); padding: 14px 18px 10px; display: grid; gap: 4px; }
.sigbox.live { border-color: var(--border-focus); border-bottom-color: var(--border-focus); }
.sig { font: italic 400 clamp(32px, 4.4vw, 52px)/1.1 var(--signature); color: var(--border-focus); overflow-wrap: anywhere; }
.sigbox:not(.live) .sig { color: var(--text-muted); font-size: 28px; }
.seal-meta { font-size: 11px; color: var(--text-muted); overflow-wrap: anywhere; }
.receipt { border-top-color: var(--success); }
.receipt .stamp { font-size: 12px; padding: 5px 12px; }
.note { padding: 10px 14px; border: 1px solid; }
.note.ok { color: var(--success); border-color: var(--success); background: var(--bg-card-subtle); }
a { color: var(--border-focus); }
@media (max-width: 760px) { .options { grid-template-columns: 1fr; } .opt.b .eyebrow { max-width: none; padding-top: 28px; } }
@keyframes srStamp { from { transform: scale(1.05); opacity: 0; } to { transform: scale(1); opacity: 1; } }
@media (prefers-reduced-motion: no-preference) { .receipt .sigbox { animation: srStamp 240ms ease-out both; } }
@media (prefers-reduced-motion: reduce) { .paper * { transition: none !important; animation: none !important; } }
</style>
