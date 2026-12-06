<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount } from 'vue'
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
const peak=computed(()=>Math.max(25,...props.requests.map(r=>Math.ceil(r.marginErosionPct/5)*5)))
const y=(pct:number)=>98-80*pct/peak.value
const activePoint=ref('')
const clamp=(v:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,v))
const cutoffX=computed(()=>26+190*(store.goodwillCutoffHours-.5)/7.5)
const floorY=computed(()=>clamp(y(50-store.minMarginFloorPct),18,98))
const svg=ref<SVGSVGElement>()
function toSvg(e:PointerEvent){
  const m=svg.value?.getScreenCTM()
  if(!m) return null
  return new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse())
}
function setCutoff(h:number){store.setPolicy(clamp(Math.round(h*2)/2,.5,8),store.minMarginFloorPct)}
function setFloor(f:number){store.setPolicy(store.goodwillCutoffHours,clamp(Math.round(f),25,50))}
function drag(e:PointerEvent,cutoff:boolean){
  if(!(e.currentTarget as Element).hasPointerCapture(e.pointerId)) return
  const p=toSvg(e); if(!p) return
  try{ if(cutoff) setCutoff(.5+(p.x-26)/190*7.5); else setFloor(50-(98-p.y)/80*peak.value) }catch{/* out of range ignored */}
}
function grab(e:PointerEvent){(e.currentTarget as Element).setPointerCapture(e.pointerId)}
function release(e:PointerEvent){const t=e.currentTarget as Element;if(t.hasPointerCapture(e.pointerId)) t.releasePointerCapture(e.pointerId)}
function nudge(e:KeyboardEvent,cutoff:boolean){
  const dir=({ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1} as Record<string,number>)[e.key]
  const edge=e.key==='Home'?-1:e.key==='End'?1:0
  if(!dir&&!edge) return
  e.preventDefault()
  try{
    if(cutoff) setCutoff(edge?(edge<0?.5:8):store.goodwillCutoffHours+dir*.5)
    else setFloor(edge?(edge<0?25:50):store.minMarginFloorPct+dir*(e.key==='ArrowUp'||e.key==='ArrowRight'?1:-1))
  }catch{/* ignored */}
}
function policy(e:Event, cutoff:boolean){
  const val=(e.target as HTMLInputElement).valueAsNumber
  if(Number.isNaN(val)) return
  try{store.setPolicy(cutoff?val:store.goodwillCutoffHours, cutoff?store.minMarginFloorPct:val)}catch{(e.target as HTMLInputElement).value=String(cutoff?store.goodwillCutoffHours:store.minMarginFloorPct)}
}
</script>
<template>
  <section class="tile sim-tile" aria-labelledby="sim-title"><div class="tile-head"><h2 id="sim-title"><span class="kick">02 · MARGIN SIMULATOR</span><span class="ttl">Cutoff &amp; floor</span></h2><small class="live"><i class="live-dot"/>Live policy</small></div>
    <div class="sim-body"><div class="sliders"><div class="forecast"><small>Burn rescued <span>· projected under this policy</span></small><strong><em>PKR</em> {{money(animated)}}</strong></div>
      <p class="tally mono" role="status" aria-live="polite">Open verdicts · {{tally.absorb}} absorb · {{tally.swap}} swap · {{tally.paid}} paid</p><label><span>Goodwill cutoff <output>{{store.goodwillCutoffHours.toFixed(1)}}h</output></span><input type="range" min=".5" max="8" step=".5" aria-label="Goodwill cutoff in hours" :value="store.goodwillCutoffHours" @input="policy($event,true)"></label>
      <label><span>Min margin floor <output>{{store.minMarginFloorPct}}%</output></span><input type="range" min="25" max="50" step="1" aria-label="Minimum margin floor percent" :value="store.minMarginFloorPct" @input="policy($event,false)"></label></div>
      <div class="scatter"><small>Margin erosion <span>↑</span></small>
        <svg ref="svg" viewBox="-2 0 236 122" aria-label="Blast radius score versus margin erosion in percentage points." role="group">
          <g v-for="i in 5" :key="i" class="grid-line"><line x1="24" x2="222" :y1="18+20*(i-1)" :y2="18+20*(i-1)"/><line :x1="24+49*(i-1)" :x2="24+49*(i-1)" y1="12" y2="99"/></g>
          <line class="floor" x1="24" x2="222" :y1="floorY" :y2="floorY"/><line class="floor cutoff" :x1="cutoffX" :x2="cutoffX" y1="12" y2="99"/>
          <text class="floor-label" x="222" text-anchor="end" :y="floorY-3">Floor {{store.minMarginFloorPct}}%</text><text class="floor-label cut" :x="cutoffX>150?cutoffX-5:cutoffX+5" :text-anchor="cutoffX>150?'end':'start'" y="30">Cutoff {{store.goodwillCutoffHours.toFixed(1)}}h</text>
          <text x="0" y="22">{{peak}}%</text><text x="0" y="101">0%</text><text class="axis-x" x="24" y="117">Blast radius 0</text><text class="axis-x" x="222" y="117" text-anchor="end">100 →</text>
          <g v-for="r in requests" :key="r.id" :class="statusColor(statusOf(r,store.minMarginFloorPct))" tabindex="0" role="button" :aria-label="r.id+' · '+r.blastRadiusScore+' blast radius · '+r.marginErosionPct+'% erosion'" @mouseenter="activePoint=r.id" @mouseleave="activePoint=''" @focus="activePoint=r.id" @blur="activePoint=''" @click="emit('select',r.id)" @keydown.enter.prevent="emit('select',r.id)" @keydown.space.prevent="emit('select',r.id)">
            <circle :cx="26+190*r.blastRadiusScore/100" :cy="y(r.marginErosionPct)" r="6.5" fill="transparent"/><circle :cx="26+190*r.blastRadiusScore/100" :cy="y(r.marginErosionPct)" :r="r.id===store.selectedRequestId?4.8:3.4" fill="currentColor" :class="{sel:r.id===store.selectedRequestId}"><title>{{r.id}} · {{r.marginErosionPct}}% erosion · {{r.verdict}}</title></circle>
          </g>
          <g class="handle" role="slider" tabindex="0" aria-label="Goodwill cutoff hours" aria-orientation="horizontal" aria-valuemin="0.5" aria-valuemax="8" :aria-valuenow="store.goodwillCutoffHours" :aria-valuetext="store.goodwillCutoffHours.toFixed(1)+' hours'" @pointerdown.prevent="grab" @pointermove="drag($event,true)" @pointerup="release" @pointercancel="release" @keydown="nudge($event,true)"><circle :cx="cutoffX" cy="12" r="13" fill="transparent" class="hit-x"/><rect class="grip" :x="cutoffX-6" y="5" width="12" height="14" rx="2"/><path class="tick" :d="`M${cutoffX-2} 9v6M${cutoffX+2} 9v6`"/></g>
          <g class="handle" role="slider" tabindex="0" aria-label="Minimum margin floor percent" aria-orientation="vertical" aria-valuemin="25" aria-valuemax="50" :aria-valuenow="store.minMarginFloorPct" :aria-valuetext="store.minMarginFloorPct+' percent'" @pointerdown.prevent="grab" @pointermove="drag($event,false)" @pointerup="release" @pointercancel="release" @keydown="nudge($event,false)"><circle cx="222" :cy="floorY" r="13" fill="transparent" class="hit-y"/><rect class="grip" x="215" :y="floorY-6" width="14" height="12" rx="2"/><path class="tick" :d="`M219 ${floorY-2}h6M219 ${floorY+2}h6`"/></g></svg><small>{{activePoint || 'Drag the square handles to set policy'}}</small>
      </div></div>
  </section>
</template>

<style scoped>
.scatter svg{max-height:none;min-height:150px;touch-action:none;overflow:visible}
.scatter text{font:10px var(--mono);fill:var(--text-secondary)}
.grid-line{stroke:var(--border-hairline);stroke-width:.7;stroke-dasharray:2 3}
.floor{stroke:var(--warning);stroke-width:1.2;stroke-dasharray:4 3}
.floor.cutoff{stroke:var(--border-focus)}
.scatter .floor-label{fill:var(--warning);font:600 10px var(--mono)}
.scatter .floor-label.cut{fill:var(--border-focus)}
.scatter .axis-x{fill:var(--text-muted)}
circle.sel{stroke:var(--text-primary);stroke-width:1.6}
.handle{cursor:grab;outline:none}
.handle:active{cursor:grabbing}
.handle .grip{fill:var(--bg-card-subtle);stroke:var(--text-primary);stroke-width:1.2;transition:transform .12s cubic-bezier(.2,0,0,1),fill .12s}
.handle .tick{stroke:var(--text-primary);stroke-width:1;fill:none;pointer-events:none}
.handle:hover .grip,.handle:active .grip{fill:var(--bg-well)}
.handle:active .grip{stroke:var(--border-focus)}
.handle:focus-visible .grip{stroke:var(--border-focus);stroke-width:2.4}
.sliders input{accent-color:var(--border-focus)}
.forecast strong{font-family:var(--serif);font-weight:400;font-size:clamp(1.8rem,2.8vw,2.6rem);letter-spacing:-.02em;color:var(--success)}
.forecast strong em{font-family:var(--mono);font-size:.4em;font-style:normal;letter-spacing:.06em;color:var(--text-muted)}
.tally{font-size:.68rem;color:var(--text-secondary);margin:0}
.scatter small,.forecast small{font-size:.7rem}
@media(prefers-reduced-motion:reduce){.handle .grip{transition:none}}
</style>
