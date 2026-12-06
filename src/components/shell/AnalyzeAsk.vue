<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ScanLine, X, ArrowRight } from 'lucide-vue-next'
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
  <div class="tile-head"><h2 id="ask-title"><ScanLine/>Analyze ask</h2><button aria-label="Close" :disabled="pending" @click="emit('close')"><X :size="18"/></button></div>
  <form @submit.prevent="add"><fieldset :disabled="pending">
    <div class="form-pair"><label>Project<select v-model="projectId"><option v-for="(v,k) in projects" :key="k" :value="k">{{v}}</option></select></label><label>Channel<select v-model="channel"><option v-for="(v,k) in channels" :key="k" :value="k">{{v}}</option></select></label></div>
    <div class="tone-field"><small>Reply tone</small><div class="tone-tabs" role="group" aria-label="Reply tone"><button v-for="(l,k) in tones" :key="k" type="button" :aria-pressed="tone===k" @click="tone=k">{{l}}</button></div></div>
    <label>Client message<textarea v-model="message" autofocus maxlength="12000" required rows="4" placeholder="Paste the original English or Roman Urdu message…"/></label>
    <div class="presets"><small>Try a preset</small><button v-for="p in presets" :key="p.project" type="button" @click="projectId=p.project;channel=p.channel;message=p.message">{{p.label}}</button></div>
    <section v-if="preview" class="preview"><h3>Live analysis</h3><strong>{{preview.hours}}h · PKR {{money(preview.burnPkr)}}</strong><p>{{preview.clauseIds.join(' · ') || 'No matching SOW clause'}}</p><p>{{preview.moduleIds.map(id=>store.modules.find(m=>m.id===id)?.name).join(' · ')}}</p></section>
    <p v-if="error" role="alert">{{error}}</p><button class="primary submit" :disabled="!preview || pending">{{pending?'Analyzing…':'Add to ledger'}}<ArrowRight :size="15"/></button>
  </fieldset></form></dialog></template>
