<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Copy, ArrowUpRight, Check, Pencil, X, Link2 } from 'lucide-vue-next'
import { useScopeStore } from '@/stores/scopeStore'
import { generateDiplomaticReply } from '@/utils/scopeEngine'
import { matchSwaps } from '@/utils/swapMatcher'
import type { ClientRequest, DiplomaticTone } from '@/types/scope'
import { channels, projects, dateLabel, statusOf, statusColor } from './deskModel'
const props=defineProps<{row:ClientRequest|null}>()
const store=useScopeStore()
const tone=ref<DiplomaticTone>('warm')
const tones={warm:'Warm',neutral:'Neutral',firm:'Firm'}
const copied=ref('')
const editing=ref(false), draft=ref(''), saving=ref(false), actionError=ref('')
const canEdit=computed(()=>props.row?.resolution==='open')
function startEdit(){if(!props.row) return;draft.value=props.row.message;actionError.value='';editing.value=true}
async function saveEdit(){
  const row=props.row, message=draft.value.trim()
  if(!row||saving.value||!message) return
  if(message===row.message){editing.value=false;return}
  saving.value=true;actionError.value=''
  try{await store.updateRequestInline(row.id,{message});editing.value=false}
  catch(e){actionError.value=e instanceof Error?e.message:'Edit failed. Try again.'}
  finally{saving.value=false}
}
const bestSwap=computed(()=>props.row?.resolution==='open'?store.swapCandidates(props.row.id)[0]:undefined)
function approve(){if(!props.row) return;actionError.value='';try{store.approvePaidChangeOrder(props.row.id)}catch(e){actionError.value=e instanceof Error?e.message:String(e)}}
function swap(){if(!props.row||!bestSwap.value) return;actionError.value='';try{store.executeZeroCostSwap(props.row.id,bestSwap.value.itemIds)}catch(e){actionError.value=e instanceof Error?e.message:String(e)}}
const bundles=computed(()=>props.row?.resolution==='open'?matchSwaps(props.row,store.backlog):[])
const reply=computed(()=>props.row?generateDiplomaticReply(props.row,tone.value,bundles.value):'')
const citations=computed(()=>store.clauses.filter(c=>props.row?.clauseIds.includes(c.id)))
const ripple=computed(()=>store.modules.filter(m=>props.row?.moduleIds.includes(m.id)))
const status=computed(()=>props.row?statusOf(props.row,store.minMarginFloorPct):'')
watch(()=>props.row?.id,()=>{tone.value=props.row?.tone ?? 'warm';editing.value=false;actionError.value='';linkCopied.value=false}, {immediate:true})
watch(reply,()=>{copied.value=''})
let copiedTimer=0
function flash(v:string){copied.value=v;clearTimeout(copiedTimer);copiedTimer=window.setTimeout(()=>{copied.value=''},2200)}
async function copy(){
  const text=reply.value
  try {await navigator.clipboard.writeText(text); if(reply.value===text) flash('Copied!')}
  catch{copied.value='Select reply to copy'}
}
function makePortalShareUrl(req:ClientRequest){
  const json=JSON.stringify({request:req})
  const encoded=btoa(unescape(encodeURIComponent(json))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
  return `${window.location.origin}/portal/${encodeURIComponent(req.id)}?payload=${encoded}`
}
const linkCopied=ref(false)
let linkTimer=0
async function copyLink(){
  if(!props.row) return
  try{await navigator.clipboard.writeText(makePortalShareUrl(props.row));linkCopied.value=true;clearTimeout(linkTimer);linkTimer=window.setTimeout(()=>{linkCopied.value=false},2600)}
  catch{actionError.value='Clipboard blocked. Open the client portal and copy the address bar.'}
}
const ROMAN=['chota sa','chhota sa','chhota','chota','bas add kar dein','bas add kar do','add kar dein','add kar do','add kar','kar dein','kar do','yaar','jaldi','pehle','chahiye','bhi','quick','quickly','just','simple','small','tiny','asap','urgent','also']
const esc=(t:string)=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
const triggers=computed(()=>{
  const msg=props.row?.message.toLowerCase() ?? ''
  const seen=new Map<string,'module'|'roman'>()
  for(const k of [...ripple.value.flatMap(m=>m.keywords),...citations.value.flatMap(c=>c.keywords)]) if(k.length>2&&msg.includes(k.toLowerCase())) seen.set(k.toLowerCase(),'module')
  for(const k of ROMAN) if(new RegExp('(^|[^a-z])'+esc(k)+'($|[^a-z])').test(msg)&&![...seen.keys()].some(x=>x.includes(k))) seen.set(k,'roman')
  return [...seen].map(([text,kind])=>({text,kind}))
})
const confidence=computed(()=>{
  const t=triggers.value, m=t.filter(x=>x.kind==='module').length
  if(!t.length) return 0
  return Math.min(98,Math.round(48+14*Math.min(m,3)+6*Math.min(t.length-m,2)+(citations.value.length?8:0)))
})
const segments=computed(()=>{
  const msg=props.row?.message ?? ''
  if(!triggers.value.length) return [{t:msg,hit:false}]
  const re=new RegExp('('+[...triggers.value].sort((a,b)=>b.text.length-a.text.length).map(x=>esc(x.text)).join('|')+')','gi')
  return msg.split(re).filter(Boolean).map(t=>({t,hit:triggers.value.some(x=>x.text===t.toLowerCase())}))
})
</script>
<template>
  <aside class="tile inspector" aria-labelledby="inspect-title" tabindex="-1"><div class="tile-head"><h2 id="inspect-title"><span class="kick">04 · FORENSIC DOSSIER</span><span class="ttl">Evidence file</span></h2><small v-if="row" class="mono">{{row.id}}</small></div>
    <div v-if="row" :key="row.id" class="inspector-scroll"><section class="source-msg"><div class="section-label"><h3>Client message</h3><span class="edit-line">{{channels[row.channel]}}<button v-if="canEdit && !editing" aria-label="Edit original message" @click="startEdit"><Pencil :size="12"/>Edit</button></span></div><form v-if="editing" class="edit-ask" @submit.prevent="saveEdit"><textarea v-model="draft" rows="3" maxlength="12000" required aria-label="Edit client message" :disabled="saving" @keydown.esc.stop="editing=false"/><div><button class="primary" :disabled="saving||!draft.trim()">{{saving?'Re-analyzing…':'Save & re-analyze'}}</button><button type="button" :disabled="saving" @click="editing=false"><X :size="12"/>Cancel</button></div></form><blockquote v-else><template v-for="(g,i) in segments" :key="i"><mark v-if="g.hit">{{g.t}}</mark><template v-else>{{g.t}}</template></template></blockquote><p v-if="actionError" class="inline-notice" role="alert">{{actionError}}</p>
        <div class="nlp" aria-label="Extraction proof"><div class="nlp-head"><span class="mono">NLP EXTRACTION</span><span class="mono conf"><b>{{confidence}}%</b> match</span></div>
          <div class="chips"><span v-for="(t,ti) in triggers" :key="`${row?.id}-${t.text}`" class="trigger-chip" :class="t.kind" :style="{'--ci':ti}"><i/>{{t.text}}<small>{{t.kind==='roman'?'Roman-Urdu':'module'}}</small></span><span v-if="!triggers.length" class="none">No trigger phrases detected.</span></div>
          <p class="nlp-sum mono">{{triggers.length}} triggers → {{citations.length}} clause{{citations.length===1?'':'s'}} · {{ripple.length}} module{{ripple.length===1?'':'s'}} · {{row.hours}}h</p><div class="conf-bar" aria-hidden="true"><i :style="{width:confidence+'%'}"/></div></div>
        <div class="source-meta"><small>{{projects[row.projectId]}} · {{dateLabel(row.createdAt)}}</small><span class="pill" :class="statusColor(status)">{{status}}</span></div></section>
      <section><h3>SOW clause diff</h3><div v-for="c in citations" :key="c.id" class="clause"><small :class="c.included?'success':'danger'">{{c.included?'Included':'Excluded'}} · {{c.id}}</small><strong>{{c.title}}</strong><p>{{c.text}}</p></div><p v-if="!citations.length">No matching clause in the signed SOW.</p></section>
      <section><h3>Dependency ripple</h3><div class="chain"><div v-for="m in ripple" :key="m.id"><span>{{m.name}}</span><small v-if="m.dependsOn.length"> ← {{m.dependsOn.map(id=>store.modules.find(n=>n.id===id)?.name ?? id).join(' + ')}}</small><b>{{m.effortHours}}h</b></div></div></section>
      <section><div class="section-label"><h3>Diplomatic reply</h3><button class="copy-btn" :class="{done:copied==='Copied!'}" aria-live="polite" @click="copy"><component :is="copied==='Copied!'?Check:Copy" :size="13"/>{{copied || 'Copy reply'}}</button></div>
        <div class="tone-tabs"><button v-for="(label,key) in tones" :key="key" :aria-pressed="tone===key" :title="key" @click="tone=key">{{label}}</button></div><p class="reply" aria-live="polite">{{reply}}</p></section>
      <section><h3>Rs. 0 swap preview</h3><template v-if="bundles[0]"><p>{{bundles[0].itemIds.map(id=>store.backlog.find(i=>i.id===id)?.title ?? id).join(' + ')}}</p><small>{{bundles[0].totalHours}}h released · {{row.hours}}h requested</small></template><p v-else>{{row.resolution==='open'?'No eligible backlog bundle within ±20% of this estimate.':'Resolution recorded.'}}</p></section>
      <section v-if="row.resolution==='open'" class="triage-actions"><h3>Decision</h3><div><button class="primary" @click="approve">Bill · paid change order</button><button :disabled="!bestSwap" :title="bestSwap?'':'No eligible backlog bundle'" @click="swap">Swap · Rs. 0 trade</button></div></section>
      <div class="share-row"><RouterLink class="resolution-link" :to="{name:'portal',params:{id:row.id}}">Open client portal <ArrowUpRight :size="15"/></RouterLink><button class="link-btn" :class="{done:linkCopied}" aria-live="polite" @click="copyLink"><component :is="linkCopied?Check:Link2" :size="13"/>{{linkCopied?'Link Copied — Works in Incognito!':'Copy client sign-off link'}}</button></div>
    </div><p v-else class="empty">Select a request to open its dossier.</p></aside>
</template>
<style scoped>
.source-msg blockquote{font-family:var(--serif);font-size:1.15rem;line-height:1.45;color:var(--text-primary);border-left:3px solid var(--accent);background:var(--bg-well);padding:8px 12px;margin:10px 0}
mark{background:color-mix(in srgb,var(--warning) 28%,transparent);color:inherit;border-bottom:2px solid var(--warning);padding:0 1px}
.nlp{border:1px solid var(--border-hairline);background:var(--bg-canvas);padding:8px 10px;margin:8px 0;display:grid;gap:7px}
.nlp-head{display:flex;justify-content:space-between;font-size:.66rem;letter-spacing:.08em;color:var(--text-muted)}
.conf b{color:var(--success);font-size:.8rem}
.chips{display:flex;flex-wrap:wrap;gap:5px}
.trigger-chip{display:inline-flex;align-items:center;gap:5px;font:500 .72rem var(--mono);padding:2px 7px;border:1px solid var(--warning);color:var(--text-primary);background:color-mix(in srgb,var(--warning) 12%,var(--bg-card-subtle))}
@keyframes srChipIn{from{opacity:0;transform:translateY(4px) scale(.94)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:no-preference){.trigger-chip{animation:srChipIn 220ms cubic-bezier(0.16,1,0.3,1) both;animation-delay:calc(var(--ci,0)*45ms)}}
.trigger-chip i{width:5px;height:5px;background:var(--warning);border-radius:50%}
.trigger-chip small{font-size:.6rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:.06em}
.trigger-chip.roman{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 10%,var(--bg-card-subtle))}
.trigger-chip.roman i{background:var(--accent)}
.none{font-size:.72rem;color:var(--text-muted)}
.nlp-sum{margin:0;font-size:.7rem;color:var(--text-secondary)}
.conf-bar{height:3px;background:var(--bg-well)}
.conf-bar i{display:block;height:100%;background:var(--success);transition:width .25s cubic-bezier(.2,0,0,1)}
.copy-btn,.link-btn{display:inline-flex;align-items:center;gap:6px;padding:4px 9px;border:1px solid var(--border-hairline);background:var(--bg-card-subtle);color:var(--text-primary);font:600 .72rem var(--mono);cursor:pointer}
.copy-btn:active,.link-btn:active{transform:translateY(0)}
@media(hover:hover){.copy-btn:hover,.link-btn:hover{background:var(--bg-elevated);border-color:#52525B;color:var(--text-primary)}}
@media(prefers-reduced-motion:no-preference){.copy-btn,.link-btn{transition:background-color 150ms ease,border-color 150ms ease,color 150ms ease,transform 150ms ease,box-shadow 150ms ease}}
.copy-btn.done,.link-btn.done{background:var(--success);border-color:var(--success);color:var(--bg-card-subtle)}
.share-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;padding:10px 0 2px;border-top:1px solid var(--border-hairline)}
.reply{font-family:var(--serif);font-size:1.02rem;line-height:1.5}
.tone-tabs button[aria-pressed=true]{background:var(--text-primary);color:var(--bg-canvas)}
.triage-actions button.primary,.edit-ask button.primary{background:var(--text-primary);color:var(--bg-canvas)}
@media(prefers-reduced-motion:reduce){.conf-bar i,.copy-btn,.link-btn{transition:none}}
</style>
