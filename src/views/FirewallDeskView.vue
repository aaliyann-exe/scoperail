<script setup lang="ts">
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { ArrowDownUp, ListFilter, Search, Rows3, X, ChevronDown } from 'lucide-vue-next'
import { useScopeStore } from '@/stores/scopeStore'
import { projects, channels, statusColor, statusOf, dateLabel, money, type ProjectFilter } from '@/components/shell/deskModel'
import BurnHeatmap from '@/components/visuals/BurnHeatmap.vue'
import PolicySimulator from '@/components/visuals/PolicySimulator.vue'
import ForensicInspector from '@/components/shell/ForensicInspector.vue'
const props=defineProps<{project:ProjectFilter}>()
const store=useScopeStore()
const query=ref(''), status=ref(''), channel=ref(''), date=ref(''), sort=ref('Newest')
const notice=ref('')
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
function typing(t:EventTarget|null){return t instanceof HTMLElement && !!t.closest('input,textarea,select,[contenteditable="true"]')}
function triage(e:KeyboardEvent){
  if(e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||typing(e.target)||document.querySelector('dialog[open]')) return
  const down=e.key==='ArrowDown'||e.key==='j', up=e.key==='ArrowUp'||e.key==='k'
  if(!down&&!up) return
  const at=visible.value.findIndex(r=>r.id===store.selectedRequestId)
  const target=visible.value[at<0?0:at+(down?1:-1)]
  if(!target) return
  e.preventDefault()
  store.selectRequest(target.id)
  nextTick(()=>document.getElementById('row-'+target.id)?.scrollIntoView({block:'nearest'}))
}
onMounted(()=>window.addEventListener('keydown',triage))
onBeforeUnmount(()=>window.removeEventListener('keydown',triage))
function decide(row:{id:string},e:Event){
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
    <div class="filters"><label class="find"><Search/><input v-model="query" aria-label="Search ledger" placeholder="Find request…"></label><label><ListFilter/><select v-model="status" aria-label="Filter status"><option value="">All statuses</option><option v-for="v in ['Halted','Needs Sign-Off','In Review','Swapped','Approved']" :key="v">{{v}}</option></select></label><select v-model="channel" aria-label="Filter channel"><option value="">All channels</option><option v-for="(label,id) in channels" :key="id" :value="id">{{label}}</option></select><button v-if="date" class="day-chip" :aria-label="'Clear day filter '+dateLabel(date)" @click="date=''"><X :size="12"/>Day {{dateLabel(date)}}</button><button v-if="query || channel || status || date" @click="reset"><X :size="12"/>Clear all</button></div>
    <p v-if="notice" class="inline-notice" role="alert">{{notice}}</p>
    <div class="ledger-scroll"><table><thead><tr><th>Request</th><th>Channel</th><th class="number">Effort</th><th class="number">Burn / PKR</th><th>Status</th></tr></thead><tbody>
      <tr v-for="r in visible" :id="'row-'+r.id" :key="r.id" :class="{selected:r.id===selected?.id}" :tabindex="selected?.id===r.id?0:-1" @focus="store.selectRequest(r.id)" @click="store.selectRequest(r.id)" >
        <td><div class="request-line" :title="r.message">{{r.message}}</div><small>{{projects[r.projectId]}} <i>·</i> {{dateLabel(r.createdAt)}}</small></td>
        <td class="channel">{{channels[r.channel]}}</td><td class="number">{{r.hours}}h</td>
        <td class="number">{{money(r.burnPkr)}}</td><td><label class="pill" :class="statusColor(statusOf(r,store.minMarginFloorPct))"><i/>{{statusOf(r,store.minMarginFloorPct)}}<ChevronDown v-if="r.resolution==='open'" :size="10"/><select v-if="r.resolution==='open'" :aria-label="'Change status for '+r.id" @focus="store.selectRequest(r.id)" @change="decide(r,$event)"><option value="">{{statusOf(r,store.minMarginFloorPct)}}</option><option value="approve">Approve paid change</option><option v-if="store.swapCandidates(r.id).length" value="swap">Swap for best bundle</option></select></label></td>
      </tr></tbody></table><p v-if="!visible.length" class="empty">No requests match these filters.</p></div>
    <div class="ledger-foot"><span>{{visible.length}} of {{scoped.length}} requests</span><span><kbd>↑</kbd><kbd>↓</kbd><kbd>j</kbd><kbd>k</kbd> Navigate</span></div>
  </section><ForensicInspector :row="selected"/></div></div></template>
