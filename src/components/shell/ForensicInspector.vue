<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ScanLine, MessageSquareText, GitFork, Copy, ArrowUpRight, ArrowRightLeft, Check, BookOpen, Pencil, X } from 'lucide-vue-next'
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
watch(()=>props.row?.id,()=>{tone.value=props.row?.tone ?? 'warm';editing.value=false;actionError.value=''}, {immediate:true})
watch(reply,()=>copied.value='')
async function copy(){
  const text=reply.value
  try {await navigator.clipboard.writeText(text); if(reply.value===text) copied.value='Copied'}
  catch{copied.value='Select reply to copy'}
}
</script>
<template>
  <aside class="tile inspector" aria-labelledby="inspect-title" tabindex="-1"><div class="tile-head"><h2 id="inspect-title"><ScanLine/>Forensic inspector</h2><small v-if="row" class="mono">{{row.id}}</small></div>
    <div v-if="row" :key="row.id" class="inspector-scroll"><section class="source-msg"><div class="section-label"><h3><MessageSquareText/>Original message</h3><span class="edit-line">{{channels[row.channel]}}<button v-if="canEdit && !editing" aria-label="Edit original message" @click="startEdit"><Pencil :size="12"/>Edit</button></span></div><form v-if="editing" class="edit-ask" @submit.prevent="saveEdit"><textarea v-model="draft" rows="3" maxlength="12000" required aria-label="Edit client message" :disabled="saving" @keydown.esc.stop="editing=false"/><div><button class="primary" :disabled="saving||!draft.trim()">{{saving?'Re-analyzing…':'Save & re-analyze'}}</button><button type="button" :disabled="saving" @click="editing=false"><X :size="12"/>Cancel</button></div></form><blockquote v-else>{{row.message}}</blockquote><p v-if="actionError" class="inline-notice" role="alert">{{actionError}}</p><div class="source-meta"><small>{{projects[row.projectId]}} · {{dateLabel(row.createdAt)}}</small><span class="pill" :class="statusColor(status)">{{status}}</span></div></section>
      <section><h3><BookOpen/>SOW clause diff</h3><div v-for="c in citations" :key="c.id" class="clause"><small :class="c.included?'success':'danger'">{{c.included?'Included':'Excluded'}} · {{c.id}}</small><strong>{{c.title}}</strong><p>{{c.text}}</p></div><p v-if="!citations.length">No matching clause in the signed SOW.</p></section>
      <section><h3><GitFork/>Dependency ripple</h3><div class="chain"><div v-for="m in ripple" :key="m.id"><span>{{m.name}}</span><small v-if="m.dependsOn.length"> ← {{m.dependsOn.map(id=>store.modules.find(n=>n.id===id)?.name ?? id).join(' + ')}}</small><b>{{m.effortHours}}h</b></div></div></section>
      <section><div class="section-label"><h3><MessageSquareText/>Diplomatic reply</h3><button :aria-live="'polite'" @click="copy"><component :is="copied==='Copied'?Check:Copy" :size="13"/>{{copied || 'Copy'}}</button></div>
        <div class="tone-tabs"><button v-for="(label,key) in tones" :key="key" :aria-pressed="tone===key" :title="key" @click="tone=key">{{label}}</button></div><p class="reply" aria-live="polite">{{reply}}</p></section>
      <section><h3><ArrowRightLeft/>Rs. 0 swap preview</h3><template v-if="bundles[0]"><p>{{bundles[0].itemIds.map(id=>store.backlog.find(i=>i.id===id)?.title ?? id).join(' + ')}}</p><small>{{bundles[0].totalHours}}h released · {{row.hours}}h requested</small></template><p v-else>{{row.resolution==='open'?'No eligible backlog bundle within ±20% of this estimate.':'Resolution recorded.'}}</p></section>
      <section v-if="row.resolution==='open'" class="triage-actions"><h3>Decision</h3><div><button class="primary" @click="approve">Approve paid change order</button><button :disabled="!bestSwap" :title="bestSwap?'':'No eligible backlog bundle'" @click="swap">Execute Rs. 0 swap</button></div></section>
      <RouterLink class="resolution-link" :to="{name:'portal',params:{id:row.id}}">Open client resolution link <ArrowUpRight :size="15"/></RouterLink>
    </div><p v-else class="empty">Select a request to inspect its evidence.</p></aside>
</template>
