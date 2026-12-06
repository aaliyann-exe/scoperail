<script setup lang="ts">
import { computed } from 'vue'
import { useScopeStore } from '@/stores/scopeStore'
import { money, dateLabel } from '@/components/shell/deskModel'
import type { ClientRequest } from '@/types/scope'
const props = defineProps<{requests: ClientRequest[]; date: string}>()
const emit = defineEmits<{filter:[date:string]}>()
const store = useScopeStore()
const days = computed(()=>{
  const rows = new Map(props.requests.filter(r=>r.resolution==='open').map(r=>[r.id,r]))
  return store.heatmap.map(day=>{
    const requests = day.requestIds.flatMap(id=>rows.has(id)?[rows.get(id)!]:[])
    const hours = requests.reduce((s,r)=>s+r.hours,0)
    const burn = requests.reduce((s,r)=>s+r.burnPkr,0)
    const breach = requests.some(r=>r.projectedMarginPct<store.minMarginFloorPct || ('workflowStatus' in r && r.workflowStatus==='halted'))
    const level = breach?'breach':hours>8?'peak':hours>2?'medium':hours?'low':'none'
    const state = {breach:'margin breach',peak:'peak burn',medium:'medium burn',low:'low burn',none:'no open burn'}[level]
    return {date:day.date,hours,burn,level, state,label:day.date+' (UTC) · '+hours+'h unbilled · PKR '+money(burn)+' · '+state}
  })
})
const selectedDay = computed(()=>days.value.find(d=>d.date===props.date))
const total = computed(()=>days.value.reduce((s,d)=>s+d.burn,0))
const weekLabels = computed(()=>days.value.filter((_,i)=>i%7===0))
const weekday = (date:string)=>new Date(date).toLocaleDateString('en-GB',{weekday:'narrow',timeZone:'UTC'})
</script>
<template>
  <section class="tile heat-tile" aria-labelledby="heat-title">
    <div class="tile-head"><h2 id="heat-title"><span class="kick">01 · BURN LEDGER</span><span class="ttl">Scope-creep burn</span></h2><small>12 weeks · UTC</small></div>
    <div class="heat-body"><div class="heat-total"><small>Unbilled burn</small><strong><em>PKR</em> {{money(total)}}</strong><span>{{days.filter(d=>d.hours).length}} active days</span><button v-if="date" class="day-reset" :aria-label="'Clear day filter '+date" @click="emit('filter','')">Clear day · {{dateLabel(date)}}</button></div>
      <div class="calendar"><div class="weekdays"><span v-for="d in days.slice(0,7)" :key="d.date">{{weekday(d.date)}}</span></div>
        <div class="heat-grid"><button v-for="d in days" :key="d.date" :class="d.level" :aria-pressed="date===d.date" :aria-label="d.label" :title="d.label" @click="emit('filter',date===d.date?'':d.date)"/></div>
        <div class="date-range"><span>{{weekLabels[0] && dateLabel(weekLabels[0].date)}}</span><span>{{days.length && dateLabel(days[days.length-1].date)}}</span></div>
      </div></div>
    <div class="heat-footer"><span v-if="selectedDay" class="mono" role="status">{{selectedDay.label}}</span><span v-else>Click a day to filter requests</span><span class="heat-key">Less <i/><i class="low"/><i class="medium"/><i class="peak"/> More</span><span class="heat-key"><i class="breach"/> Breach</span></div>
  </section>
</template>

<style scoped>
.heat-grid button,.heat-key i{background:var(--bg-well);border:1px solid var(--border-hairline);border-radius:2px;min-height:12px;transition:transform .12s cubic-bezier(.2,0,0,1)}
.heat-grid .low,.heat-key .low{background:color-mix(in srgb,var(--success) 28%,var(--bg-canvas));border-color:transparent}
.heat-grid .medium,.heat-key .medium{background:color-mix(in srgb,var(--warning) 55%,var(--bg-canvas));border-color:transparent}
.heat-grid .peak,.heat-key .peak{background:var(--warning);border-color:transparent}
.heat-grid .breach,.heat-key .breach{background:var(--danger);border-color:transparent}
.heat-grid button:hover{transform:scale(1.18)}
.heat-grid button[aria-pressed=true]{outline:2px solid var(--text-primary);outline-offset:1px}
.heat-grid button:focus-visible{outline:2px solid var(--border-focus);outline-offset:1px}
.calendar{grid-template-columns:14px 1fr}
.weekdays{font-size:10px;color:var(--text-muted);font-family:var(--mono)}
.date-range{font-size:.68rem}
.heat-total strong{font-family:var(--serif);font-weight:400;font-size:clamp(1.8rem,2.8vw,2.6rem);letter-spacing:-.02em;color:var(--danger)}
.heat-total strong em{font-family:var(--mono);font-size:.4em;letter-spacing:.06em}
.heat-footer{font-size:.7rem}
.heat-key i{width:11px;min-height:11px}
@media(prefers-reduced-motion:reduce){.heat-grid button{transition:none}}
</style>
