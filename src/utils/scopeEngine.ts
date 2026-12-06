import { backlog, clauses, modules, projectFor } from '../data/catalog.js'
import type { AnalyzeRequestInput, AnalyzeRequestResult, BacklogSwapItem, ClientRequest, LedgerRequest, ModuleNode, ReplyStyle, SowClause, SwapBundleCandidate } from '../types/scope.js'
import { matchSwaps } from './swapMatcher.js'

export interface AnalysisContext {
  modules: ModuleNode[]
  clauses: SowClause[]
  backlog: BacklogSwapItem[]
  goodwillCutoffHours: number
  minMarginFloorPct: number
}
export const defaults: AnalysisContext = { modules, clauses, backlog, goodwillCutoffHours: 2, minMarginFloorPct: 35 }
const normalize = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const aliases: [RegExp, string][] = [
  [/raqam baant|paisa taqseem|payout baant/g, 'split payout'], [/na(q|k)ad wasooli/g, 'cash reconciliation'],
  [/nuskha/g, 'prescription pdf'], [/mohar/g, 'watermark'], [/hisaab|khata/g, 'ledger'],
  [/raasta dikha|rider kahan/g, 'live location map'], [/rasai/g, 'access'], [/jazz ?cash/g, 'jazzcash'], [/easy ?paisa/g, 'easypaisa'], [/ek button/g, 'button'],
]
const round = (n: number) => Math.round(n * 100) / 100

export function generateDiplomaticReply(req: Pick<ClientRequest, 'id' | 'clauseIds' | 'hours' | 'burnPkr' | 'slipDays'>, tone: ReplyStyle, swaps: SwapBundleCandidate[]) {
  const citation = req.clauseIds.join(', ') || 'the signed SOW (no matching clause)'
  const impact = req.hours + ' hours / PKR ' + req.burnPkr.toLocaleString('en-US') + ' (~USD ' + (Math.round(req.burnPkr / 280 * 100) / 100).toLocaleString('en-US') + ')'
  const swap = swaps[0]
  const trade = swap ? 'Rs. 0 Scope-Swap: defer ' + swap.itemIds.join(' + ') + ' (' + swap.totalHours + ' hours).' : 'A Rs. 0 Scope-Swap has no eligible backlog match at this estimate.'
  const url = '/portal/' + encodeURIComponent(req.id)
  if (tone === 'firm' || tone === 'firm_sow') return 'Under ' + citation + ', the estimated effort is ' + impact + ' and ' + req.slipDays + ' delivery days of slip. We will hold scheduling until you confirm the resolution. ' + trade + ' Record your decision at ' + url
  if (tone === 'neutral' || tone === 'executive_brief') return 'Decision requested — ' + citation + '. Impact: ' + impact + ', ' + req.slipDays + ' delivery days. ' + trade + ' Review options: ' + url
  return 'Thanks for sharing this. We checked ' + citation + ' and estimate ' + impact + ' for the change. ' + trade + ' Please choose the option that works for your team at ' + url
}

export function analyzeRequest(input: AnalyzeRequestInput, context = defaults, id = 'preview') {
  projectFor(input.projectId)
  if (!['whatsapp','slack','email','loom'].includes(input.channel) || !['warm','neutral','firm'].includes(input.tone)
    || typeof input.message !== 'string' || !input.message.trim() || input.message.length > 12000) throw new Error('Invalid analysis input')
  let words = normalize(input.message)
  for (const [pattern, replacement] of aliases) words = words.replace(pattern, replacement)
  const contains = (keyword: string) => !!normalize(keyword) && (' ' + words + ' ').includes(' ' + normalize(keyword) + ' ')
  const cited = context.clauses.filter(c => c.projectId === input.projectId && c.keywords.some(contains))
  const pool = context.modules.filter(m => m.projectId === input.projectId)
  const touched = new Map<string, ModuleNode>()
  function visit(node: ModuleNode) {
    if (touched.has(node.id)) return
    touched.set(node.id, node)
    for (const dep of node.dependsOn) {
      const next = pool.find(m => m.id === dep)
      if (next) visit(next)
    }
  }
  const direct = pool.filter(m => m.keywords.some(contains))
  for (const node of direct) visit(node)
  const qa = pool.find(m => m.name === 'QA')
  if (qa) visit(qa)
  const excluded = cited.some(c => !c.included)
  const hours = Math.max(0.5, [...touched.values()].reduce((sum, m) => sum + m.effortHours, 0) + (excluded ? 2 : 0))
  const project = projectFor(input.projectId)
  const burnPkr = Math.round(hours * project.hourlyRatePkr)
  const marginErosionPct = round(100 * burnPkr / project.contractValuePkr)
  const projectedMarginPct = round(project.baseMarginPct - marginErosionPct)
  const swaps = matchSwaps({ projectId: input.projectId, hours }, context.backlog)
  const verdict: AnalyzeRequestResult['verdict'] = projectedMarginPct < context.minMarginFloorPct ? 'paid-change-order'
    : hours <= context.goodwillCutoffHours ? 'courtesy-absorb' : swaps.length ? 'zero-cost-swap' : 'paid-change-order'
  // Prerequisite chains run sequentially; independent modules can run concurrently before QA.
  function chain(node: ModuleNode, seen = new Set<string>()): number {
    if (seen.has(node.id)) return 0
    const path = new Set(seen).add(node.id)
    return node.effortHours + Math.max(0, ...pool.filter(dep => node.dependsOn.includes(dep.id)).map(dep => chain(dep, path)))
  }
  const slipDays = Math.ceil((Math.max(0, ...direct.filter(m => m !== qa).map(m => chain(m))) + (qa?.effortHours ?? 0) + (excluded ? 2 : 0)) / 8 * 10) / 10
  const result = { clauseIds: cited.map(c => c.id), moduleIds: [...touched.keys()], hours, burnPkr,
    burnUsd: round(burnPkr / 280), slipDays, projectedMarginPct, verdict, marginErosionPct,
    blastRadiusScore: Math.min(100, Math.round(touched.size / Math.max(pool.length, 1) * 75 + (excluded ? 25 : 0))) }
  return { ...result, clientReply: generateDiplomaticReply({ id, ...result }, input.tone, swaps) }
}

export function openWorkflow(verdict: ClientRequest['verdict']): LedgerRequest['workflowStatus'] {
  return verdict === 'paid-change-order' ? 'needs_signoff' : 'in_review'
}

