import type { ClientRequest, ProjectId } from '@/types/scope'

export const projects: Record<ProjectId, string> = { finpay: 'FinPay', medcare: 'MedCare', zayka: 'Zayka' }
export const money = (value: number) => 'Rs. ' + value.toLocaleString('en-PK')
type PortalRequest = ClientRequest & { workflowStatus?: string }
const awaitingSignoff = (r: PortalRequest) => r.workflowStatus === 'needs_signoff' || r.workflowStatus === 'halted'
export function canResolve(r: PortalRequest) {
  return r.resolution === 'open' && (awaitingSignoff(r) || r.verdict !== 'courtesy-absorb')
}
export function openRequests(requests: PortalRequest[], project?: ProjectId) {
  return requests.filter(r => canResolve(r) && (!project || r.projectId === project))
    .sort((a, b) => Number(awaitingSignoff(b)) - Number(awaitingSignoff(a))
      || b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id))
}
export function printAddendum() { window.print() }
