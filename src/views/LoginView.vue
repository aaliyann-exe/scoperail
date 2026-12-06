<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useScopeStore } from '@/stores/scopeStore'
import type { PersonaRole, ProjectId } from '@/types/scope'
import { money, openRequests, projects } from '@/components/portal/workspace'

const store = useScopeStore()
const router = useRouter()
const route = useRoute()
const DEMO = { email: 'aaliyan@kinetix.pk', pass: 'demo2026' }
const role = ref<PersonaRole>(store.persona)
const email = ref('')
const pass = ref('')
const submitted = ref(false)

const rescuedBy = computed(() => (Object.keys(projects) as ProjectId[]).map(id => ({
  id, name: projects[id],
  pkr: store.requests.filter(r => r.projectId === id && ['swapped', 'paid-approved'].includes(r.resolution)).reduce((s, r) => s + r.burnPkr, 0),
})))
const activeClauses = computed(() => store.clauses.filter(c => c.included).length)
const avgMargin = computed(() => {
  const done = store.requests.filter(r => ['swapped', 'paid-approved'].includes(r.resolution))
  const rows = done.length ? done : store.requests
  return rows.length ? rows.reduce((s, r) => s + r.projectedMarginPct, 0) / rows.length : 0
})
const plans = [
  { name: 'Boutique Studio', price: 'PKR 18k/mo', roi: 'Pays for itself on the first blocked 6-hour change order.' },
  { name: 'Delivery Agency', price: 'PKR 45k/mo', roi: 'One recovered 20-hour request covers a full year of seats.' },
  { name: 'Retainer Desk', price: 'Custom', roi: 'Margin floors and sign-off trails across every client retainer.' },
]
const errors = computed(() => {
  const out: { email?: string; pass?: string } = {}
  const e = email.value.trim()
  if (!e) out.email = 'Enter your workspace email.'
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) out.email = 'Use a full address, like name@agency.pk.'
  if (!pass.value) out.pass = 'Enter your passcode.'
  return out
})
const target = computed(() => {
  const r = route.query.redirect
  return typeof r === 'string' && /^\/(?!\/)/.test(r) ? r : ''
})
function go(mail: string, persona: PersonaRole) {
  const s = store as any
  if ('signIn' in s && typeof s.signIn === 'function') s.signIn(mail, persona)
  else store.setPersona(persona)
  if (target.value) return void router.push(target.value)
  const project = store.selectedRequest?.projectId
  if (persona === 'agency-pm') return void router.push({ path: '/', query: project ? { project } : {} })
  const first = openRequests(store.requests, project)[0] ?? openRequests(store.requests)[0]
  if (first) store.selectRequest(first.id)
  void router.push({ path: '/portal/' + encodeURIComponent(first?.id ?? 'latest'), query: first ? { project: first.projectId } : {} })
}
function submit() {
  submitted.value = true
  if (errors.value.email || errors.value.pass) return
  go(email.value.trim(), role.value)
}
function fill() { email.value = DEMO.email; pass.value = DEMO.pass }
function demo(persona: PersonaRole) { role.value = persona; fill(); go(DEMO.email, persona) }
</script>

<template>
  <div class="paper login">
    <section class="broadsheet" aria-labelledby="pitch">
      <header class="mast"><span>SCOPERAIL</span><span>AGENCY MARGIN FIREWALL</span><span>EST. 2026</span></header>
      <h1 id="pitch">Stop donating 18% of every sprint to <em>“ek chota sa change.”</em></h1>
      <p class="dek">ScopeRail reads every WhatsApp ask against the signed SOW, prices the damage in hours and rupees, and hands the client a one-click paid order or a zero-cost swap.</p>

      <dl class="proof" aria-label="Live proof from this workspace">
        <div><dt>PKR rescued</dt><dd>{{ money(store.rescuedBurnPkr) }}</dd>
          <dd class="split"><span v-for="p in rescuedBy" :key="p.id">{{ p.name }} {{ money(p.pkr) }}</span></dd></div>
        <div><dt>Clauses defended</dt><dd>{{ activeClauses }}</dd><dd class="split"><span>active in signed SOWs</span></dd></div>
        <div><dt>Avg margin protected</dt><dd>{{ avgMargin.toFixed(1) }}%</dd><dd class="split"><span>across resolved requests</span></dd></div>
      </dl>

      <table class="plans">
        <caption>Worth buying tomorrow</caption>
        <thead><tr><th scope="col">Plan</th><th scope="col">Price</th><th scope="col">Why it pays</th></tr></thead>
        <tbody><tr v-for="p in plans" :key="p.name"><th scope="row">{{ p.name }}</th><td>{{ p.price }}</td><td>{{ p.roi }}</td></tr></tbody>
      </table>
    </section>

    <section class="ledger">
      <form novalidate @submit.prevent="submit" aria-labelledby="signin">
        <p class="eyebrow">Workspace access</p>
        <h2 id="signin">Sign in to the desk</h2>

        <fieldset class="personas">
          <legend>Sign in as</legend>
          <label :class="{ on: role === 'agency-pm' }"><input v-model="role" type="radio" name="persona" value="agency-pm"><span><b>Agency Delivery PM</b><small>Owns the firewall desk</small></span></label>
          <label :class="{ on: role === 'client' }"><input v-model="role" type="radio" name="persona" value="client"><span><b>Client Approver</b><small>Signs change orders</small></span></label>
        </fieldset>

        <label class="field">Workspace email
          <input v-model="email" type="email" autocomplete="username" placeholder="name@agency.pk" :aria-invalid="submitted && !!errors.email" aria-describedby="e-err">
          <span id="e-err" class="err" role="alert">{{ submitted ? errors.email : '' }}</span></label>
        <label class="field">Passcode
          <input v-model="pass" type="password" autocomplete="current-password" :aria-invalid="submitted && !!errors.pass" aria-describedby="p-err">
          <span id="p-err" class="err" role="alert">{{ submitted ? errors.pass : '' }}</span></label>
        <button type="button" class="link" @click="fill">Fill demo credentials</button>

        <button class="cta">{{ role === 'agency-pm' ? 'Enter Firewall Desk' : 'Open Client Sign-Off' }}</button>
        <div class="or"><span>or jump straight in</span></div>
        <div class="demos">
          <button type="button" @click="demo('agency-pm')">Demo as Agency PM</button>
          <button type="button" @click="demo('client')">Demo as Client Approver</button>
        </div>
        <p v-if="target" class="muted mono">After sign-in → {{ target }}</p>
      </form>
    </section>
  </div>
</template>

<style scoped>
.paper {
  --bg-canvas: #F4F1EA; --bg-card-subtle: #FCFBF8; --bg-well: #ECE7DC; --text-primary: #161513; --text-secondary: #4E4A43;
  --text-muted: #756E63; --border-hairline: #D6CFC1; --border-focus: #1D4E89; --accent: #C83E2B; --success: #1B6B4A;
  --serif: "Instrument Serif", Georgia, serif; --mono: "JetBrains Mono", Consolas, monospace;
  color-scheme: light; background: var(--bg-canvas); color: var(--text-primary); min-height: 100%;
  font: 14px/1.55 "Plus Jakarta Sans", sans-serif;
}
.paper * { box-sizing: border-box; }
.paper :focus-visible { outline: 2px solid var(--border-focus); outline-offset: 2px; }
.login { display: grid; grid-template-columns: 58fr 42fr; min-height: calc(100dvh - 48px); }
.broadsheet { padding: clamp(24px, 5vw, 72px); display: grid; align-content: start; gap: 28px; border-right: 1px solid var(--border-hairline); min-width: 0; }
.mast { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; border-block: 2px solid var(--text-primary); padding: 8px 0; font: 500 11px/1 var(--mono); letter-spacing: .14em; }
h1 { margin: 0; font: 400 clamp(40px, 5.6vw, 84px)/1 var(--serif); letter-spacing: -.03em; text-wrap: balance; }
h1 em { color: var(--accent); font-style: italic; }
.dek { margin: 0; max-width: 56ch; color: var(--text-secondary); font-size: 16px; text-wrap: pretty; }
.proof { margin: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border-block: 1px solid var(--text-primary); }
.proof > div { padding: 14px 16px 14px 0; display: grid; align-content: start; gap: 4px; min-width: 0; }
.proof > div + div { padding-left: 16px; border-left: 1px solid var(--border-hairline); }
dt { font: 500 10px/1.2 var(--mono); letter-spacing: .1em; text-transform: uppercase; color: var(--text-muted); }
dd { margin: 0; }
dd:not(.split) { font: 400 clamp(26px, 2.8vw, 38px)/1.1 var(--serif); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.split { display: grid; font: 11px/1.4 var(--mono); color: var(--text-muted); font-variant-numeric: tabular-nums; }
.plans { width: 100%; border-collapse: collapse; }
caption { text-align: left; font: 400 26px/1.2 var(--serif); padding-bottom: 8px; }
.plans th, .plans td { padding: 10px 12px 10px 0; border-bottom: 1px solid var(--border-hairline); text-align: left; vertical-align: top; }
.plans thead th { font: 500 10px var(--mono); letter-spacing: .1em; text-transform: uppercase; color: var(--text-muted); border-bottom-color: var(--text-primary); }
.plans tbody th { font-weight: 600; white-space: nowrap; }
.plans td:nth-child(2) { font: 500 13px var(--mono); white-space: nowrap; }
.plans td:last-child { color: var(--text-secondary); }
.ledger { display: grid; align-items: center; padding: clamp(24px, 4vw, 56px); background: var(--bg-well); min-width: 0; }
form { display: grid; gap: 14px; background: var(--bg-card-subtle); border: 1px solid var(--border-hairline); border-top: 3px solid var(--text-primary); padding: clamp(20px, 3vw, 36px); box-shadow: 0 1px 0 var(--border-hairline), 0 12px 28px -18px rgba(22, 21, 19, .35); max-width: 480px; width: 100%; justify-self: center; }
.eyebrow { margin: 0; font: 500 11px var(--mono); letter-spacing: .12em; text-transform: uppercase; color: var(--text-muted); }
h2 { margin: -8px 0 0; font: 400 34px/1.1 var(--serif); }
fieldset { border: 0; padding: 0; margin: 0; display: grid; gap: 8px; min-width: 0; }
legend { padding: 0 0 6px; font: 500 11px var(--mono); letter-spacing: .1em; text-transform: uppercase; color: var(--text-muted); }
.personas label { display: flex; gap: 10px; align-items: center; padding: 10px 12px; border: 1px solid var(--border-hairline); background: var(--bg-canvas); cursor: pointer; transition: border-color .15s, background-color .15s; }
.personas label.on { border-color: var(--text-primary); background: var(--bg-card-subtle); box-shadow: inset 3px 0 0 var(--accent); }
.personas span { display: grid; }
.personas small { color: var(--text-muted); font-size: 12px; }
.personas input { accent-color: var(--accent); }
.field { display: grid; gap: 4px; font-weight: 600; font-size: 13px; }
input[type=email], input[type=password] { width: 100%; min-height: 44px; padding: 8px 12px; border: 1px solid var(--border-hairline); border-radius: 2px; background: var(--bg-canvas); color: var(--text-primary); font: 400 15px var(--mono); }
input[aria-invalid=true] { border-color: var(--accent); }
.err { min-height: 18px; color: var(--accent); font: 500 12px var(--mono); }
.link { justify-self: start; border: 0; background: none; color: var(--border-focus); font: 500 12px var(--mono); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; padding: 4px 0; margin-top: -8px; }
.cta { min-height: 48px; border: 0; border-radius: 2px; background: var(--text-primary); color: var(--bg-canvas); font: 700 14px "Plus Jakarta Sans", sans-serif; letter-spacing: .02em; cursor: pointer; transition: transform .12s ease-out, background-color .15s; }
.cta:hover { background: var(--accent); }
.cta:active, .demos button:active { transform: scale(.97); }
.or { display: flex; align-items: center; gap: 10px; color: var(--text-muted); font: 11px var(--mono); text-transform: uppercase; letter-spacing: .08em; }
.or::before, .or::after { content: ""; flex: 1; border-top: 1px solid var(--border-hairline); }
.demos { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.demos button { min-height: 44px; border: 1px solid var(--text-primary); border-radius: 2px; background: transparent; color: var(--text-primary); font: 600 13px "Plus Jakarta Sans", sans-serif; cursor: pointer; transition: transform .12s ease-out, background-color .15s; }
.demos button:hover { background: var(--bg-well); }
.muted { margin: 0; color: var(--text-muted); font-size: 12px; }
@media (max-width: 880px) {
  .login { grid-template-columns: 1fr; }
  .broadsheet { border-right: 0; border-bottom: 1px solid var(--border-hairline); }
  .proof { grid-template-columns: 1fr; }
  .proof > div + div { padding-left: 0; border-left: 0; border-top: 1px solid var(--border-hairline); }
  .plans th, .plans td { display: block; padding: 2px 0; border: 0; }
  .plans tr { display: block; padding: 10px 0; border-bottom: 1px solid var(--border-hairline); }
  .plans thead { display: none; }
  .demos { grid-template-columns: 1fr; }
}
@media (prefers-reduced-motion: reduce) { .paper * { transition: none !important; } }
</style>
