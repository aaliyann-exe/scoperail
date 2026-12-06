export type ProjectId = 'finpay' | 'medcare' | 'zayka'
export type PersonaRole = 'agency-pm' | 'client'
export type RequestChannel = 'whatsapp' | 'slack' | 'email' | 'loom'
export type VerdictTier = 'courtesy-absorb' | 'zero-cost-swap' | 'paid-change-order'
export type ResolutionStatus = 'open' | 'absorbed' | 'paid-approved' | 'swapped'
export type DiplomaticTone = 'warm' | 'neutral' | 'firm'

export interface ModuleNode {
  id: string
  projectId: ProjectId
  name: string
  keywords: string[]
  dependsOn: string[]
  effortHours: number
}
export interface SowClause {
  id: string
  projectId: ProjectId
  title: string
  text: string
  included: boolean
  keywords: string[]
}
export interface BacklogSwapItem {
  id: string
  projectId: ProjectId
  title: string
  sprint: number
  hours: number
  status: 'unstarted' | 'started' | 'traded'
}
export interface AnalyzeRequestInput {
  projectId: ProjectId
  channel: RequestChannel
  message: string
  tone: DiplomaticTone
}
export interface AnalyzeRequestResult {
  clauseIds: string[]
  moduleIds: string[]
  hours: number
  burnPkr: number
  burnUsd: number
  slipDays: number
  projectedMarginPct: number
  verdict: VerdictTier
  clientReply: string
}
export interface ClientRequest extends AnalyzeRequestInput, AnalyzeRequestResult {
  id: string
  createdAt: string
  resolution: ResolutionStatus
  tradedItemIds: string[]
}
export interface HeatmapDay {
  date: string
  requestIds: string[]
  unbilledHours: number
  burnPkr: number
}
export interface SwapBundleCandidate {
  itemIds: string[]
  totalHours: number
  deltaHours: number
}

export interface ScopeProject {
  id: ProjectId
  name: string
  hourlyRatePkr: number
  baseMarginPct: number
  contractValuePkr: number
}

export type ReplyStyle = DiplomaticTone | 'collaborative' | 'firm_sow' | 'executive_brief'
export type WorkflowStatus = 'needs_signoff' | 'halted' | 'swapped' | 'approved_co' | 'courtesy_absorbed' | 'in_review'
export interface LedgerRequest extends ClientRequest {
  workflowStatus: WorkflowStatus
  blastRadiusScore: number
  marginErosionPct: number
}
