<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { Plus, Undo2, Redo2, Download, RotateCcw, ChevronDown, Activity, LogOut } from 'lucide-vue-next'
import { useScopeStore } from '@/stores/scopeStore'
import { exportCsv, exportJson } from '@/utils/exporters'
import { projects, money, type ProjectFilter } from '@/components/shell/deskModel'
import CommandPalette from '@/components/shell/CommandPalette.vue'
import AnalyzeAsk from '@/components/shell/AnalyzeAsk.vue'

const store = useScopeStore()
const router = useRouter()
const route = useRoute()
const project = ref<ProjectFilter>('all')
const modal = ref<'ask'|'search'|null>(null)
const menu = ref<HTMLDetailsElement>()
const revision = ref(0)
const undoDepth = ref(0)
const redoDepth = ref(0)
const confirmReset = ref(false)
let historyAction = ''
store.$onAction(({name, after, onError}) => {
  if (!['undo','redo','resetDemoData'].includes(name)) return
  historyAction = name
  after(() => {historyAction=''})
  onError(() => {historyAction=''})
})
watch(() => store.requests, () => {
  if (historyAction==='resetDemoData') {undoDepth.value=0;redoDepth.value=0}
  else if (historyAction==='undo') {undoDepth.value=Math.max(0,undoDepth.value-1);redoDepth.value++}
  else if (historyAction==='redo') {undoDepth.value++;redoDepth.value=Math.max(0,redoDepth.value-1)}
  else {undoDepth.value=store.canUndo?undoDepth.value+1:0;redoDepth.value=0}
}, {flush:'sync'})
watch(()=>route.query.project, value=>{
  if(typeof value==='string' && Object.hasOwn(projects,value)) project.value=value as ProjectFilter
}, {immediate:true})
const projectNames = { all:'All', ...projects }
const scoped = computed(() => store.requests.filter(r => project.value === 'all' || r.projectId === project.value))
const projectQuery = computed(()=>project.value==='all'?{}:{project:project.value})
const portalId = computed(() => scoped.value.find(r => r.id === store.selectedRequestId)?.id ?? scoped.value[0]?.id)
const persona = computed(() => store.persona === 'agency-pm' ? 'Agency PM' : 'Client')
function jump(id: string) {
  const r = store.requests.find(item => item.id === id)
  if (!r) return
  if (project.value !== 'all') project.value = r.projectId
  store.selectRequest(id)
  revision.value++
  void router.push('/')
}
function switchProject(value: ProjectFilter) {
  project.value = value
  const query = value==='all' ? {} : {project:value}
  if (route.name==='sow') store.selectRequest(portalId.value ?? null)
  if (route.name==='portal') void router.push({name:'portal',params:{id:portalId.value ?? 'latest'},query})
  else void router.replace({path:route.path,query})
}
function togglePersona() {
  const client = store.persona === 'agency-pm'
  store.setPersona(client ? 'client' : 'agency-pm')
  void router.push(client && portalId.value ? {name:'portal', params:{id:portalId.value},query:projectQuery.value} : '/')
}
const userLabel = computed(() => {
  const email = (store as unknown as {userEmail?: string}).userEmail
  return email ? email.slice(0,1).toUpperCase() : persona.value.slice(0,1)
})
function signOut() {
  const s = store as unknown as {signOut?: () => void}
  if (typeof s.signOut === 'function') s.signOut()
  void router.push('/login')
}
function resetDemo() {
  if (menu.value) menu.value.open = false
  confirmReset.value = false
  store.resetDemoData()
  project.value = 'all'
  revision.value++
  void router.push('/')
}
function download(format: 'csv'|'json') {
  if (menu.value) menu.value.open = false
  if (format === 'csv') exportCsv(store.requests,'scoperail-requests.csv')
  else exportJson(JSON.parse(store.exportJson()),'scoperail-policy.json')
}
const commands = computed(() => [
  {id:'ask', group:'Action', label:'Analyze a new ask', run:() => {modal.value='ask'}},
  {id:'sow', group:'Navigate', label:'Open SOW Matrix', run:() => {void router.push('/sow')}},
  {id:'persona', group:'Action', label:'Switch to '+(store.persona==='client'?'Agency PM':'Client'), run:togglePersona},
  ...(['csv','json'] as const).map(f=>({id:f, group:'Export',label:'Download '+f.toUpperCase(),run:()=>download(f)})),
  ...(store.canUndo ? [{id:'undo',group:'Edit',label:'Undo last change',run:()=>store.undo()}] : []),
  ...(store.canRedo ? [{id:'redo',group:'Edit',label:'Redo last change',run:()=>store.redo()}] : []),
  {id:'reset',group:'Action',label:'Reset demo data',run:()=>{if(window.confirm('Reset all requests, policy and history to the demo seed?')) resetDemo()}},
  ...Object.entries(projectNames).map(([key,label])=>({id:'project-'+key,group:'Project',label,run:()=>switchProject(key as ProjectFilter)})),
  ...store.requests.map(r=>({id:r.id,group:projects[r.projectId],label:r.id+' · '+r.message,run:()=>jump(r.id)})),
])
function typing(t: EventTarget | null) {return t instanceof HTMLElement && !!t.closest('input:not([type="range"]):not([type="checkbox"]):not([type="radio"]), textarea, select, [contenteditable="true"]')}
function keyboard(e: KeyboardEvent) {
  if (!(e.metaKey || e.ctrlKey) || e.altKey) return
  const key = e.key.toLowerCase()
  if (key === 'k' && modal.value !== 'ask') {e.preventDefault(); modal.value=modal.value==='search'?null:'search'; return}
  if (key !== 'z' || modal.value || typing(e.target)) return
  e.preventDefault()
  if (e.shiftKey) {if (store.canRedo) store.redo()}
  else if (store.canUndo) store.undo()
}
function closeMenu(e: MouseEvent) {if (menu.value && !menu.value.contains(e.target as Node)) menu.value.open=false}
onMounted(()=>{window.addEventListener('keydown',keyboard,true);window.addEventListener('click',closeMenu)})
onBeforeUnmount(()=>{window.removeEventListener('keydown',keyboard,true);window.removeEventListener('click',closeMenu)})
watch(()=>route.name, name=>{document.title=({desk:'Firewall desk',sow:'SOW Matrix',portal:'Client Portal',login:'Sign in'}[String(name)] ?? 'Workspace')+' · ScopeRail'}, {immediate:true})
</script>
<template>
  <div class="workspace">
    <header v-if="route.name!=='login'" class="masthead">
      <RouterLink class="seal-link" to="/" aria-label="ScopeRail desk"><span class="seal" aria-hidden="true">S</span><span class="wordmark-text">ScopeRail</span></RouterLink>
      <div class="projects segmented" role="group" aria-label="Project filter"><button v-for="(label,key) in projectNames" :key="key" :aria-pressed="project===key" @click="switchProject(key)">{{ label }}</button></div>
      <nav aria-label="Workspace routes"><RouterLink to="/">Firewall Desk</RouterLink><RouterLink to="/sow">SOW Matrix</RouterLink><RouterLink v-if="portalId" :to="{name:'portal',params:{id:portalId},query:projectQuery}" :class="{current:route.name==='portal'}">Client Portal</RouterLink></nav>
      <div class="mast-actions"><button class="primary accent-btn" @click="modal='ask'"><Plus :size="14"/>Analyze Ask</button><button class="kbd-btn" aria-label="Open command palette" title="Command palette" @click="modal='search'"><kbd>⌘K</kbd></button><button class="icon-btn" :disabled="!store.canUndo" aria-label="Undo last change (Cmd+Z)" title="Undo (⌘Z)" @click="store.undo()"><Undo2 :size="14"/></button><button class="icon-btn" :disabled="!store.canRedo" aria-label="Redo last change (Cmd+Shift+Z)" title="Redo (⇧⌘Z)" @click="store.redo()"><Redo2 :size="14"/></button>
        <details ref="menu" class="export-menu" @keydown.esc="menu?.removeAttribute('open');confirmReset=false" @toggle="confirmReset=false"><summary aria-label="Export data"><Download :size="14"/>Export<ChevronDown :size="12"/></summary><div><button @click="download('csv')">Export requests · CSV</button><button @click="download('json')">Export policy · JSON</button><button class="danger-item" @click="confirmReset?resetDemo():confirmReset=true"><RotateCcw :size="13"/>{{confirmReset?'Confirm reset':'Reset demo data'}}</button></div></details>
        <button class="persona" :aria-label="'Switch persona. Current role '+persona" :title="'Role: '+persona+' — click to switch'" @click="togglePersona">{{persona}}</button>
        <button class="user-btn" aria-label="Sign out" title="Sign out" @click="signOut"><span class="avatar" aria-hidden="true">{{userLabel}}</span><LogOut :size="14"/></button></div>
    </header>
    <main><RouterView v-slot="{Component}"><component :is="Component" v-if="route.name==='desk'" :key="revision" :project="project"/><component :is="Component" v-else :key="route.name==='sow'?project:route.name"/></RouterView></main>
    <footer v-if="route.name!=='login'" class="rail-status"><span><i class="live-dot"/>{{project==='all'?'All projects':projects[project]}}</span><span>SOW v1 · {{store.clauses.filter(c=>(project==='all'||c.projectId===project)&&c.included).length}} clauses in scope</span><span><b>{{scoped.length}}</b>&nbsp;requests</span><span><Activity/>PKR {{money(store.rescuedBurnPkr)}} rescued</span><span class="history">Undo {{undoDepth}} · Redo {{redoDepth}}</span><button @click="modal='search'"><kbd>⌘K</kbd> Commands</button></footer>
    <CommandPalette v-if="modal==='search'" :commands="commands" @close="modal=null"/>
    <AnalyzeAsk v-if="modal==='ask'" :project="project==='all'?'finpay':project" @close="modal=null" @added="id=>{modal=null;jump(id)}"/>
  </div>
</template>
<style>
.masthead{display:flex;align-items:center;gap:clamp(10px,1.6vw,26px);height:56px;padding:0 18px;background:var(--bg-canvas);border-bottom:2px solid var(--text-primary);white-space:nowrap}
.seal-link{display:flex;align-items:center;gap:9px;color:var(--text-primary);text-decoration:none}
.seal{display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:var(--accent);color:var(--bg-canvas);font:400 1.2rem/1 var(--serif);box-shadow:0 0 0 2px var(--bg-canvas),0 0 0 3px var(--text-primary)}
.wordmark-text{font:400 1.5rem/1 var(--serif);letter-spacing:-.01em}
.masthead .segmented{display:flex;border:1px solid var(--text-primary);border-radius:2px;overflow:hidden}
.masthead .segmented button{padding:5px 11px;font:500 .72rem var(--mono);color:var(--text-secondary);background:transparent;border:0;cursor:pointer;transition:background .12s,color .12s}
.masthead .segmented button+button{border-left:1px solid var(--border-hairline)}
.masthead .segmented button[aria-pressed=true]{background:var(--text-primary);color:var(--bg-canvas)}
.masthead nav{display:flex;align-self:stretch;gap:20px}
.masthead nav a{position:relative;display:flex;align-items:center;font:500 .8rem "Plus Jakarta Sans",sans-serif;color:var(--text-muted);text-decoration:none}
.masthead nav a:hover{color:var(--text-primary)}
.masthead nav a.router-link-exact-active,.masthead nav a.current{color:var(--text-primary)}
.masthead nav a.router-link-exact-active:after,.masthead nav a.current:after{content:"";position:absolute;left:0;right:0;bottom:-2px;height:3px;background:var(--accent)}
.mast-actions{margin-left:auto;display:flex;align-items:center;gap:6px}
.mast-actions button,.mast-actions summary{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 10px;border:1px solid var(--border-hairline);border-radius:2px;background:var(--bg-card-subtle);color:var(--text-primary);font:500 .74rem var(--mono);cursor:pointer;list-style:none;transition:background .12s,transform .1s}
.mast-actions summary::-webkit-details-marker{display:none}
.mast-actions button:active:not(:disabled){transform:scale(.97)}
.mast-actions button:disabled{opacity:.4;cursor:default}
.mast-actions .accent-btn{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:600}
.mast-actions .icon-btn{padding:0 8px}
.mast-actions .avatar{display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:var(--text-primary);color:var(--bg-canvas);font:600 .65rem var(--mono)}
.mast-actions kbd{font-size:.72rem}
.masthead .export-menu{position:relative}
.masthead .export-menu>div{position:absolute;right:0;top:calc(100% + 6px);z-index:30;min-width:210px;display:grid;background:var(--bg-card-subtle);border:1px solid var(--text-primary);box-shadow:3px 3px 0 var(--text-primary)}
.masthead .export-menu>div button{height:34px;border:0;border-radius:0;justify-content:flex-start;background:transparent}
.masthead .export-menu .danger-item{color:var(--danger);border-top:1px solid var(--border-hairline)}
@media(hover:hover){.mast-actions button:hover:not(:disabled),.mast-actions summary:hover{background:var(--bg-well)}.mast-actions .accent-btn:hover:not(:disabled){background:color-mix(in srgb,var(--accent) 88%,#000)}.masthead .segmented button:hover:not([aria-pressed=true]){background:var(--bg-well)}}
@media(max-width:1180px){.mast-actions .persona{display:none}.masthead nav{gap:12px}}
@media(max-width:900px){.masthead{height:auto;flex-wrap:wrap;padding:8px 12px;gap:8px 14px}.masthead nav{order:4;width:100%;min-height:30px}.mast-actions{flex-wrap:wrap}.wordmark-text{display:none}}
@media print{.masthead{display:none!important}}
@media(prefers-reduced-motion:reduce){.mast-actions button,.masthead .segmented button{transition:none}}
</style>
