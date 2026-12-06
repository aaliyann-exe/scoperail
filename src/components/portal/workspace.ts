import type { ClientRequest, ProjectId } from '@/types/scope'

export const projects: Record<ProjectId, string> = { finpay: 'FinPay', medcare: 'MedCare', zayka: 'Zayka' }
export const money = (value: number) => 'Rs. ' + value.toLocaleString('en-PK')
export const usd = (value: number) => 'USD ' + value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
/** Seed clause IDs read FINPAY-1; user-added clauses carry UUIDs, shown as a short NEW-XXXXXX tag. */
export const clauseLabel = (id: string) => id.length > 14 ? 'NEW-' + id.replace(/-/g, '').slice(0, 6).toUpperCase() : id
const stop = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'are', 'not', 'will', 'all', 'any', 'per', 'its', 'has', 'have', 'into', 'upon', 'than', 'then', 'shall'])
/** Distinct, lowercase, 3+ character keywords from clause title and terms (title first), capped at 8. */
export function keywordsFrom(title: string, terms: string) {
  const words = (title + ' ' + terms).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []
  return [...new Set(words.filter(w => !stop.has(w) && !/^\d+$/.test(w)))].slice(0, 8)
}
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
