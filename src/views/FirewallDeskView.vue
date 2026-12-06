<script setup lang="ts">
import { computed, ref, watch, nextTick } from 'vue'
import { ArrowDownUp, ListFilter, Search, Rows3, X, ChevronDown } from 'lucide-vue-next'
import { useScopeStore } from '@/stores/scopeStore'
import type { LedgerRequest } from '@/types/scope'
import { projects, channels, statusColor, statusOf, dateLabel, money, type ProjectFilter } from '@/components/shell/deskModel'
import BurnHeatmap from '@/components/visuals/BurnHeatmap.vue'
import PolicySimulator from '@/components/visuals/PolicySimulator.vue'
import ForensicInspector from '@/components/shell/ForensicInspector.vue'
const props=defineProps<{project:ProjectFilter}>()
const store=useScopeStore()
const query=ref(''), status=ref(''), channel=ref(''), date=ref(''), sort=ref('Newest')
const notice=ref(''), pending=ref('')
const scoped=computed(()=>store.requests.filter(r=>props.project==='all'||r.projectId===props.project))
const visible=computed(()=>{
  const text=query.value.trim().toLowerCase()
  const list=scoped.value.filter(r=>(!channel.value || r.channel===channel.value) && (!status.value || statusOf(r,store.minMarginFloorPct)===status.value)
    && (!date.value || r.createdAt.slice(0,10)===date.value) && (!text || [r.id,r.message,projects[r.projectId]].join(' ').toLowerCase().includes(text)))
  return list.sort((a,b)=>sort.value==='Highest burn'?b.burnPkr-a.burnPkr:sort.value==='Most hours'?b.hours-a.hours:sort.value==='Oldest'?a.createdAt.localeCompare(b.createdAt):b.createdAt.localeCompare(a.createdAt))
})
watch(visible,rows=>{if(!rows.some(r=>r.id===store.selectedRequestId)) store.selectRequest(rows[0]?.id ?? null)}, {immediate:true})
const selected=computed(()=>visible.value.find(r=>r.id===store.selectedRequestId) ?? null)
function reset(){status.value='';channel.value='';date.value='';query.value=''}
function jump(id:string){reset();store.selectRequest(id);nextTick(()=>document.getElementById('row-'+id)?.scrollIntoView({block:'nearest'}))}
function move(e:KeyboardEvent,index:number){
  if((e.target as HTMLElement).closest('input,select,button')) return
  const target=visible.value[index+(e.key==='ArrowDown'?1:-1)]
  if(target){e.preventDefault();store.selectRequest(target.id);document.getElementById('row-'+target.id)?.focus()}
}
const estimatePreview=ref<{hours:number;source:LedgerRequest}|null>(null)
watch(visible, rows=>{
  if(estimatePreview.value && !rows.includes(estimatePreview.value.source)) estimatePreview.value=null
})
function shownHours(row:LedgerRequest){
  return estimatePreview.value?.source===row ? estimatePreview.value.hours : row.hours
}
const editStore=store as typeof store & {updateRequestHours?:(id:string,hours:number)=>Promise<unknown>|void}
async function editHours(row:LedgerRequest,e:Event){
  const field=e.target as HTMLInputElement
  try {
    if(!field.validity.valid || !field.value) throw new Error('Enter a positive estimate.')
    pending.value=row.id;notice.value=''
    if(!editStore.updateRequestHours){
      estimatePreview.value={hours:field.valueAsNumber,source:row}
      return
    }
    await editStore.updateRequestHours(row.id,field.valueAsNumber)
  } catch(error){notice.value=String(error instanceof Error?error.message:error);field.value=String(row.hours)}
  finally{pending.value=''}
}
function decide(row:LedgerRequest,e:Event){
  const field=e.target as HTMLSelectElement
  try {
    if(field.value==='approve') store.approvePaidChangeOrder(row.id)
    if(field.value==='swap'){
      const candidate=store.swapCandidates(row.id)[0]
      if(!candidate) throw new Error('Swap no longer available.')
      store.executeZeroCostSwap(row.id,candidate.itemIds)
    }
    notice.value=''
  } catch(error){notice.value=error instanceof Error?error.message:String(error)}
  field.value=''
}
</script>
<template><div class="desk">
  <div class="desk-heading"><div><small class="kicker"><i class="live-dot"/> {{project==='all'?'Agency workspace':projects[project]+' workspace'}}</small><h1>Firewall desk</h1></div><div class="heading-stats"><b>{{scoped.filter(r=>r.resolution==='open').length}}</b> open <span>/</span> <b>{{scoped.length}}</b> requests</div></div>
  <div class="telemetry"><BurnHeatmap :requests="scoped" :date="date" @filter="date=$event"/><PolicySimulator :requests="scoped" @select="jump"/></div>
  <div class="work-split"><section class="tile ledger" aria-labelledby="ledger-title"><div class="tile-head"><h2 id="ledger-title"><Rows3/>Request ledger <b class="count">{{visible.length}}</b></h2><label class="sort"><ArrowDownUp/><select v-model="sort" aria-label="Sort requests"><option v-for="v in ['Newest','Oldest','Highest burn','Most hours']" :key="v">{{v}}</option></select></label></div>
    <div class="filters"><label class="find"><Search/><input v-model="query" aria-label="Search ledger" placeholder="Find request…"></label><label><ListFilter/><select v-model="status" aria-label="Filter status"><option value="">All statuses</option><option v-for="v in ['Halted','Needs Sign-Off','In Review','Swapped','Approved']" :key="v">{{v}}</option></select></label><select v-model="channel" aria-label="Filter channel"><option value="">All channels</option><option v-for="(label,id) in channels" :key="id" :value="id">{{label}}</option></select><button v-if="date || query || channel || status" @click="reset"><X :size="12"/>{{date?dateLabel(date):'Clear'}}</button></div>
    <div v-if="estimatePreview" class="estimate-preview" role="status"><span>Estimate preview · {{estimatePreview.source.id}} · {{estimatePreview.hours}}h / PKR {{money(estimatePreview.source.burnPkr * estimatePreview.hours / estimatePreview.source.hours)}}. Saved estimate {{estimatePreview.source.hours}}h.</span><button @click="estimatePreview=null">Reset</button></div>
    <p v-if="notice" class="inline-notice" role="alert">{{notice}}</p>
    <div class="ledger-scroll"><table><thead><tr><th>Request</th><th>Channel</th><th class="number">Effort</th><th class="number">Burn / PKR</th><th>Status</th></tr></thead><tbody>
      <tr v-for="(r,i) in visible" :id="'row-'+r.id" :key="r.id" :class="{selected:r.id===selected?.id}" :tabindex="selected?.id===r.id?0:-1" @focus="store.selectRequest(r.id)" @click="store.selectRequest(r.id)" @keydown.up="move($event,i)" @keydown.down="move($event,i)">
        <td><div class="request-line" :title="r.message">{{r.message}}</div><small>{{projects[r.projectId]}} <i>·</i> {{dateLabel(r.createdAt)}}</small></td>
        <td class="channel">{{channels[r.channel]}}</td><td class="number"><input v-if="r.resolution==='open'" type="number" step="any" min=".01" :value="shownHours(r)" :title="editStore.updateRequestHours ? 'Edit estimate' : 'Preview an effort estimate'" :aria-label="'Estimated hours for '+r.id" :disabled="pending===r.id" @change="editHours(r,$event)" @keydown.enter="($event.target as HTMLInputElement).blur()"><template v-else>{{r.hours}}</template>h</td>
        <td class="number">{{money(r.burnPkr)}}</td><td><label class="pill" :class="statusColor(statusOf(r,store.minMarginFloorPct))"><i/>{{statusOf(r,store.minMarginFloorPct)}}<ChevronDown v-if="r.resolution==='open'" :size="10"/><select v-if="r.resolution==='open'" :aria-label="'Change status for '+r.id" @focus="store.selectRequest(r.id)" @change="decide(r,$event)"><option value="">{{statusOf(r,store.minMarginFloorPct)}}</option><option value="approve">Approve paid change</option><option v-if="store.swapCandidates(r.id).length" value="swap">Swap for best bundle</option></select></label></td>
      </tr></tbody></table><p v-if="!visible.length" class="empty">No requests match these filters.</p></div>
    <div class="ledger-foot"><span>{{visible.length}} of {{scoped.length}} requests</span><span><kbd>↑</kbd><kbd>↓</kbd> Navigate</span></div>
  </section><ForensicInspector :row="selected"/></div></div></template>
