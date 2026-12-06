<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { X, ArrowRight } from 'lucide-vue-next'
import { analyzeRequest } from '@/utils/scopeEngine'
import { useScopeStore } from '@/stores/scopeStore'
import type { DiplomaticTone, ProjectId, RequestChannel } from '@/types/scope'
import { channels, projects, money } from './deskModel'
const props=defineProps<{project:ProjectId}>()
const emit=defineEmits<{close:[];added:[id:string]}>()
const store=useScopeStore()
const dialog=ref<HTMLDialogElement>()
const projectId=ref(props.project), channel=ref<RequestChannel>('whatsapp'), message=ref(''), tone=ref<DiplomaticTone>('warm')
const tones={warm:'Warm',neutral:'Neutral',firm:'Firm'}
const pending=ref(false), error=ref('')
const presets=[
  {project:'finpay',channel:'whatsapp',label:'Chota sa export',message:'Bhai ek chota sa CSV export button bas add kar dein, quick hi hai na? Kal subah tak chahiye.'},
  {project:'finpay',channel:'whatsapp',label:'OTP login',message:'Yaar login pe OTP bhi laga do, jaldi — bas SMS verification hi to hai.'},
  {project:'finpay',channel:'whatsapp',label:'Split payout',message:'Yaar checkout pe JazzCash split payout bhi add kar do Friday demo se pehle.'},
  {project:'medcare',channel:'email',label:'Prescription PDF',message:'Could we add a watermark and a download button to the prescription PDF before the clinic pilot?'},
  {project:'zayka',channel:'slack',label:'Rider tracking',message:'Dispatch ko live location map chahiye. Can you show where each rider is on the dashboard?'},
] as const
const input=computed(()=>({projectId:projectId.value,channel:channel.value,message:message.value.trim(),tone:tone.value}))
const preview=computed(()=>input.value.message?analyzeRequest(input.value,store):null)
async function add(){
  if(pending.value || !preview.value) return
  pending.value=true; error.value=''
  try { const r=await store.analyzeAndAddRequest(input.value); emit('added',r.id) }
  catch(e){error.value=e instanceof Error?e.message:'Analysis failed. Try again.'}
  finally{pending.value=false}
}
onMounted(()=>dialog.value?.showModal())
</script>
<template><dialog ref="dialog" class="sr-modal ask-dialog" aria-labelledby="ask-title" @cancel.prevent="!pending && emit('close')">
  <div class="tile-head"><h2 id="ask-title"><span class="kick">NEW ENTRY · INTAKE</span><span class="ttl">Analyze a client ask</span></h2><button aria-label="Close" :disabled="pending" @click="emit('close')"><X :size="18"/></button></div>
  <form @submit.prevent="add"><fieldset :disabled="pending">
    <div class="form-pair"><label>Project<select v-model="projectId"><option v-for="(v,k) in projects" :key="k" :value="k">{{v}}</option></select></label><label>Channel<select v-model="channel"><option v-for="(v,k) in channels" :key="k" :value="k">{{v}}</option></select></label></div>
    <div class="tone-field"><small>Reply tone</small><div class="tone-tabs" role="group" aria-label="Reply tone"><button v-for="(l,k) in tones" :key="k" type="button" :aria-pressed="tone===k" @click="tone=k">{{l}}</button></div></div>
    <label>Client message, verbatim<textarea v-model="message" autofocus maxlength="12000" required rows="4" placeholder="Paste the client’s message as sent — English or Roman Urdu (e.g. “bas chota sa add kar dein”)…"/></label>
    <div class="presets"><small>Try a real-world ask</small><button v-for="p in presets" :key="p.project" type="button" @click="projectId=p.project;channel=p.channel;message=p.message">{{p.label}}</button></div>
    <section v-if="preview" class="preview"><h3>Ledger entry preview</h3><strong>{{preview.hours}}h · PKR {{money(preview.burnPkr)}}</strong><p>{{preview.clauseIds.join(' · ') || 'No matching SOW clause'}}</p><p>{{preview.moduleIds.map(id=>store.modules.find(m=>m.id===id)?.name).join(' · ')}}</p></section>
    <p v-if="error" role="alert">{{error}}</p><button class="primary submit" :disabled="!preview || pending">{{pending?'Analyzing…':'File to ledger'}}<ArrowRight :size="15"/></button>
  </fieldset></form></dialog></template>
<style scoped>
.ask-dialog{border:1px solid var(--text-primary);border-radius:2px;box-shadow:6px 6px 0 var(--text-primary);background:var(--bg-card-subtle)}
.ask-dialog::backdrop{background:color-mix(in srgb,var(--text-primary) 45%,transparent)}
.tile-head{background:var(--bg-canvas);border-bottom:1px solid var(--text-primary)}
.tile-head h2{display:flex;flex-direction:column;align-items:flex-start;gap:0}
.kick{font:500 .64rem var(--mono);letter-spacing:.12em;color:var(--accent)}
.ttl{font:700 1.45rem/1.15 var(--serif)}
.presets{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.presets small{width:100%;font:500 .64rem var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--text-muted)}
.presets button{padding:4px 10px;border:1px solid var(--accent);background:color-mix(in srgb,var(--accent) 8%,var(--bg-card-subtle));color:var(--text-primary);font:500 .74rem var(--mono);border-radius:2px;cursor:pointer;}
@media(hover:hover){.presets button:hover{background:#1E1E24;border-color:var(--text-primary)}}
.presets button:active{transform:translateY(0)}
.preview{border:1px solid var(--border-hairline);background:var(--bg-well);padding:10px 12px}
.preview h3{font:500 .64rem var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--text-muted);margin:0 0 4px}
.preview strong{font:700 1.5rem var(--serif);color:var(--success)}
.submit,.ask-dialog button.primary{background:var(--text-primary);color:var(--bg-canvas);border-radius:2px}
@media(prefers-reduced-motion:reduce){.presets button{transition:none}}
@media(prefers-reduced-motion:no-preference){.presets button{transition:background-color 150ms ease,border-color 150ms ease,color 150ms ease,transform 150ms ease,box-shadow 150ms ease}}
</style>
