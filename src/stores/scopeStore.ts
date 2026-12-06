import { computed, onScopeDispose, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { createSeedData } from '../data/seedData.js'
import { analyzeRequest, openWorkflow } from '../utils/scopeEngine.js'
import { matchSwaps } from '../utils/swapMatcher.js'
import * as exporters from '../utils/exporters.js'
import type { AnalyzeRequestInput, ClientRequest, HeatmapDay, LedgerRequest, PersonaRole, SowClause } from '../types/scope.js'

function initial() {
  return { ...createSeedData(), goodwillCutoffHours: 2, minMarginFloorPct: 35 }
}
type Business = ReturnType<typeof initial>
type Saved = Business & { persona: PersonaRole; selectedRequestId: string | null }
const keys = ['scoperail:v1', 'scoperail_state_v1']
const projectIds = ['finpay', 'medcare', 'zayka']
const resolutions = ['open', 'absorbed', 'paid-approved', 'swapped']
const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v)
const isStr = (v: unknown) => typeof v === 'string'
const validState = (d: any) => isObj(d) &&
  ['requests', 'modules', 'clauses', 'backlog'].every(k => Array.isArray(d[k])) &&
  Number.isFinite(d.goodwillCutoffHours) && d.goodwillCutoffHours >= 0.5 && d.goodwillCutoffHours <= 8 &&
  Number.isFinite(d.minMarginFloorPct) && d.minMarginFloorPct >= 25 && d.minMarginFloorPct <= 50 &&
  d.requests.every((r: any) => isObj(r) && isStr(r.id) && projectIds.includes(r.projectId) && isStr(r.message) && isStr(r.clientReply) &&
    isStr(r.createdAt) && !Number.isNaN(Date.parse(r.createdAt)) && resolutions.includes(r.resolution) && Array.isArray(r.clauseIds) &&
    Array.isArray(r.moduleIds) && Array.isArray(r.tradedItemIds) && Number.isFinite(r.hours) && Number.isFinite(r.burnPkr)) &&
  d.modules.every((m: any) => isObj(m) && isStr(m.id) && Array.isArray(m.keywords) && Array.isArray(m.dependsOn) && Number.isFinite(m.effortHours)) &&
  d.clauses.every((c: any) => isObj(c) && isStr(c.id) && projectIds.includes(c.projectId) && typeof c.included === 'boolean' && Array.isArray(c.keywords)) &&
  d.backlog.every((i: any) => isObj(i) && isStr(i.id) && projectIds.includes(i.projectId) && Number.isFinite(i.hours) && ['unstarted', 'started', 'traded'].includes(i.status)) &&
  d.requests.length > 0 && d.modules.length > 0
function restore(): Saved | undefined {
  for (const key of keys) {
    try {
      const raw = localStorage.getItem(key)
      if (!raw) continue
      const data = JSON.parse(raw)
      if (validState(data)) {
        if (!['agency-pm', 'client'].includes(data.persona)) data.persona = 'agency-pm'
        if (typeof data.selectedRequestId !== 'string' || !data.requests.some((r: any) => r.id === data.selectedRequestId)) data.selectedRequestId = null
        return data
      }
    } catch { /* Storage can be unavailable or hold malformed JSON; fall back to seed. */ }
  }
}
const AUTH_KEY = 'scoperail_auth_v1'
const DEFAULT_EMAIL = 'aaliyan@kinetix.pk'
function restoreAuth(): { isAuthenticated: boolean; userEmail: string } {
  try {
    const raw = localStorage.getItem(AUTH_KEY)
    if (raw) {
      const a = JSON.parse(raw)
      if (isObj(a) && a.isAuthenticated === true) return { isAuthenticated: true, userEmail: isStr(a.userEmail) && a.userEmail ? a.userEmail : DEFAULT_EMAIL }
    }
  } catch { /* Ignore unavailable or malformed auth storage. */ }
  return { isAuthenticated: false, userEmail: DEFAULT_EMAIL }
}
const snapshot = <T>(value: T): T => JSON.parse(JSON.stringify(value))
export const useScopeStore = defineStore('scope', () => {
  const saved = restore()
  const state = ref<Business>(initial())
  if (saved) for (const key of Object.keys(state.value) as (keyof Business)[]) Object.assign(state.value, { [key]: saved[key] })
  const persona = ref<PersonaRole>(saved?.persona ?? 'agency-pm')
  const selectedRequestId = ref<string | null>(saved?.selectedRequestId ?? null)
  const auth = restoreAuth()
  const isAuthenticated = ref(auth.isAuthenticated)
  const userEmail = ref(auth.userEmail)
  const past = ref<Business[]>([])
  const future = ref<Business[]>([])
  let revision = 0
  function persist() {
    try {
      const value = JSON.stringify({ ...state.value, persona: persona.value, selectedRequestId: selectedRequestId.value })
      for (const key of keys) localStorage.setItem(key, value)
    } catch { /* Keep the active session usable when storage is full. */ }
  }
  watch([state, persona, selectedRequestId], persist, { deep: true, flush: 'sync' })
  function replace(value: Business) {
    revision++
    state.value = value
    if (!value.requests.some(r => r.id === selectedRequestId.value)) selectedRequestId.value = null
  }
  function commit(change: (draft: Business) => void) {
    const draft = snapshot(state.value)
    change(draft)
    past.value.push(snapshot(state.value))
    future.value = []
    replace(draft)
  }
  function undo() {
    const prev = past.value.pop()
    if (prev) { future.value.push(snapshot(state.value)); replace(prev) }
  }
  function redo() {
    const next = future.value.pop()
    if (next) { past.value.push(snapshot(state.value)); replace(next) }
  }
  function request(id: string, data = state.value) {
    const row = data.requests.find(r => r.id === id)
    if (!row) throw new Error('Unknown request')
    return row
  }
  function reclassify(data: Business) {
    for (const r of data.requests.filter(row => row.resolution === 'open')) {
      Object.assign(r, analyzeRequest(r, data, r.id))
      if (r.workflowStatus !== 'halted') r.workflowStatus = openWorkflow(r.verdict)
    }
  }
  function setPolicy(hours: number, floor: number) {
    if (!Number.isFinite(hours) || hours < 0.5 || hours > 8 || !Number.isFinite(floor) || floor < 25 || floor > 50) throw new Error('Invalid policy')
    if (hours === state.value.goodwillCutoffHours && floor === state.value.minMarginFloorPct) return
    commit(data => { data.goodwillCutoffHours = hours; data.minMarginFloorPct = floor; reclassify(data) })
  }
  async function assess(input: AnalyzeRequestInput, id: string) {
    const result = analyzeRequest(input, state.value, id)
    try {
      const response = await fetch('/api/analyze-request', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(4000), body: JSON.stringify({ ...input, id,
          goodwillCutoffHours: state.value.goodwillCutoffHours, minMarginFloorPct: state.value.minMarginFloorPct,
          clauses: state.value.clauses.filter(c => c.projectId === input.projectId),
          unavailableItemIds: state.value.backlog.filter(i => i.status !== 'unstarted').map(i => i.id),
        }) })
      if (response.ok) {
        const remote = await response.json()
        const { clientReply, ...facts } = result
        if (typeof remote.clientReply === 'string' && remote.clientReply.includes('/portal/' + id) &&
          Object.entries(facts).every(([k,v]) => JSON.stringify(remote[k]) === JSON.stringify(v)) &&
          remote.clientReply.includes(clientReply)) result.clientReply = remote.clientReply
      }
    } catch { /* Local assessment is available offline. */ }
    return result
  }
  async function analyzeAndAddRequest(input: AnalyzeRequestInput) {
    const id = crypto.randomUUID()
    const fields = inputFields(input)
    const version = revision
    const result = await assess(fields, id)
    if (revision !== version) throw new Error('Analysis source changed')
    const row: LedgerRequest = { ...fields, ...result, id, resolution: 'open', tradedItemIds: [], createdAt: new Date().toISOString(), workflowStatus: openWorkflow(result.verdict) }
    commit(data => data.requests.unshift(row))
    return request(id)
  }
  async function updateRequestInline(id: string, patch: Partial<AnalyzeRequestInput>) {
    const r = request(id)
    if (r.resolution !== 'open') throw new Error('Request already resolved')
    const version = revision
    const input = inputFields({ ...r, ...patch })
    const result = await assess(input, id)
    if (revision !== version) throw new Error('Analysis source changed')
    commit(data => Object.assign(request(id, data), input, result, { workflowStatus: openWorkflow(result.verdict) }))
    return request(id)
  }
  function approvePaidChangeOrder(id: string) {
    const row = request(id)
    if (row.resolution === 'paid-approved') return
    if (row.resolution !== 'open') throw new Error('Request already resolved')
    commit(data => Object.assign(request(id, data), { resolution: 'paid-approved', workflowStatus: 'approved_co' }))
  }
  function executeZeroCostSwap(id: string, itemIds: string[]) {
    const row = request(id)
    const bundle = JSON.stringify([...itemIds].sort())
    if (row.resolution === 'swapped' && bundle === JSON.stringify([...row.tradedItemIds].sort())) return
    if (row.resolution !== 'open' || !swapCandidates(id).some(c => JSON.stringify([...c.itemIds].sort()) === bundle)) throw new Error('Ineligible swap')
    commit(data => {
      Object.assign(request(id, data), { resolution: 'swapped', workflowStatus: 'swapped', tradedItemIds: [...itemIds].sort() })
      for (const item of data.backlog) if (itemIds.includes(item.id)) item.status = 'traded'
      reclassify(data)
    })
  }
  function swapCandidates(id: string) {
    const row = request(id)
    return row.resolution === 'open' ? matchSwaps(row, state.value.backlog) : []
  }
  function addSowClause(input: Omit<SowClause, 'id'>) {
    const clause = { ...snapshot(input), id: crypto.randomUUID() }
    commit(data => { data.clauses.push(clause); reclassify(data) })
    return clause
  }
  function toggleSowClause(id: string) {
    commit(data => {
      const clause = data.clauses.find(c => c.id === id)
      if (!clause) throw new Error('Unknown clause')
      clause.included = !clause.included
      reclassify(data)
    })
  }
  function setModuleEffort(moduleId: string, hours: number) {
    const mod = state.value.modules.find(m => m.id === moduleId)
    if (!mod || !Number.isFinite(hours)) return
    const next = Math.max(1, Math.min(200, Math.round(hours)))
    if (next === mod.effortHours) return
    commit(data => {
      const m = data.modules.find(x => x.id === moduleId)!
      m.effortHours = next
      for (const r of data.requests.filter(row => row.resolution === 'open' && row.projectId === m.projectId)) {
        Object.assign(r, analyzeRequest(r, data, r.id))
        if (r.workflowStatus !== 'halted') r.workflowStatus = openWorkflow(r.verdict)
      }
    })
  }
  function resetDemoData() {
    past.value = []; future.value = []; persona.value = 'agency-pm'; selectedRequestId.value = null
    replace(initial())
  }
  function signIn(email: string, role: PersonaRole) {
    isAuthenticated.value = true
    userEmail.value = email.trim() || DEFAULT_EMAIL
    persona.value = role
    try { localStorage.setItem(AUTH_KEY, JSON.stringify({ isAuthenticated: true, userEmail: userEmail.value, persona: role })) } catch { /* Session still usable. */ }
  }
  function signOut() {
    isAuthenticated.value = false
    try { localStorage.removeItem(AUTH_KEY) } catch { /* Session still usable. */ }
  }
  function hydrateSharedRequest(req: ClientRequest) {
    if (!state.value.requests.some(r => r.id === req.id)) {
      state.value.requests.unshift({ workflowStatus: 'in_review', blastRadiusScore: 0, marginErosionPct: 0, ...req } as LedgerRequest)
    }
    selectedRequestId.value = req.id
  }
  function shortcut(event: KeyboardEvent) {
    const target = event.target
    if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'z' || event.altKey || event.defaultPrevented ||
      (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select')))) return
    event.preventDefault()
    if (event.shiftKey) redo(); else undo()
  }
  const todayUtc = ref(Date.now())
  if (typeof window !== 'undefined') {
    let midnight: ReturnType<typeof setTimeout>
    function scheduleRollover() {
      todayUtc.value = Date.now()
      midnight = setTimeout(scheduleRollover, 86400000 - todayUtc.value % 86400000)
    }
    scheduleRollover()
    onScopeDispose(() => clearTimeout(midnight))
    window.addEventListener('keydown', shortcut)
    onScopeDispose(() => window.removeEventListener('keydown', shortcut))
  }
  return {
    requests: computed(() => state.value.requests), clauses: computed(() => state.value.clauses),
    modules: computed(() => state.value.modules), backlog: computed(() => state.value.backlog),
    goodwillCutoffHours: computed({ get: () => state.value.goodwillCutoffHours, set: h => setPolicy(h, state.value.minMarginFloorPct) }),
    minMarginFloorPct: computed({ get: () => state.value.minMarginFloorPct, set: f => setPolicy(state.value.goodwillCutoffHours, f) }),
    isAuthenticated, userEmail, signIn, signOut, hydrateSharedRequest,
    persona, selectedRequestId, selectedRequest: computed(() => state.value.requests.find(r => r.id === selectedRequestId.value) ?? null),
    heatmap: computed(() => buildHeatmap(state.value.requests, todayUtc.value)),
    rescuedBurnPkr: computed(() => state.value.requests.reduce((sum,r) => sum + (['swapped','paid-approved'].includes(r.resolution) ? r.burnPkr : 0), 0)),
    canUndo: computed(() => !!past.value.length), canRedo: computed(() => !!future.value.length),
    undo, redo, setPolicy, resetDemoData, swapCandidates, analyzeAndAddRequest, updateRequestInline, approvePaidChangeOrder,
    executeZeroCostSwap, addSowClause, toggleSowClause, setModuleEffort,
    selectRequest(id: string | null) { if (id !== null) request(id); selectedRequestId.value = id },
    setPersona(value: PersonaRole | 'agency_pm' | 'client_stakeholder') { if (!['agency-pm', 'client', 'agency_pm', 'client_stakeholder'].includes(value)) return; persona.value = value === 'agency_pm' ? 'agency-pm' : value === 'client_stakeholder' ? 'client' : value },
    exportCsv: () => exporters.exportCsv(state.value.requests),
    exportJson: () => exporters.exportJson({ goodwillCutoffHours: state.value.goodwillCutoffHours, minMarginFloorPct: state.value.minMarginFloorPct, requests: state.value.requests }),
  }
})
function inputFields({ projectId, channel, tone, message }: AnalyzeRequestInput) { return { projectId, channel, tone, message } }
function buildHeatmap(rows: LedgerRequest[], today: number): HeatmapDay[] {

  const days = new Map<string, HeatmapDay>()
  for (let i = 83; i >= 0; i--) {
    const date = new Date(today - i * 86400000).toISOString().slice(0,10)
    days.set(date, { date, requestIds: [], unbilledHours: 0, burnPkr: 0 })
  }
  for (const r of rows) {
    const day = days.get(r.createdAt.slice(0,10))
    if (day && r.resolution === 'open') { day.requestIds.push(r.id); day.unbilledHours += r.hours; day.burnPkr += r.burnPkr }
  }
  return [...days.values()]
}

