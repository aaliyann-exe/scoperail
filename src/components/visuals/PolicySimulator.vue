<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { SlidersHorizontal, Radio } from 'lucide-vue-next'
import { useScopeStore } from '@/stores/scopeStore'
import type { LedgerRequest } from '@/types/scope'
import { money, statusOf, statusColor } from '@/components/shell/deskModel'
const props=defineProps<{requests: LedgerRequest[]}>()
const emit=defineEmits<{select:[id:string]}>()
const store=useScopeStore()
const forecast=computed(()=>props.requests.reduce((s,r)=>s+((r.resolution==='open' && r.verdict!=='courtesy-absorb') || ['swapped','paid-approved'].includes(r.resolution)?r.burnPkr:0),0))
const tally=computed(()=>{const o=props.requests.filter(r=>r.resolution==='open');return {absorb:o.filter(r=>r.verdict==='courtesy-absorb').length,swap:o.filter(r=>r.verdict==='zero-cost-swap').length,paid:o.filter(r=>r.verdict==='paid-change-order').length}})
const animated=ref(forecast.value)
let frame=0
watch(forecast,goal=>{
  cancelAnimationFrame(frame)
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){animated.value=goal;return}
  const start=performance.now(), from=animated.value
  function tick(now:number){
    const t=Math.min(1,(now-start)/180)
    animated.value=from+(goal-from)*t
    if(t<1) frame=requestAnimationFrame(tick)
  }
  frame=requestAnimationFrame(tick)
})
onBeforeUnmount(()=>cancelAnimationFrame(frame))
const peak=computed(()=>Math.max(5,...props.requests.map(r=>Math.ceil(r.marginErosionPct/5)*5)))
const y=(pct:number)=>98-80*pct/peak.value
const activePoint=ref('')
function policy(e:Event, cutoff:boolean){
  const val=(e.target as HTMLInputElement).valueAsNumber
  if(Number.isNaN(val)) return
  try{store.setPolicy(cutoff?val:store.goodwillCutoffHours, cutoff?store.minMarginFloorPct:val)}catch{(e.target as HTMLInputElement).value=String(cutoff?store.goodwillCutoffHours:store.minMarginFloorPct)}
}
</script>
<template>
  <section class="tile sim-tile" aria-labelledby="sim-title"><div class="tile-head"><h2 id="sim-title"><SlidersHorizontal/>Cutoff simulator</h2><small class="live"><Radio/>Live policy</small></div>
    <div class="sim-body"><div class="sliders"><div class="forecast"><small>Unbilled burn rescued <span>· projected</span></small><strong><em>PKR</em> {{money(animated)}}</strong></div>
      <p class="tally mono" role="status" aria-live="polite">Open verdicts · {{tally.absorb}} absorb · {{tally.swap}} swap · {{tally.paid}} paid</p><label><span>Goodwill cutoff <output>{{store.goodwillCutoffHours.toFixed(1)}}h</output></span><input type="range" min=".5" max="8" step=".5" aria-label="Goodwill cutoff in hours" :value="store.goodwillCutoffHours" @input="policy($event,true)"></label>
      <label><span>Min margin floor <output>{{store.minMarginFloorPct}}%</output></span><input type="range" min="25" max="50" step="1" aria-label="Minimum margin floor percent" :value="store.minMarginFloorPct" @input="policy($event,false)"></label></div>
      <div class="scatter"><small>Margin erosion <span>↑</span></small>
        <svg viewBox="0 0 230 115" aria-label="Blast radius score versus margin erosion in percentage points." role="group">
          <g v-for="i in 5" :key="i" class="grid-line"><line x1="24" x2="222" :y1="18+20*(i-1)" :y2="18+20*(i-1)"/><line :x1="24+49*(i-1)" :x2="24+49*(i-1)" y1="12" y2="99"/></g>
          <text x="0" y="20">{{peak}}%</text><text x="0" y="98">0%</text>
          <g v-for="r in requests" :key="r.id" :class="statusColor(statusOf(r,store.minMarginFloorPct))" tabindex="0" role="button" :aria-label="r.id+' · '+r.blastRadiusScore+' blast radius · '+r.marginErosionPct+'% erosion'" @mouseenter="activePoint=r.id" @mouseleave="activePoint=''" @focus="activePoint=r.id" @blur="activePoint=''" @click="emit('select',r.id)" @keydown.enter.prevent="emit('select',r.id)" @keydown.space.prevent="emit('select',r.id)">
            <circle :cx="26+190*r.blastRadiusScore/100" :cy="y(r.marginErosionPct)" r="6.5" fill="transparent"/><circle :cx="26+190*r.blastRadiusScore/100" :cy="y(r.marginErosionPct)" :r="r.id===store.selectedRequestId?4.8:3.4" fill="currentColor" :stroke="r.id===store.selectedRequestId?'white':'none'"><title>{{r.id}} · {{r.marginErosionPct}}% erosion · {{r.verdict}}</title></circle>
          </g></svg><small>{{activePoint || 'Blast radius · 0–100 →'}}</small>
      </div></div>
  </section>
</template>
