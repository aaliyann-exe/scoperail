<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useScopeStore } from '@/stores/scopeStore'
import type { PersonaRole, ProjectId } from '@/types/scope'
import { money, openRequests, projects } from '@/components/portal/workspace'
import { useCountUp } from '@/utils/useCountUp'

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
const rescuedAnim = useCountUp(() => store.rescuedBurnPkr)
const clausesAnim = useCountUp(() => activeClauses.value)
const marginAnim = useCountUp(() => avgMargin.value)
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
const root = ref<HTMLElement | null>(null)
let raf = 0, tx = 0, ty = 0, cx = 0, cy = 0
function tick() {
  cx += (tx - cx) * 0.08; cy += (ty - cy) * 0.08
  root.value?.style.setProperty('--mx', cx.toFixed(2)); root.value?.style.setProperty('--my', cy.toFixed(2))
  raf = Math.abs(tx - cx) > 0.001 || Math.abs(ty - cy) > 0.001 ? requestAnimationFrame(tick) : 0
}
function onMouseMove(e: MouseEvent) {
  tx = (e.clientX / window.innerWidth - 0.5) * 2; ty = (e.clientY / window.innerHeight - 0.5) * 2
  if (!raf) raf = requestAnimationFrame(tick)
}
onMounted(() => { if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) window.addEventListener('mousemove', onMouseMove, { passive: true }) })
onBeforeUnmount(() => { window.removeEventListener('mousemove', onMouseMove); cancelAnimationFrame(raf) })
function fill() { email.value = DEMO.email; pass.value = DEMO.pass }
function demo(persona: PersonaRole) { role.value = persona; fill(); go(DEMO.email, persona) }
</script>

<template>
  <div ref="root" class="paper login">
    <div class="parallax" aria-hidden="true"><i class="grid-dots"></i><i class="glow"></i></div>
    <section class="broadsheet" aria-labelledby="pitch">
      <header class="mast sr-r" style="--i:0"><span class="mast-brand"><img class="mast-logo" src="/favicon.svg" alt="" width="20" height="20" aria-hidden="true" />SCOPERAIL</span><span>AGENCY MARGIN FIREWALL</span><span>EST. 2026</span></header>
      <h1 id="pitch" class="sr-r" style="--i:1">Stop donating 18% of every sprint to <em>“ek chota sa change.”</em></h1>
      <p class="dek sr-r" style="--i:2">ScopeRail reads every WhatsApp ask against the signed SOW, prices the damage in hours and rupees, and hands the client a one-click paid order or a zero-cost swap.</p>

      <dl class="proof sr-r" style="--i:3" aria-label="Live proof from this workspace">
        <div><dt>PKR rescued</dt><dd>{{ money(Math.round(rescuedAnim)) }}</dd>
          <dd class="split"><span v-for="p in rescuedBy" :key="p.id">{{ p.name }} {{ money(p.pkr) }}</span></dd></div>
        <div><dt>Clauses defended</dt><dd>{{ Math.round(clausesAnim) }}</dd><dd class="split"><span>active in signed SOWs</span></dd></div>
        <div><dt>Avg margin protected</dt><dd>{{ marginAnim.toFixed(1) }}%</dd><dd class="split"><span>across resolved requests</span></dd></div>
      </dl>

      <table class="plans sr-r" style="--i:4">
        <caption>Worth buying tomorrow</caption>
        <thead><tr><th scope="col">Plan</th><th scope="col">Price</th><th scope="col">Why it pays</th></tr></thead>
        <tbody><tr v-for="p in plans" :key="p.name"><th scope="row">{{ p.name }}</th><td>{{ p.price }}</td><td>{{ p.roi }}</td></tr></tbody>
      </table>
    </section>

    <section class="ledger sr-r" style="--i:5">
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
  --mono: "JetBrains Mono", Consolas, monospace;
  color-scheme: dark; background: var(--bg-canvas); color: var(--text-primary); min-height: 100%;
  font: 14px/1.55 "Plus Jakarta Sans", sans-serif;
}
.paper * { box-sizing: border-box; }
.paper :focus-visible { outline: 2px solid var(--border-focus); outline-offset: 2px; }
.login { position: relative; isolation: isolate; overflow: hidden; display: grid; grid-template-columns: 58fr 42fr; min-height: calc(100dvh - 48px); --mx: 0; --my: 0; }
.parallax { position: absolute; inset: -24px; z-index: -1; pointer-events: none; }
.grid-dots { position: absolute; inset: 0; background-image: radial-gradient(circle, rgba(244,244,247,.10) 1px, transparent 1.5px); background-size: 32px 32px; transform: translate(calc(var(--mx) * -12px), calc(var(--my) * -12px)); -webkit-mask-image: radial-gradient(ellipse at 40% 35%, #000 20%, transparent 75%); mask-image: radial-gradient(ellipse at 40% 35%, #000 20%, transparent 75%); }
.glow { position: absolute; width: 640px; height: 640px; left: 18%; top: 4%; border-radius: 50%; background: radial-gradient(circle, rgba(228,228,231,.07), transparent 65%); transform: translate(calc(var(--mx) * 12px), calc(var(--my) * 12px)); }
@keyframes srReveal { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: no-preference) { .sr-r { animation: srReveal 400ms cubic-bezier(0.16, 1, 0.3, 1) both; animation-delay: calc(var(--i) * 60ms); } }
.broadsheet { padding: clamp(28px, 5vw, 80px); display: grid; align-content: start; gap: 32px; border-right: 1px solid var(--border-hairline); min-width: 0; }
.mast-brand { display: inline-flex; align-items: center; gap: 8px; }
.mast-logo { display: block; width: 20px; height: 20px; border-radius: 5px; flex-shrink: 0; }
.mast { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; border-block: 2px solid var(--text-primary); padding: 8px 0; font: 500 11px/1 var(--mono); letter-spacing: .14em; }
h1 { margin: 0; font: 700 clamp(40px, 5.6vw, 84px)/1 var(--serif); letter-spacing: -.03em; text-wrap: balance; }
h1 em { position: relative; color: #F5F5F7; font-style: normal; padding-bottom: 2px; }
h1 em::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 1px; background: var(--border-strong); transform-origin: left; }
@keyframes srLineUp { from { opacity: 0; transform: translateY(0.6em); } to { opacity: 1; transform: none; } }
@keyframes srSweep { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@media (prefers-reduced-motion: no-preference) {
  h1.sr-r { animation: srLineUp 480ms cubic-bezier(0.16, 1, 0.3, 1) both; animation-delay: 60ms; }
  h1 em::after { animation: srSweep 600ms cubic-bezier(0.16, 1, 0.3, 1) 520ms both; }
}
.dek { margin: 0; max-width: 56ch; color: var(--text-secondary); font-size: 16px; text-wrap: pretty; }
.proof { margin: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border-block: 1px solid var(--text-primary); }
.proof > div { padding: 14px 16px 14px 0; display: grid; align-content: start; gap: 4px; min-width: 0; }
.proof > div + div { padding-left: 16px; border-left: 1px solid var(--border-hairline); }
dt { font: 500 10px/1.2 var(--mono); letter-spacing: .1em; text-transform: uppercase; color: var(--text-muted); }
dd { margin: 0; }
dd:not(.split) { font: 700 clamp(26px, 2.8vw, 38px)/1.1 var(--serif); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.split { display: grid; font: 11px/1.4 var(--mono); color: var(--text-muted); font-variant-numeric: tabular-nums; }
.plans { width: 100%; border-collapse: collapse; }
caption { text-align: left; font: 700 26px/1.2 var(--serif); padding-bottom: 8px; }
.plans th, .plans td { padding: 10px 12px 10px 0; border-bottom: 1px solid var(--border-hairline); text-align: left; vertical-align: top; }
.plans thead th { font: 500 10px var(--mono); letter-spacing: .1em; text-transform: uppercase; color: var(--text-muted); border-bottom-color: var(--text-primary); }
.plans tbody th { font-weight: 600; white-space: nowrap; }
.plans td:nth-child(2) { font: 500 13px var(--mono); white-space: nowrap; }
.plans td:last-child { color: var(--text-secondary); }
.ledger { display: grid; align-items: center; padding: clamp(24px, 4vw, 56px); background: var(--bg-well); min-width: 0; }
form { display: grid; gap: 14px; background: var(--bg-card-subtle); border: 1px solid var(--border-hairline); border-top: 3px solid var(--text-primary); padding: clamp(20px, 3vw, 36px); box-shadow: 0 1px 0 var(--border-hairline), 0 12px 28px -18px rgba(22, 21, 19, .35); max-width: 480px; width: 100%; justify-self: center; }
.eyebrow { margin: 0; font: 500 11px var(--mono); letter-spacing: .12em; text-transform: uppercase; color: var(--text-muted); }
h2 { margin: -8px 0 0; font: 700 34px/1.1 var(--serif); }
fieldset { border: 0; padding: 0; margin: 0; display: grid; gap: 8px; min-width: 0; }
legend { padding: 0 0 6px; font: 500 11px var(--mono); letter-spacing: .1em; text-transform: uppercase; color: var(--text-muted); }
.personas label { display: flex; gap: 10px; align-items: center; padding: 10px 12px; border: 1px solid var(--border-hairline); background: var(--bg-canvas); cursor: pointer; transition: border-color .15s, background-color .15s; }
.personas label.on { border-color: var(--text-primary); background: var(--bg-card-subtle); box-shadow: inset 3px 0 0 var(--accent); }
.personas span { display: grid; }
.personas small { color: var(--text-muted); font-size: 12px; }
.personas input { accent-color: var(--accent); }
.field { display: grid; gap: 4px; font-weight: 600; font-size: 13px; }
input[type=email], input[type=password] { width: 100%; min-height: 44px; padding: 8px 12px; border: 1px solid var(--border-hairline); border-radius: 2px; background: var(--bg-canvas); color: var(--text-primary); font: 400 15px var(--mono); }
input[aria-invalid=true] { border-color: var(--danger); }
.err { min-height: 18px; color: var(--danger); font: 500 12px var(--mono); }
.link { justify-self: start; border: 0; background: none; color: var(--border-focus); font: 500 12px var(--mono); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; padding: 4px 0; margin-top: -8px; }
.cta { min-height: 48px; border: 0; border-radius: 2px; background: #F5F5F7; color: #0D0D0F; border: 1px solid #F5F5F7; font: 700 14px "Plus Jakarta Sans", sans-serif; letter-spacing: .02em; cursor: pointer; }
@media (prefers-reduced-motion: no-preference) { .cta, .demos button, .link { transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease, transform 150ms ease, box-shadow 150ms ease; } }
@media (hover: hover) { .cta:not(:disabled):hover { background: #FFFFFF; border-color: #FFFFFF; color: #0D0D0F; box-shadow: 0 0 0 1px #FFFFFF, 0 4px 12px rgba(255,255,255,.12); transform: translateY(-1px); } .cta:active { transform: translateY(0); box-shadow: none; } .link:hover { color: var(--text-primary); } }
.or { display: flex; align-items: center; gap: 10px; color: var(--text-muted); font: 11px var(--mono); text-transform: uppercase; letter-spacing: .08em; }
.or::before, .or::after { content: ""; flex: 1; border-top: 1px solid var(--border-hairline); }
.demos { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.demos button { min-height: 44px; border: 1px solid var(--text-primary); border-radius: 2px; background: transparent; color: var(--text-primary); font: 600 13px "Plus Jakarta Sans", sans-serif; cursor: pointer; }
@media (hover: hover) { .demos button:hover { background: var(--bg-elevated); border-color: #52525B; color: var(--text-primary); } }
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
@media (prefers-reduced-motion: reduce) { .paper * { transition: none !important; } .grid-dots, .glow { transform: none; } }
</style>
