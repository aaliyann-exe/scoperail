import type { ClientRequest, ProjectId } from '@/types/scope'

export const projects = { finpay: 'FinPay', medcare: 'MedCare', zayka: 'Zayka' }
export const channels = { whatsapp: 'WhatsApp', slack: 'Slack', email: 'Email', loom: 'Loom' }
export type ProjectFilter = ProjectId | 'all'
export const money = (value: number) => Math.round(value).toLocaleString('en-PK')
export const dateLabel = (date: string) => new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' }).format(new Date(date))
export function statusOf(r: ClientRequest, floor: number) {
  if (r.resolution === 'swapped') return 'Swapped'
  if (r.resolution === 'paid-approved' || r.resolution === 'absorbed') return 'Approved'
  const workflow = 'workflowStatus' in r ? r.workflowStatus : undefined
  if (workflow === 'halted' || r.projectedMarginPct < floor) return 'Halted'
  if (workflow === 'needs_signoff') return 'Needs Sign-Off'
  if (workflow === 'in_review') return 'In Review'
  if (r.verdict === 'courtesy-absorb') return 'In Review'
  return 'Needs Sign-Off'
}
export function statusColor(status: string) {
  if (status === 'Halted') return 'danger'
  if (status === 'In Review') return 'info'
  if (status === 'Needs Sign-Off') return 'warning'
  return 'success'
}
