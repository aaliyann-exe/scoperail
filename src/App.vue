<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { PanelsTopLeft, FileStack, ExternalLink, Plus, Search, Undo2, Redo2, Download, RotateCcw, UserRound, ChevronsUpDown, ChevronDown, Activity } from 'lucide-vue-next'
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
    <header v-if="route.name!=='login'" class="instrument">
      <RouterLink class="wordmark" to="/" aria-label="ScopeRail desk"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 15 10 4h9l-7 11H3Zm3 5h9l6-10" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/></svg>ScopeRail</RouterLink>
      <div class="projects" aria-label="Project filter"><button v-for="(label,key) in projectNames" :key="key" :aria-pressed="project===key" @click="switchProject(key)">{{ label }}</button></div>
      <nav aria-label="Workspace routes"><RouterLink to="/"><PanelsTopLeft/>Desk</RouterLink><RouterLink to="/sow"><FileStack/>SOW Matrix</RouterLink><RouterLink v-if="portalId" :to="{name:'portal',params:{id:portalId},query:projectQuery}" :class="{current:route.name==='portal'}"><ExternalLink/>Client Portal</RouterLink></nav>
      <div class="bar-actions"><button class="primary" @click="modal='ask'"><Plus/>Analyze Ask</button><button @click="modal='search'"><Search/><span class="wide">Search</span><kbd>⌘K</kbd></button><button :disabled="!store.canUndo" aria-label="Undo last change (Cmd+Z)" title="Undo (⌘Z)" @click="store.undo()"><Undo2/></button><button :disabled="!store.canRedo" aria-label="Redo last change (Cmd+Shift+Z)" title="Redo (⇧⌘Z)" @click="store.redo()"><Redo2/></button>
        <details ref="menu" class="export-menu" @keydown.esc="menu?.removeAttribute('open');confirmReset=false" @toggle="confirmReset=false"><summary aria-label="Export data"><Download/><ChevronDown :size="12"/></summary><div><button @click="download('csv')">Export requests · CSV</button><button @click="download('json')">Export policy · JSON</button><button class="danger-item" @click="confirmReset?resetDemo():confirmReset=true"><RotateCcw/>{{confirmReset?'Confirm reset':'Reset demo data'}}</button></div></details>
        <button class="persona" :aria-label="'Switch persona. Current role '+persona" @click="togglePersona"><UserRound/>{{persona}}<ChevronsUpDown :size="12"/></button></div>
    </header>
    <main><RouterView v-slot="{Component}"><component :is="Component" v-if="route.name==='desk'" :key="revision" :project="project"/><component :is="Component" v-else :key="route.name==='sow'?project:route.name"/></RouterView></main>
    <footer v-if="route.name!=='login'" class="rail-status"><span><i class="live-dot"/>{{project==='all'?'All projects':projects[project]}}</span><span>SOW v1 · {{store.clauses.filter(c=>(project==='all'||c.projectId===project)&&c.included).length}} clauses in scope</span><span><b>{{scoped.length}}</b>&nbsp;requests</span><span><Activity/>PKR {{money(store.rescuedBurnPkr)}} rescued</span><span class="history">Undo {{undoDepth}} · Redo {{redoDepth}}</span><button @click="modal='search'"><kbd>⌘K</kbd> Commands</button></footer>
    <CommandPalette v-if="modal==='search'" :commands="commands" @close="modal=null"/>
    <AnalyzeAsk v-if="modal==='ask'" :project="project==='all'?'finpay':project" @close="modal=null" @added="id=>{modal=null;jump(id)}"/>
  </div>
</template>
