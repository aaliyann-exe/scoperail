<script setup lang="ts">
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { ArrowDownUp, ListFilter, Search, X, ChevronDown } from 'lucide-vue-next'
import { useScopeStore } from '@/stores/scopeStore'
import { projects, channels, statusColor, statusOf, dateLabel, money, type ProjectFilter } from '@/components/shell/deskModel'
import BurnHeatmap from '@/components/visuals/BurnHeatmap.vue'
import PolicySimulator from '@/components/visuals/PolicySimulator.vue'
import ForensicInspector from '@/components/shell/ForensicInspector.vue'
import { useCountUp } from '@/utils/useCountUp'
const props=defineProps<{project:ProjectFilter}>()
const store=useScopeStore()
const query=ref(''), status=ref(''), channel=ref(''), date=ref(''), sort=ref('Newest')
const notice=ref('')
const open=computed(()=>scoped.value.filter(r=>r.resolution==='open'))
const rescued=computed(()=>scoped.value.filter(r=>['swapped','paid-approved'].includes(r.resolution)))
const rescuedPkr=computed(()=>rescued.value.reduce((s,r)=>s+r.burnPkr,0))
const rescuedUsd=computed(()=>rescued.value.reduce((s,r)=>s+r.burnUsd,0))
const exposureHours=computed(()=>open.value.reduce((s,r)=>s+r.hours,0))
const exposurePkr=computed(()=>open.value.reduce((s,r)=>s+r.burnPkr,0))
const forecastMargin=computed(()=>open.value.length?Math.min(...open.value.map(r=>r.projectedMarginPct)):null)
const rescuedPkrAnim=useCountUp(()=>rescuedPkr.value)
const rescuedUsdAnim=useCountUp(()=>rescuedUsd.value)
const marginAnim=useCountUp(()=>forecastMargin.value??0)
const exposurePkrAnim=useCountUp(()=>exposurePkr.value)
const breach=computed(()=>forecastMargin.value!==null && forecastMargin.value<store.minMarginFloorPct)
const mix=computed(()=>{
  const n=scoped.value.length||1
  const c=(v:string)=>scoped.value.filter(r=>r.verdict===v).length
  return [{k:'absorb',label:'Courtesy',n:c('courtesy-absorb')},{k:'swap',label:'Swap',n:c('zero-cost-swap')},{k:'paid',label:'Paid CO',n:c('paid-change-order')}].map(x=>({...x,pct:Math.round(100*x.n/n)}))
})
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
  <div class="desk-heading"><div><small class="kicker"><i class="live-dot"/> {{project==='all'?'Agency workspace':projects[project]+' workspace'}}</small><h1>Firewall desk</h1></div><div class="heading-stats"><b>{{open.length}}</b> open <span>/</span> <b>{{scoped.length}}</b> requests</div></div>
  <section class="hero-ribbon" aria-label="Financial summary">
    <div class="hero-metric-primary"><small class="mono">PKR RESCUED · PROTECTED FROM UNPAID SCOPE</small><strong><em>PKR</em> {{money(Math.round(rescuedPkrAnim))}}</strong><span class="mono">≈ USD {{money(Math.round(rescuedUsdAnim))}} · {{rescued.length}} asks resolved</span></div>
    <div class="hero-cell"><small class="mono">MARGIN FORECAST</small><strong class="mono" :class="breach?'bad':'ok'">{{forecastMargin===null?'—':marginAnim.toFixed(1)+'%'}}</strong><span class="mono">floor {{store.minMarginFloorPct}}% · <b :class="breach?'bad':'ok'">{{forecastMargin===null?'no open asks':breach?'▼ BREACH':'▲ SAFE'}}</b></span></div>
    <div class="hero-cell"><small class="mono">OPEN UNBILLED EXPOSURE</small><strong class="mono warn">{{exposureHours}}h</strong><span class="mono">PKR {{money(Math.round(exposurePkrAnim))}} at risk · {{open.length}} asks</span></div>
    <div class="hero-cell verdict"><small class="mono">VERDICT MIX</small><div class="verdict-bar" role="img" :aria-label="mix.map(m=>m.label+' '+m.n).join(', ')"><i v-for="m in mix" :key="m.k" :class="m.k" :style="{flexGrow:m.n}"/></div><span class="mono"><template v-for="m in mix" :key="m.k"><i class="sw" :class="m.k"/>{{m.label}} {{m.n}} </template></span></div>
  </section>
  <div class="telemetry"><BurnHeatmap :requests="scoped" :date="date" @filter="date=$event"/><PolicySimulator :requests="scoped" @select="jump"/></div>
  <div class="work-split"><section class="tile ledger" aria-labelledby="ledger-title"><div class="tile-head"><h2 id="ledger-title"><span class="kick">03 · INCOMING ASKS</span><span class="ttl">Request ledger</span><b class="count">{{visible.length}}</b></h2><label class="sort"><ArrowDownUp/><select v-model="sort" aria-label="Sort requests"><option v-for="v in ['Newest','Oldest','Highest burn','Most hours']" :key="v">{{v}}</option></select></label></div>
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

<style>
.desk{height:auto;min-height:calc(100dvh - 84px);padding:0 16px 16px;gap:14px}
.desk .work-split{flex:none;height:clamp(560px,80dvh,860px)}
.desk .tile{border-radius:2px;background:var(--bg-card-subtle);border:1px solid var(--border-hairline);box-shadow:0 1px 0 var(--border-hairline)}
.desk .tile-head{height:auto;min-height:48px;padding:8px 18px;border-bottom:1px solid var(--border-hairline);background:var(--bg-canvas)}
.desk .tile-head h2{display:flex;flex-direction:column;align-items:flex-start;gap:0;font-weight:400}
.desk .tile-head h2 .kick{font:500 .64rem var(--mono);letter-spacing:.12em;color:var(--accent)}
.desk .tile-head h2 .ttl{font:700 1.3rem/1.15 var(--serif);letter-spacing:-.01em;color:var(--text-primary)}
.desk .tile-head h2 .count{margin-top:2px}
.desk h1{font:700 clamp(2rem,3vw,2.8rem)/1.05 var(--serif);letter-spacing:-.015em}
.desk .kicker{font:500 .68rem var(--mono);letter-spacing:.12em;text-transform:uppercase}
.desk .count{background:var(--bg-well);color:var(--text-secondary)}
.hero-ribbon{display:grid;grid-template-columns:minmax(0,1.7fr) repeat(2,minmax(0,1fr)) minmax(0,1.2fr);border:1px solid var(--text-primary);background:var(--bg-card-subtle);box-shadow:3px 3px 0 var(--text-primary)}
.hero-ribbon>div{padding:16px 20px;display:grid;align-content:center;gap:4px;min-width:0}
.hero-ribbon>div+div{border-left:1px solid var(--border-hairline)}
.hero-ribbon small{font-size:.64rem;letter-spacing:.1em;color:var(--text-muted)}
.hero-ribbon span{font-size:.72rem;color:var(--text-secondary)}
.hero-metric-primary strong{font:700 clamp(2.4rem,4.6vw,4rem)/1 var(--serif);letter-spacing:-.02em;color:var(--success);font-variant-numeric:tabular-nums}
.hero-metric-primary strong em{font:500 .32em var(--mono);font-style:normal;letter-spacing:.08em;color:var(--text-muted);margin-right:.3em}
.hero-cell strong{font-size:clamp(1.5rem,2.2vw,2rem);font-weight:500;line-height:1.1}
.hero-ribbon .ok{color:var(--success)}.hero-ribbon .bad{color:var(--danger)}.hero-ribbon .warn{color:var(--warning)}
.verdict-bar{display:flex;height:12px;gap:2px;background:var(--bg-well);margin:6px 0 4px}
.verdict-bar i{min-width:3px;transition:flex-grow .3s cubic-bezier(.2,0,0,1)}
.verdict-bar .absorb,.sw.absorb{background:var(--info)}.verdict-bar .swap,.sw.swap{background:var(--success)}.verdict-bar .paid,.sw.paid{background:var(--danger)}
.sw{display:inline-block;width:8px;height:8px;margin:0 4px 0 6px}
.desk .ledger th{background:var(--bg-canvas)}
.desk .ledger tr.selected{background:var(--bg-well);box-shadow:inset 3px 0 0 var(--accent)}
.desk .request-line{font-family:var(--sans);font-size:.9rem;font-weight:600}
@media(hover:hover){.desk .ledger tr:not(.selected):hover td{background:var(--bg-canvas)}}
@media(max-width:1000px){.hero-ribbon{grid-template-columns:1fr 1fr}.hero-ribbon>div:first-child{grid-column:1/-1}.hero-ribbon>div:nth-child(n+3){border-top:1px solid var(--border-hairline)}.hero-ribbon>div:nth-child(2){border-left:0;border-top:1px solid var(--border-hairline)}.desk .work-split{height:auto}}
.verdict-seg{transition:width 380ms cubic-bezier(0.16,1,0.3,1)}
@media(prefers-reduced-motion:reduce){.verdict-bar i,.verdict-seg{transition:none}}
</style>
