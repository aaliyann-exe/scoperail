<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ScanLine, MessageSquareText, GitFork, Copy, ArrowUpRight, ArrowRightLeft, Check, BookOpen } from 'lucide-vue-next'
import { useScopeStore } from '@/stores/scopeStore'
import { generateDiplomaticReply } from '@/utils/scopeEngine'
import { matchSwaps } from '@/utils/swapMatcher'
import type { ClientRequest, DiplomaticTone } from '@/types/scope'
import { channels, projects, dateLabel, statusOf, statusColor } from './deskModel'
const props=defineProps<{row:ClientRequest|null}>()
const store=useScopeStore()
const tone=ref<DiplomaticTone>('warm')
const tones={warm:'Collaborative',firm:'Firm SOW',neutral:'Executive Brief'}
const copied=ref('')
const bundles=computed(()=>props.row?.resolution==='open'?matchSwaps(props.row,store.backlog):[])
const reply=computed(()=>props.row?generateDiplomaticReply(props.row,tone.value,bundles.value):'')
const citations=computed(()=>store.clauses.filter(c=>props.row?.clauseIds.includes(c.id)))
const ripple=computed(()=>store.modules.filter(m=>props.row?.moduleIds.includes(m.id)))
const status=computed(()=>props.row?statusOf(props.row,store.minMarginFloorPct):'')
watch(()=>props.row?.id,()=>{tone.value=props.row?.tone ?? 'warm'}, {immediate:true})
watch(reply,()=>copied.value='')
async function copy(){
  const text=reply.value
  try {await navigator.clipboard.writeText(text); if(reply.value===text) copied.value='Copied'}
  catch{copied.value='Select reply to copy'}
}
</script>
<template>
  <aside class="tile inspector" aria-labelledby="inspect-title" tabindex="-1"><div class="tile-head"><h2 id="inspect-title"><ScanLine/>Forensic inspector</h2><small v-if="row" class="mono">{{row.id}}</small></div>
    <div v-if="row" :key="row.id" class="inspector-scroll"><section class="source-msg"><div class="section-label"><h3><MessageSquareText/>Original message</h3><span>{{channels[row.channel]}}</span></div><blockquote>{{row.message}}</blockquote><div class="source-meta"><small>{{projects[row.projectId]}} · {{dateLabel(row.createdAt)}}</small><span class="pill" :class="statusColor(status)">{{status}}</span></div></section>
      <section><h3><BookOpen/>SOW clause diff</h3><div v-for="c in citations" :key="c.id" class="clause"><small :class="c.included?'success':'danger'">{{c.included?'Included':'Excluded'}} · {{c.id}}</small><strong>{{c.title}}</strong><p>{{c.text}}</p></div><p v-if="!citations.length">No matching clause in the signed SOW.</p></section>
      <section><h3><GitFork/>Dependency ripple</h3><div class="chain"><div v-for="m in ripple" :key="m.id"><span>{{m.name}}</span><small v-if="m.dependsOn.length"> ← {{m.dependsOn.map(id=>store.modules.find(n=>n.id===id)?.name ?? id).join(' + ')}}</small><b>{{m.effortHours}}h</b></div></div></section>
      <section><div class="section-label"><h3><MessageSquareText/>Diplomatic reply</h3><button @click="copy"><component :is="copied==='Copied'?Check:Copy" :size="13"/>{{copied || 'Copy'}}</button></div>
        <div class="tone-tabs"><button v-for="(label,key) in tones" :key="key" :aria-pressed="tone===key" @click="tone=key">{{label}}</button></div><p class="reply" aria-live="polite">{{reply}}</p></section>
      <section><h3><ArrowRightLeft/>Rs. 0 swap preview</h3><template v-if="bundles[0]"><p>{{bundles[0].itemIds.map(id=>store.backlog.find(i=>i.id===id)?.title ?? id).join(' + ')}}</p><small>{{bundles[0].totalHours}}h released · {{row.hours}}h requested</small></template><p v-else>{{row.resolution==='open'?'No eligible backlog bundle within ±20% of this estimate.':'Resolution recorded.'}}</p></section>
      <RouterLink class="resolution-link" :to="{name:'portal',params:{id:row.id}}">Open client resolution link <ArrowUpRight :size="15"/></RouterLink>
    </div><p v-else class="empty">Select a request to inspect its evidence.</p></aside>
</template>
